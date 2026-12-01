// Two concurrent builds keep the worst case (about 225MB each) under the 1Gi pod limit beside the 200MB cache
export const MAX_CONCURRENT_BUILDS = 2
export const MAX_QUEUED_BUILDS = 8

export type Acquired =
  | { ok: true; release: () => void }
  | { ok: false; reason: 'full' | 'superseded' }

interface Waiter {
  key: string | undefined
  canSupersede: () => boolean
  resolve: (acquired: Acquired) => void
}

export class BuildGate {
  private active = 0
  private waiting: Waiter[] = []

  constructor(
    private readonly maxConcurrent = MAX_CONCURRENT_BUILDS,
    private readonly maxQueued = MAX_QUEUED_BUILDS,
  ) {}

  acquire(
    key?: string,
    canSupersede: () => boolean = () => true,
  ): Promise<Acquired> {
    if (this.active < this.maxConcurrent) {
      this.active++
      return Promise.resolve({ ok: true, release: this.releaser() })
    }
    if (key !== undefined) {
      const kept: Waiter[] = []
      for (const waiter of this.waiting) {
        if (waiter.key === key && waiter.canSupersede()) {
          waiter.resolve({ ok: false, reason: 'superseded' })
        } else {
          kept.push(waiter)
        }
      }
      this.waiting = kept
    }
    if (this.waiting.length >= this.maxQueued) {
      return Promise.resolve({ ok: false, reason: 'full' })
    }
    return new Promise((resolve) => {
      this.waiting.push({ key, canSupersede, resolve })
    })
  }

  get queued(): number {
    return this.waiting.length
  }

  get running(): number {
    return this.active
  }

  private releaser(): () => void {
    let released = false
    return () => {
      if (released) return
      released = true
      this.active--
      const next = this.waiting.shift()
      if (next) {
        this.active++
        next.resolve({ ok: true, release: this.releaser() })
      }
    }
  }
}
