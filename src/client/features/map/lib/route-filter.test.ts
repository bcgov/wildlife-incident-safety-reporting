import { MAX_CORRIDOR_METERS } from '@schemas/common/incident-query.schema'
import { describe, expect, it } from 'vitest'
import type { RouteFilter } from '@/stores/filter-store'
import type { RoutePoint } from '@/stores/route-store'
import { resolveRouteFilter } from './route-filter'

const start: RoutePoint = { longitude: -123.1, latitude: 49.2, address: 'A' }
const end: RoutePoint = { longitude: -120.3, latitude: 50.7, address: 'B' }

const previous: RouteFilter = {
  startLng: -125,
  startLat: 50,
  endLng: -124,
  endLat: 51,
  corridorMeters: 200,
}

const resolved = {
  start,
  end,
  corridorMeters: 500,
  isPending: false,
  hasLine: true,
  current: previous,
}

const pending = { ...resolved, isPending: true, hasLine: false }

describe('resolveRouteFilter', () => {
  it('builds the corridor from the current points once the route resolves', () => {
    expect(resolveRouteFilter(resolved)).toEqual({
      startLng: -123.1,
      startLat: 49.2,
      endLng: -120.3,
      endLat: 50.7,
      corridorMeters: 500,
    })
  })

  it('holds the previous corridor while a replacement route loads', () => {
    expect(resolveRouteFilter(pending)).toBe(previous)
  })

  it('stays empty while the first route loads', () => {
    expect(resolveRouteFilter({ ...pending, current: null })).toBeNull()
  })

  it('clears when the route fails or is not found', () => {
    expect(resolveRouteFilter({ ...resolved, hasLine: false })).toBeNull()
  })

  // A disabled query reports pending, so missing points must win over the hold
  it.each([{ start: null }, { end: null }, { start: null, end: null }])(
    'clears when a point is missing: %o',
    (points) => {
      expect(resolveRouteFilter({ ...pending, ...points })).toBeNull()
    },
  )

  it('clears when the corridor width is zero', () => {
    expect(resolveRouteFilter({ ...resolved, corridorMeters: 0 })).toBeNull()
  })

  it('caps the corridor width at the query schema max', () => {
    expect(
      resolveRouteFilter({
        ...resolved,
        corridorMeters: MAX_CORRIDOR_METERS + 1,
      })?.corridorMeters,
    ).toBe(MAX_CORRIDOR_METERS)
  })
})
