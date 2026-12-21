import type { ChartConfig } from '@/components/ui/chart'
import type { DensityMode } from '@/features/map/store/layer-store'
import type { components } from '@/types/api'
import type {
  DensityKpiSummary,
  KpiSummary,
  SeasonalHeatmapRow,
  SpeciesCount,
  TimeBucket,
  TimeBucketRow,
} from '../types/chart-types'

type Incident = components['schemas']['Incident']
type DensitySegment = components['schemas']['DensitySegment']
type Species = components['schemas']['Species']

export const REMAINING_KEY = 'Remaining'
export const MAX_YEARS_FOR_MONTHLY = 3
const FALLBACK_COLOR = '#94a3b8' // slate-400
const MAX_SPECIES_PER_BAR = 9

export function buildGroupColors(species: Species[]): Map<string, string> {
  const colors = new Map<string, string>()
  for (const s of [...species].sort((a, b) => a.id - b.id)) {
    if (s.name === s.groupName || !colors.has(s.groupName)) {
      colors.set(s.groupName, s.color)
    }
  }
  return colors
}

export function summarize(incidents: Incident[]): KpiSummary {
  const counts = countBySpeciesGroup(incidents)
  const totalCount = counts.reduce((sum, c) => sum + c.count, 0)
  const uniqueSpecies = counts.length

  const top = counts[0] ?? null
  const topSpecies = top
    ? {
        name: top.speciesGroupName,
        count: top.count,
        percentage: top.percentage,
      }
    : null

  return { totalCount, uniqueSpecies, topSpecies }
}

export function countBySpeciesGroup(incidents: Incident[]): SpeciesCount[] {
  const groups = new Map<string, number>()
  let totalQuantity = 0

  for (const incident of incidents) {
    const key = incident.speciesGroupName
    totalQuantity += incident.quantity
    groups.set(key, (groups.get(key) ?? 0) + incident.quantity)
  }

  return [...groups.entries()]
    .map(([speciesGroupName, count]) => ({
      speciesGroupName,
      count,
      percentage: totalQuantity > 0 ? (count / totalQuantity) * 100 : 0,
    }))
    .sort((a, b) => b.count - a.count)
}

export function countByTimeBucket(
  incidents: Incident[],
  bucket: TimeBucket,
): { rows: TimeBucketRow[]; speciesKeys: string[] } {
  const rawBuckets = new Map<string, Map<string, number>>()

  for (const incident of incidents) {
    const key = toBucketKey(incident, bucket)
    if (!key) continue

    let speciesMap = rawBuckets.get(key)
    if (!speciesMap) {
      speciesMap = new Map()
      rawBuckets.set(key, speciesMap)
    }
    const prev = speciesMap.get(incident.speciesGroupName) ?? 0
    speciesMap.set(incident.speciesGroupName, prev + incident.quantity)
  }

  // Per-bar binning: keep top 9 species, group the rest as Remaining
  const allSpeciesKeys = new Set<string>()
  let hasRemaining = false

  const rows = [...rawBuckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, speciesMap]) => {
      const row: TimeBucketRow = {
        label: formatBucketLabel(key, bucket),
        total: 0,
      }

      const sorted = [...speciesMap.entries()].sort(([, a], [, b]) => b - a)

      let remainingSum = 0
      for (let i = 0; i < sorted.length; i++) {
        const [species, count] = sorted[i]
        if (i < MAX_SPECIES_PER_BAR) {
          row[species] = count
          allSpeciesKeys.add(species)
        } else {
          remainingSum += count
        }
        row.total += count
      }

      if (remainingSum > 0) {
        row[REMAINING_KEY] = remainingSum
        hasRemaining = true
      }

      return row
    })

  const globalTotals = new Map<string, number>()
  for (const speciesMap of rawBuckets.values()) {
    for (const [species, count] of speciesMap) {
      globalTotals.set(species, (globalTotals.get(species) ?? 0) + count)
    }
  }

  const speciesKeys = [...allSpeciesKeys].sort((a, b) => {
    return (globalTotals.get(b) ?? 0) - (globalTotals.get(a) ?? 0)
  })

  if (hasRemaining) {
    speciesKeys.push(REMAINING_KEY)
  }

  return { rows, speciesKeys }
}

function toBucketKey(incident: Incident, bucket: TimeBucket): string | null {
  if (incident.accidentDate) {
    // Parse the "YYYY-MM-DD" string directly to avoid Date timezone issues
    const [year, month] = incident.accidentDate.split('-')
    if (bucket === 'year') return year
    return `${year}-${month}`
  }
  if (bucket === 'year') return String(incident.year)
  return null
}

function formatBucketLabel(key: string, bucket: TimeBucket): string {
  if (bucket === 'year') return key
  const [year, month] = key.split('-')
  const date = new Date(Date.UTC(Number(year), Number(month) - 1))
  return date.toLocaleDateString('en-CA', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function countBySeason(
  incidents: Incident[],
  groupColors: Map<string, string>,
): {
  rows: SeasonalHeatmapRow[]
  speciesKeys: string[]
} {
  const groups = new Map<string, number[]>()

  for (const incident of incidents) {
    if (!incident.accidentDate) continue
    if (incident.speciesGroupName.toUpperCase() === 'UNKNOWN') continue

    const monthStr = incident.accidentDate.split('-')[1]
    const monthIndex = Number(monthStr) - 1
    if (monthIndex < 0 || monthIndex > 11) continue

    const key = incident.speciesGroupName
    let months = groups.get(key)
    if (!months) {
      months = new Array<number>(12).fill(0)
      groups.set(key, months)
    }
    months[monthIndex] += incident.quantity
  }

  const speciesKeys = [...groups.keys()].sort((a, b) => a.localeCompare(b))

  const rows: SeasonalHeatmapRow[] = speciesKeys.map((name) => ({
    speciesGroupName: name,
    color: groupColors.get(name) ?? FALLBACK_COLOR,
    months: groups.get(name) ?? new Array(12).fill(0),
  }))

  return { rows, speciesKeys }
}

export function buildChartConfig(
  speciesKeys: string[],
  groupColors: Map<string, string>,
): ChartConfig {
  const config: ChartConfig = {}
  for (const key of speciesKeys) {
    config[key] = { label: key, color: groupColors.get(key) ?? FALLBACK_COLOR }
  }
  return config
}

function segmentDensity(
  segment: DensitySegment,
  mode: DensityMode,
): number | null {
  if (mode === 'weighted') return segment.densityPerKm
  const { segmentLengthKm, totalAnimals } = segment
  if (!segmentLengthKm || segmentLengthKm <= 0) return null
  return Math.round((totalAnimals / segmentLengthKm) * 100) / 100
}

export function summarizeDensity(
  segments: DensitySegment[],
  mode: DensityMode,
): DensityKpiSummary {
  const withData = segments.filter((s) => s.totalAnimals > 0)
  const segmentsWithData = withData.length

  let highestSegment: { name: string; value: number } | null = null
  let densitySum = 0
  let densityCount = 0

  for (const s of withData) {
    const density = segmentDensity(s, mode)
    if (density != null) {
      densitySum += density
      densityCount++
      if (!highestSegment || density > highestSegment.value) {
        highestSegment = { name: s.segmentName, value: density }
      }
    }
  }

  const averageDensity = densityCount > 0 ? densitySum / densityCount : null

  return { segmentsWithData, highestSegment, averageDensity }
}

export function rankDescending(
  entries: { id: number; value: number | null }[],
): { ranks: Map<number, number>; rankedCount: number } {
  const ranked = entries
    .filter(
      (e): e is { id: number; value: number } => e.value != null && e.value > 0,
    )
    .sort((a, b) => b.value - a.value)

  const ranks = new Map<number, number>()
  let rank = 0
  ranked.forEach((entry, i) => {
    if (entry.value !== ranked[i - 1]?.value) rank = i + 1
    ranks.set(entry.id, rank)
  })

  return { ranks, rankedCount: ranked.length }
}
