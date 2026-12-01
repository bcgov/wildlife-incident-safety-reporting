import type { StyleSpecification } from 'maplibre-gl'
import { describe, expect, it } from 'vitest'
import { buildBasemapStyle } from './bc-basemap-styles'

const bcStyle: StyleSpecification = {
  version: 8,
  sources: {
    esri: {
      type: 'vector',
      url: 'https://tiles.example.com/arcgis/rest/services/bc/VectorTileServer',
    },
  },
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': '#eeeeee' },
    },
    { id: 'WATER/Lakes', type: 'fill', source: 'esri', 'source-layer': 'a' },
    { id: 'LAND/Buildings', type: 'fill', source: 'esri', 'source-layer': 'b' },
    { id: 'WATER/Rivers', type: 'line', source: 'esri', 'source-layer': 'c' },
    {
      id: 'TRANSPORTATION/Highways',
      type: 'line',
      source: 'esri',
      'source-layer': 'd',
    },
    { id: 'LAND/Contours', type: 'line', source: 'esri', 'source-layer': 'e' },
    { id: 'LAND/Peaks', type: 'symbol', source: 'esri', 'source-layer': 'f' },
  ],
}

function layerIds(style: StyleSpecification): string[] {
  return style.layers.map((l) => l.id)
}

describe('buildBasemapStyle', () => {
  it('keeps every fill layer off the hybrid imagery', () => {
    const style = buildBasemapStyle('hybrid', bcStyle, 'light')

    expect(layerIds(style)).toEqual([
      'imagery',
      'WATER/Rivers',
      'TRANSPORTATION/Highways',
      'LAND/Peaks',
    ])
  })

  it('keeps fill layers on the standard basemap', () => {
    const style = buildBasemapStyle('standard', bcStyle, 'light')

    expect(layerIds(style)).toContain('WATER/Lakes')
    expect(layerIds(style)).toContain('LAND/Buildings')
  })
})
