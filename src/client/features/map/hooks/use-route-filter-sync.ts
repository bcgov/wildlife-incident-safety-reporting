import { useEffect } from 'react'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { useRoute } from '@/hooks/use-route'
import { useFilterStore } from '@/stores/filter-store'
import { useRouteStore } from '@/stores/route-store'
import { resolveRouteFilter } from '../lib/route-filter'

export function useRouteFilterSync() {
  const start = useRouteStore((s) => s.start)
  const end = useRouteStore((s) => s.end)
  const corridorMeters = useDebouncedValue(
    useRouteStore((s) => s.corridorMeters),
    400,
  )
  const { data, isPending } = useRoute()
  const hasLine = Boolean(data?.line)

  useEffect(() => {
    const { routeFilter: current, setRouteFilter } = useFilterStore.getState()
    const next = resolveRouteFilter({
      start,
      end,
      corridorMeters,
      isPending,
      hasLine,
      current,
    })
    if (next !== current) setRouteFilter(next)
  }, [start, end, corridorMeters, isPending, hasLine])
}
