import { describe, expect, it } from 'vitest'
import type { components } from '@/types/api'
import {
  buildChartConfig,
  buildGroupColors,
  countBySeason,
  countByTimeBucket,
  REMAINING_KEY,
  rankDescending,
  summarizeDensity,
} from './aggregations'

type Incident = components['schemas']['Incident']
type DensitySegment = components['schemas']['DensitySegment']
type Species = components['schemas']['Species']

const bear: Species = {
  id: 2,
  name: 'Bear',
  color: '#F3923F',
  groupName: 'Bear',
}
const grizzly: Species = {
  id: 14,
  name: 'Grizzly Bear',
  color: '#AD2147',
  groupName: 'Bear',
}

function incident(overrides: Partial<Incident> = {}): Incident {
  return {
    id: 1,
    year: 2023,
    accidentDate: '2023-05-10',
    speciesId: bear.id,
    speciesName: bear.name,
    speciesColor: bear.color,
    speciesGroupName: bear.groupName,
    serviceAreaId: null,
    serviceAreaName: null,
    contractAreaNumber: null,
    district: null,
    region: null,
    sex: null,
    timeOfKill: null,
    age: null,
    quantity: 1,
    latitude: null,
    longitude: null,
    nearestTown: null,
    comments: '',
    ...overrides,
  }
}

const grizzlyIncident = incident({
  speciesId: grizzly.id,
  speciesName: grizzly.name,
  speciesColor: grizzly.color,
})

function segment(overrides: Partial<DensitySegment> = {}): DensitySegment {
  return {
    segmentId: 1,
    segmentName: 'A',
    segmentDescription: null,
    highwayNumber: null,
    segmentLengthKm: 3,
    small: 0,
    medium: 0,
    large: 0,
    totalAnimals: 10,
    weighted: 0,
    densityPerKm: 5,
    ...overrides,
  }
}

describe('countByTimeBucket', () => {
  it('keeps the top 9 groups per bar and sums the rest as Remaining', () => {
    const incidents = Array.from({ length: 11 }, (_, i) =>
      incident({ speciesGroupName: `S${i + 1}`, quantity: i + 1 }),
    )

    const { rows, speciesKeys } = countByTimeBucket(incidents, 'year')

    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      label: '2023',
      total: 66,
      S11: 11,
      S3: 3,
      [REMAINING_KEY]: 3,
    })
    expect(rows[0]).not.toHaveProperty('S2')
    expect(speciesKeys).toHaveLength(10)
    expect(speciesKeys[0]).toBe('S11')
    expect(speciesKeys.at(-1)).toBe(REMAINING_KEY)
  })

  it('omits Remaining at exactly 9 groups', () => {
    const incidents = Array.from({ length: 9 }, (_, i) =>
      incident({ speciesGroupName: `S${i + 1}` }),
    )

    const { rows, speciesKeys } = countByTimeBucket(incidents, 'year')

    expect(rows[0]).not.toHaveProperty(REMAINING_KEY)
    expect(speciesKeys).toHaveLength(9)
  })

  it('orders months chronologically across years', () => {
    const incidents = ['2023-02-01', '2022-12-31', '2023-10-05'].map(
      (accidentDate) => incident({ accidentDate }),
    )

    const { rows } = countByTimeBucket(incidents, 'month')

    expect(rows.map((r) => r.label)).toEqual([
      'Dec 2022',
      'Feb 2023',
      'Oct 2023',
    ])
  })

  it('counts undated incidents by year but not by month', () => {
    const incidents = [
      incident({ year: 2021, accidentDate: null, quantity: 2 }),
      incident(),
    ]

    const yearly = countByTimeBucket(incidents, 'year').rows
    const monthly = countByTimeBucket(incidents, 'month').rows

    expect(yearly.map((r) => [r.label, r.total])).toEqual([
      ['2021', 2],
      ['2023', 1],
    ])
    expect(monthly.map((r) => [r.label, r.total])).toEqual([['May 2023', 1]])
  })
})

describe('group colors', () => {
  it.each([
    ['canonical first', [bear, grizzly], [incident(), grizzlyIncident]],
    ['canonical last', [grizzly, bear], [grizzlyIncident, incident()]],
  ])('uses the species named after the group, %s', (_, species, incidents) => {
    const colors = buildGroupColors(species)

    expect(buildChartConfig(['Bear'], colors).Bear.color).toBe(bear.color)
    expect(countBySeason(incidents, colors).rows[0].color).toBe(bear.color)
  })

  it('prefers the name match over a lower id', () => {
    const colors = buildGroupColors([{ ...bear, id: 20 }, grizzly])

    expect(colors.get('Bear')).toBe(bear.color)
  })

  it('falls back to the lowest species id when no name matches', () => {
    const black = { ...bear, id: 4, name: 'Black Bear', color: '#000000' }

    expect(buildGroupColors([grizzly, black]).get('Bear')).toBe('#000000')
    expect(buildGroupColors([black, grizzly]).get('Bear')).toBe('#000000')
  })

  it('gives every group a color before the species list loads', () => {
    const colors = buildGroupColors([])
    const config = buildChartConfig(['Bear', REMAINING_KEY], colors)

    expect(config.Bear.color).toBe(config[REMAINING_KEY].color)
    expect(countBySeason([incident()], colors).rows[0].color).toBe(
      config[REMAINING_KEY].color,
    )
  })
})

describe('countBySeason', () => {
  it('sums quantity per month across years, skipping undated and Unknown', () => {
    const { rows, speciesKeys } = countBySeason(
      [
        incident({ speciesGroupName: 'Elk', accidentDate: '2023-12-01' }),
        incident({ accidentDate: '2022-01-15', quantity: 2 }),
        incident({ accidentDate: '2023-01-20', quantity: 3 }),
        incident({ accidentDate: null }),
        incident({ speciesGroupName: 'Unknown' }),
      ],
      buildGroupColors([bear]),
    )

    expect(speciesKeys).toEqual(['Bear', 'Elk'])
    expect(rows.map((r) => r.months)).toEqual([
      [5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
    ])
  })
})

describe('summarizeDensity', () => {
  const segments = [
    segment({ segmentName: 'A', densityPerKm: 5 }),
    segment({ segmentName: 'B', densityPerKm: 9, totalAnimals: 3 }),
    segment({
      segmentName: 'No length',
      densityPerKm: null,
      segmentLengthKm: null,
    }),
    segment({ segmentName: 'No animals', densityPerKm: 0, totalAnimals: 0 }),
  ]

  it('uses weighted density per km in weighted mode', () => {
    expect(summarizeDensity(segments, 'weighted')).toEqual({
      segmentsWithData: 3,
      highestSegment: { name: 'B', value: 9 },
      averageDensity: 7,
    })
  })

  it('uses animals per km rounded to 2 decimals in raw mode', () => {
    const summary = summarizeDensity(segments, 'raw')

    expect(summary.segmentsWithData).toBe(3)
    expect(summary.highestSegment).toEqual({ name: 'A', value: 3.33 })
    expect(summary.averageDensity).toBeCloseTo(2.165)
  })

  it('returns nulls when nothing matches', () => {
    expect(summarizeDensity([], 'raw')).toEqual({
      segmentsWithData: 0,
      highestSegment: null,
      averageDensity: null,
    })
  })
})

describe('rankDescending', () => {
  it('shares a rank between ties and skips the next one', () => {
    const { ranks, rankedCount } = rankDescending([
      { id: 1, value: 3 },
      { id: 2, value: 7 },
      { id: 3, value: 7 },
      { id: 4, value: 0 },
      { id: 5, value: null },
    ])

    expect([...ranks]).toEqual([
      [2, 1],
      [3, 1],
      [1, 3],
    ])
    expect(rankedCount).toBe(3)
  })
})
