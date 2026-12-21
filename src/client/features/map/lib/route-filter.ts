import { MAX_CORRIDOR_METERS } from '@schemas/common/incident-query.schema'
import type { RouteFilter } from '@/stores/filter-store'
import type { RoutePoint } from '@/stores/route-store'

type RouteFilterInput = {
  start: RoutePoint | null
  end: RoutePoint | null
  corridorMeters: number
  isPending: boolean
  hasLine: boolean
  current: RouteFilter | null
}

export function resolveRouteFilter({
  start,
  end,
  corridorMeters,
  isPending,
  hasLine,
  current,
}: RouteFilterInput): RouteFilter | null {
  if (!start || !end || corridorMeters <= 0) return null
  if (isPending) return current
  if (!hasLine) return null

  return {
    startLng: start.longitude,
    startLat: start.latitude,
    endLng: end.longitude,
    endLat: end.latitude,
    // The input clamps on blur, so mid-typing values can exceed the query schema max
    corridorMeters: Math.min(corridorMeters, MAX_CORRIDOR_METERS),
  }
}
