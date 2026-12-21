import bbox from '@turf/bbox'
import { TriangleAlertIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { DensityLegend } from '@/components/density-legend'
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  type ClusterPointHover,
  MapClusterLayer,
  MapControls,
  MapPopup,
  Map as MapView,
  useMap,
} from '@/components/ui/map'
import { Spinner } from '@/components/ui/spinner'
import { useIncidents } from '@/hooks/use-incidents'
import { useLkiSegments } from '@/hooks/use-lki-segments'
import { useShowLoading } from '@/hooks/use-min-loading'
import { speciesIcons } from '@/lib/species-icons'
import { useIncidentLocateStore } from '@/stores/incident-locate-store'
import { useSegmentLocateStore } from '@/stores/segment-locate-store'
import type { components } from '@/types/api'
import { BoundaryLayer } from './components/boundary-layer'
import { DensityLayer } from './components/density-layer'
import { DrawControls } from './components/draw-controls'
import { IncidentHeatmapLayer } from './components/incident-heatmap-layer'
import { IncidentPopup } from './components/incident-popup'
import { IncidentTooltip } from './components/incident-tooltip'
import { LayerControls } from './components/layer-controls'
import { RouteLayer } from './components/route-layer'
import { RouteMarkers } from './components/route-markers'
import { ZoomToLocation } from './components/zoom-to-location'
import { useBcBasemapStyle } from './hooks/use-basemap-style'
import { useRouteFilterSync } from './hooks/use-route-filter-sync'
import { buildBasemapStyle } from './lib/bc-basemap-styles'
import { SLOTS } from './lib/layer-slots'
import { useLayerStore } from './store/layer-store'

type Incident = components['schemas']['Incident']

export type IncidentProperties = {
  id: number
  speciesName: string
  speciesColor: string
  speciesGroupName: string
  year: number
  accidentDate: string | null
  sex: string | null
  timeOfKill: string | null
  age: string | null
  quantity: number
  nearestTown: string | null
  serviceAreaName: string | null
  contractAreaNumber: number | null
  comments: string
}

type SelectedIncident = {
  coordinates: [number, number]
  properties: IncidentProperties
}

function toGeoJSON(
  incidents: Incident[],
): GeoJSON.FeatureCollection<GeoJSON.Point, IncidentProperties> {
  return {
    type: 'FeatureCollection',
    features: incidents
      .filter(
        (i): i is Incident & { latitude: number; longitude: number } =>
          i.latitude != null && i.longitude != null,
      )
      .map((i) => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [i.longitude, i.latitude],
        },
        properties: {
          id: i.id,
          speciesName: i.speciesName,
          speciesColor: i.speciesColor,
          speciesGroupName: i.speciesGroupName,
          year: i.year,
          accidentDate: i.accidentDate,
          sex: i.sex,
          timeOfKill: i.timeOfKill,
          age: i.age,
          quantity: i.quantity,
          nearestTown: i.nearestTown,
          serviceAreaName: i.serviceAreaName,
          contractAreaNumber: i.contractAreaNumber,
          comments: i.comments,
        },
      })),
  }
}

const CLUSTER_MAX_ZOOM = 22

const EMPTY_INCIDENT_FC: GeoJSON.FeatureCollection<
  GeoJSON.Point,
  IncidentProperties
> = { type: 'FeatureCollection', features: [] }

function LocateIncident({
  onLocate,
}: {
  onLocate: (target: SelectedIncident) => void
}) {
  const { map, isLoaded } = useMap()
  const target = useIncidentLocateStore((s) => s.target)
  const clear = useIncidentLocateStore((s) => s.clear)

  useEffect(() => {
    if (!target || !map || !isLoaded) return

    const { coordinates, properties } = target

    let cancelled = false
    let timeoutId: ReturnType<typeof setTimeout>

    const onMoveEnd = () => {
      if (cancelled) return
      // Simulate a click at the target to trigger spiderfy on any cluster
      const point = map.project(coordinates)
      const canvas = map.getCanvas()
      const rect = canvas.getBoundingClientRect()
      canvas.dispatchEvent(
        new MouseEvent('click', {
          clientX: rect.left + point.x,
          clientY: rect.top + point.y,
          bubbles: true,
        }),
      )
      // Open the popup after spiderfy animation completes
      timeoutId = setTimeout(() => {
        if (cancelled) return
        onLocate({ coordinates, properties })
        clear()
      }, 400)
    }

    // Wait a frame for the tab to become visible so the map container
    // has correct dimensions before flying
    const rafId = requestAnimationFrame(() => {
      if (cancelled) return
      map.resize()
      // Ends any move in progress first, so its moveend cannot reach the new listener
      map.stop()
      // Reduced motion fires moveend synchronously inside flyTo
      map.once('moveend', onMoveEnd)
      // Zoom to clusterMaxZoom - 1 so spiderfy activates on click
      map.flyTo({
        center: coordinates,
        zoom: CLUSTER_MAX_ZOOM - 1,
        duration: 1500,
      })
    })

    return () => {
      cancelled = true
      cancelAnimationFrame(rafId)
      clearTimeout(timeoutId)
      map.off('moveend', onMoveEnd)
    }
  }, [target, map, isLoaded, clear, onLocate])

  return null
}

function LocateSegment() {
  const { map, isLoaded } = useMap()
  const target = useSegmentLocateStore((s) => s.target)
  const clear = useSegmentLocateStore((s) => s.clear)
  const { data } = useLkiSegments({ enabled: target !== null })

  useEffect(() => {
    if (!target || !map || !isLoaded || !data) return

    const segment = data.find((s) => s.segmentId === target.segmentId)
    if (!segment) {
      clear()
      return
    }

    let cancelled = false

    const onMoveEnd = () => {
      if (!cancelled) clear()
    }

    const rafId = requestAnimationFrame(() => {
      if (cancelled) return
      map.resize()

      const [minLng, minLat, maxLng, maxLat] = bbox({
        type: 'Feature',
        geometry: segment.geometry,
        properties: {},
      })

      if (!Number.isFinite(minLng) || !Number.isFinite(maxLng)) {
        clear()
        return
      }

      // Reduced motion fires moveend synchronously inside fitBounds
      map.stop()
      map.once('moveend', onMoveEnd)
      map.fitBounds(
        [
          [minLng, minLat],
          [maxLng, maxLat],
        ],
        { padding: 80, duration: 1500 },
      )
    })

    return () => {
      cancelled = true
      cancelAnimationFrame(rafId)
      map.off('moveend', onMoveEnd)
    }
  }, [target, map, isLoaded, data, clear])

  return null
}

export function Component() {
  useRouteFilterSync()
  const { data: response, isLoading: incidentsLoading } = useIncidents()
  const [selected, setSelected] = useState<SelectedIncident | null>(null)
  const [hovered, setHovered] =
    useState<ClusterPointHover<IncidentProperties> | null>(null)
  const basemap = useLayerStore((s) => s.basemap)
  const densityVisible = useLayerStore((s) => s.layers.density)
  const heatmapVisible = useLayerStore((s) => s.layers.heatmap)
  const {
    data: bcStyle,
    isPending: basemapPending,
    isError: basemapFailed,
    refetch: refetchBasemap,
  } = useBcBasemapStyle()
  const showBasemapLoading = useShowLoading(basemapPending)

  const incidents = response?.data
  const prevIncidentsRef = useRef(incidents)
  if (prevIncidentsRef.current !== incidents) {
    prevIncidentsRef.current = incidents
    setSelected(null)
    setHovered(null)
  }

  useEffect(() => {
    if (heatmapVisible) {
      setSelected(null)
      setHovered(null)
    }
  }, [heatmapVisible])

  const geojson = useMemo(() => toGeoJSON(incidents ?? []), [incidents])

  // Avoids the supercluster rebuild that unmounting MapClusterLayer would cause.
  const clusterData = heatmapVisible ? EMPTY_INCIDENT_FC : geojson

  const styles = useMemo(() => {
    if (!bcStyle) return undefined
    return {
      light: buildBasemapStyle(basemap, bcStyle, 'light'),
      dark: buildBasemapStyle(basemap, bcStyle, 'dark'),
    }
  }, [basemap, bcStyle])

  if (!styles) {
    return (
      <div className="flex flex-1 items-center justify-center">
        {showBasemapLoading && (
          <Spinner className="text-muted-foreground size-6" />
        )}
        {basemapFailed && !showBasemapLoading && (
          <Alert variant="destructive" className="max-w-sm">
            <TriangleAlertIcon />
            <AlertTitle>Basemap unavailable</AlertTitle>
            <AlertDescription>
              The map could not be loaded. Please try again.
            </AlertDescription>
            <AlertAction>
              <Button
                variant="outline"
                size="xs"
                onClick={() => refetchBasemap()}
              >
                Retry
              </Button>
            </AlertAction>
          </Alert>
        )}
      </div>
    )
  }

  return (
    <MapView
      className="flex-1"
      center={[-124.5, 54.5]}
      zoom={5}
      styles={styles}
    >
      <MapControls
        position="top-left"
        showZoom
        showCompass
        showLocate
        showFullscreen
        showFitBounds
        fitBoundsData={geojson}
        showResetView
        resetViewCenter={[-124.5, 54.5]}
        resetViewZoom={5}
      />
      <div
        role="status"
        className="pointer-events-none absolute top-2 left-1/2 z-10 -translate-x-1/2"
      >
        {incidentsLoading && (
          <div className="border-border bg-background text-muted-foreground flex h-8 items-center gap-2 rounded-md border px-3 text-xs shadow-sm">
            <Spinner aria-hidden="true" className="size-3" />
            Loading incidents...
          </div>
        )}
      </div>
      <ZoomToLocation />
      <LayerControls position="top-right" />
      <DrawControls position="top-right" className="!top-12" />
      <LocateIncident onLocate={setSelected} />
      <LocateSegment />
      <DensityLayer />
      <BoundaryLayer />
      <RouteLayer />
      <RouteMarkers />
      {heatmapVisible && <IncidentHeatmapLayer data={geojson} />}
      <MapClusterLayer<IncidentProperties>
        data={clusterData}
        icons={speciesIcons}
        iconProperty="speciesGroupName"
        clusterRadius={80}
        clusterMaxZoom={CLUSTER_MAX_ZOOM}
        clusterThresholds={[50, 200]}
        countFont={['BC Sans Regular']}
        spiderfy
        clusterHull
        beforeId={SLOTS.incidents}
        onPointClick={(feature, coordinates) =>
          setSelected({ coordinates, properties: feature.properties })
        }
        onPointHover={setHovered}
      />
      {selected && (
        <MapPopup
          key={selected.properties.id}
          longitude={selected.coordinates[0]}
          latitude={selected.coordinates[1]}
          onClose={() => setSelected(null)}
        >
          <IncidentPopup
            properties={selected.properties}
            coordinates={selected.coordinates}
            onClose={() => setSelected(null)}
          />
        </MapPopup>
      )}
      {hovered && hovered.feature.properties.id !== selected?.properties.id && (
        <MapPopup
          key={`hover-${hovered.feature.properties.id}`}
          longitude={hovered.coordinates[0]}
          latitude={hovered.coordinates[1]}
          closeOnClick={false}
          focusAfterOpen={false}
          interactive={false}
        >
          <IncidentTooltip properties={hovered.feature.properties} />
        </MapPopup>
      )}
      {densityVisible && (
        <div className="border-border bg-background absolute bottom-2 left-2 z-10 flex h-8 items-center overflow-hidden rounded-md border px-3 shadow-sm">
          <DensityLegend />
        </div>
      )}
    </MapView>
  )
}
