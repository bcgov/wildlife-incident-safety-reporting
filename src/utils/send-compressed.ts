import type { Encoding } from '@services/response-cache.js'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

const SLOW_BUILD_MS = 2000
const CLIENT_GONE = 'Client disconnected before the response was built'
const SUPERSEDED = 'Superseded by a newer request'

type RefusalReason = 'full' | 'superseded' | 'abandoned'

class BuildRefused extends Error {
  constructor(readonly reason: RefusalReason) {
    super(`response build refused: ${reason}`)
  }
}

export function negotiateEncoding(
  header: string | string[] | undefined,
): Encoding | undefined {
  if (typeof header !== 'string') return undefined
  if (header.includes('br')) return 'br'
  if (header.includes('gzip')) return 'gzip'
  return undefined
}

export function sendCompressed(
  reply: FastifyReply,
  buffer: Buffer,
  encoding: Encoding,
): FastifyReply {
  return reply
    .header('content-encoding', encoding)
    .type('application/json')
    .send(buffer)
}

export async function sendCached<T>(
  fastify: FastifyInstance,
  request: FastifyRequest,
  reply: FastifyReply,
  baseKey: string,
  produce: () => Promise<T>,
): Promise<T | FastifyReply> {
  const encoding = negotiateEncoding(request.headers['accept-encoding'])
  const generation = await fastify.responseCache.readGeneration()
  const etag = `"g${generation}-${encoding ?? 'identity'}"`

  // private keeps bearer-token responses out of shared caches
  reply
    .header('etag', etag)
    .header('cache-control', 'private, no-cache')
    .header('vary', 'Accept-Encoding')

  if (request.headers['if-none-match'] === etag) {
    return reply.code(304).send()
  }

  const cacheKey = fastify.responseCache.keyFor(generation, baseKey)

  try {
    if (!encoding) {
      return await buildInSlot(
        fastify,
        request,
        cacheKey,
        () => false,
        produce,
        async (body) => ({ value: body, bytes: 0 }),
      )
    }

    const buffers = await fastify.responseCache.fetch(cacheKey, (state) =>
      buildInSlot(
        fastify,
        request,
        cacheKey,
        state.isShared,
        produce,
        async (body) => {
          const json = reply.serialize(body)
          if (typeof json !== 'string') {
            throw new TypeError('response serializer must return a string')
          }
          const value = await fastify.responseCache.compress(json)
          return { value, bytes: json.length }
        },
      ),
    )
    if (request.raw.destroyed) {
      return reply.serviceUnavailable(CLIENT_GONE)
    }
    return sendCompressed(reply, buffers[encoding], encoding)
  } catch (err) {
    if (err instanceof BuildRefused) {
      return refuse(fastify, reply, cacheKey, err.reason)
    }
    throw err
  }
}

function refuse(
  fastify: FastifyInstance,
  reply: FastifyReply,
  cacheKey: string,
  reason: RefusalReason,
): FastifyReply {
  switch (reason) {
    case 'superseded':
      return reply.serviceUnavailable(SUPERSEDED)
    case 'abandoned':
      return reply.serviceUnavailable(CLIENT_GONE)
    case 'full':
      fastify.log.warn({ cacheKey }, 'response build queue full')
      reply.header('retry-after', '2')
      return reply.serviceUnavailable('Server busy, retry shortly')
  }
}

async function buildInSlot<T, R>(
  fastify: FastifyInstance,
  request: FastifyRequest,
  cacheKey: string,
  isShared: () => boolean,
  produce: () => Promise<T>,
  finish: (body: T) => Promise<{ value: R; bytes: number }>,
): Promise<R> {
  const acquired = await fastify.buildGate.acquire(
    `${request.user?.sub ?? request.ip}:${request.routeOptions.url}`,
    () => !isShared(),
  )
  if (!acquired.ok) {
    throw new BuildRefused(acquired.reason)
  }
  const { release } = acquired

  const started = performance.now()
  const abandoned = () => request.raw.destroyed && !isShared()

  try {
    if (abandoned()) {
      throw new BuildRefused('abandoned')
    }
    const body = await produce()
    if (abandoned()) {
      throw new BuildRefused('abandoned')
    }

    const { value, bytes } = await finish(body)
    const ms = Math.round(performance.now() - started)
    if (ms > SLOW_BUILD_MS) {
      fastify.log.warn({ cacheKey, ms, bytes }, 'slow response build')
    }
    return value
  } finally {
    release()
  }
}
