import { promisify } from 'node:util'
import { brotliCompress, constants, gzip } from 'node:zlib'
import { createServiceLogger } from '@utils/logger.js'
import type { FastifyBaseLogger } from 'fastify'
import { LRUCache } from 'lru-cache'

const brotliCompressAsync = promisify(brotliCompress)
const gzipAsync = promisify(gzip)

export type Encoding = 'br' | 'gzip'

export interface CompressedBuffers {
  br: Buffer
  gzip: Buffer
}

export interface BuildState {
  isShared: () => boolean
}

export type ResponseBuild = (state: BuildState) => Promise<CompressedBuffers>

const DEFAULT_MAX_ENTRIES = 100
const DEFAULT_MAX_SIZE = 200 * 1024 * 1024

interface ResponseCacheOptions {
  maxEntries: number
  maxSize: number
}

interface CacheGeneration {
  read: () => Promise<number>
  bump: () => Promise<void>
}

function entrySize(buffers: CompressedBuffers): number {
  return buffers.br.byteLength + buffers.gzip.byteLength
}

export class ResponseCacheService {
  private readonly cache: LRUCache<string, CompressedBuffers, ResponseBuild>
  private readonly inflight = new Map<string, { shared: boolean }>()
  private readonly log: FastifyBaseLogger
  private readonly generation: CacheGeneration

  constructor(
    baseLog: FastifyBaseLogger,
    generation: CacheGeneration,
    options?: Partial<ResponseCacheOptions>,
  ) {
    this.log = createServiceLogger(baseLog, 'CACHE')
    this.generation = generation
    this.cache = new LRUCache({
      max: options?.maxEntries ?? DEFAULT_MAX_ENTRIES,
      sizeCalculation: entrySize,
      maxSize: options?.maxSize ?? DEFAULT_MAX_SIZE,
      ignoreFetchAbort: true,
      fetchMethod: (key, _stale, { context }) => this.build(key, context),
      dispose: (_, key) => {
        this.log.debug({ key }, 'evicted entry')
      },
    })
  }

  async fetch(key: string, build: ResponseBuild): Promise<CompressedBuffers> {
    const entry = this.inflight.get(key)
    if (entry) entry.shared = true
    const buffers = await this.cache.fetch(key, { context: build })
    if (!buffers) throw new Error(`response build for ${key} produced nothing`)
    return buffers
  }

  async compress(json: string): Promise<CompressedBuffers> {
    const [br, gz] = await Promise.all([
      brotliCompressAsync(json, {
        params: { [constants.BROTLI_PARAM_QUALITY]: 6 },
      }),
      gzipAsync(json),
    ])
    return { br, gzip: gz }
  }

  readGeneration(): Promise<number> {
    return this.generation.read()
  }

  keyFor(generation: number, baseKey: string): string {
    return `g${generation}:${baseKey}`
  }

  // Bumping the shared generation re-keys every replica at once; no local clear needed.
  async invalidate(): Promise<void> {
    await this.generation.bump()
  }

  delete(key: string): boolean {
    return this.cache.delete(key)
  }

  clear(): void {
    this.log.debug({ size: this.cache.size }, 'clearing cache')
    this.cache.clear()
  }

  get size(): number {
    return this.cache.size
  }

  private async build(
    key: string,
    build: ResponseBuild,
  ): Promise<CompressedBuffers> {
    const entry = { shared: false }
    this.inflight.set(key, entry)
    try {
      return await build({ isShared: () => entry.shared })
    } finally {
      if (this.inflight.get(key) === entry) this.inflight.delete(key)
    }
  }
}
