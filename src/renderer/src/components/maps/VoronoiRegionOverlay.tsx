import { useId, useMemo, useState } from 'react'
import { MapPin, Waves } from 'lucide-react'
import { classifyMapTerrain, terrainDomainAt, traceTerrainDomainPath, type TerrainDomain } from '@shared/game/mapTerrain'
import { voronoiCellPolygon } from '@shared/game/zones'
import type { MapData } from '@shared/maps'
import type { Point, Size } from '@shared/shapes'
import type { WorldEntity } from '@shared/world'
import { cn } from '../../lib/cn'

const LAND_TINT_VARS = [
  'var(--color-accent)',
  'var(--color-ok)',
  'var(--color-warn)',
  'var(--color-tint-amber)',
  'var(--color-tint-purple)',
  'var(--color-alert)',
  'var(--color-secondary-ink)'
] as const

const WATER_TINT_VARS = [
  'var(--color-tint-cyan)',
  'var(--color-secondary-ink)',
  'var(--color-tint-purple)',
  'var(--color-accent-soft)'
] as const

function colorVarFor(domain: TerrainDomain, idx: number): string {
  const palette = domain === 'water' ? WATER_TINT_VARS : LAND_TINT_VARS
  return palette[idx % palette.length]
}

interface VoronoiRegionOverlayProps {
  map: MapData
  area: Size
  seeds: Record<string, Point>
  regions: Record<string, WorldEntity>
  selectedRegion: string | null
  editable: boolean
  zoom?: number
  onSelectRegion: (regionKey: string) => void
  onMoveSeed: (regionKey: string, next: Point) => void
}

/**
 * Interactive Land/Water Domain-Separated Voronoi Region overlay rendered inside `MapCanvas`:
 * - Classifies map terrain into exact **Land** and **Water** coastline masks (`classifyMapTerrain` + `traceTerrainDomainPath`).
 * - **Land Region seeds** partition ONLY land tiles (strictly clipped to exact island/continent coastlines — ZERO ocean bleed).
 * - **Water / Sea Region seeds** partition ONLY water tiles as a completely separate polygon set (strictly clipped to ocean/sea shorelines — ZERO land bleed).
 * - Dragging any pin across a shoreline switches that region cleanly between Land and Water domains at 60 FPS.
 */
export function VoronoiRegionOverlay({
  map,
  area,
  seeds,
  regions,
  selectedRegion,
  editable,
  zoom = 1,
  onSelectRegion,
  onMoveSeed
}: VoronoiRegionOverlayProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [dragging, setDragging] = useState<{ key: string; at: Point } | null>(null)

  // Memoize coastline geometry strictly against map tile layers so dragging pins runs in microseconds
  const terrain = useMemo(() => {
    const mask = classifyMapTerrain(map)
    if (!mask || mask.waterCount === 0 || mask.landCount === 0) {
      return { mask: null, hasSplit: false, landPath: '', waterPath: '' }
    }
    return {
      mask,
      hasSplit: true,
      landPath: traceTerrainDomainPath(mask, 'land'),
      waterPath: traceTerrainDomainPath(mask, 'water')
    }
  }, [map.layers, map.tile.w, map.tile.h, map.tilesets])

  const liveSeeds = useMemo(() => {
    if (!dragging) return seeds
    return { ...seeds, [dragging.key]: dragging.at }
  }, [seeds, dragging])

  const { landSeeds, waterSeeds, pinEntries } = useMemo(() => {
    const land: Record<string, Point> = {}
    const water: Record<string, Point> = {}
    const pins: { key: string; seed: Point; domain: TerrainDomain; domainIdx: number }[] = []
    let landIdx = 0
    let waterIdx = 0

    for (const [key, pt] of Object.entries(liveSeeds)) {
      if (!(key in regions)) continue
      const domain: TerrainDomain = terrain.hasSplit ? terrainDomainAt(terrain.mask, pt) : 'land'
      if (domain === 'water') {
        water[key] = pt
        pins.push({ key, seed: pt, domain, domainIdx: waterIdx++ })
      } else {
        land[key] = pt
        pins.push({ key, seed: pt, domain, domainIdx: landIdx++ })
      }
    }
    return { landSeeds: land, waterSeeds: water, pinEntries: pins }
  }, [liveSeeds, regions, terrain.hasSplit, terrain.mask])

  if (!pinEntries.length) return null

  const landClipId = `voronoi-land-${uid}`
  const waterClipId = `voronoi-water-${uid}`

  const startDrag = (e: React.PointerEvent, key: string, origin: Point) => {
    e.preventDefault()
    e.stopPropagation()
    onSelectRegion(key)
    if (!editable) return

    const startClientX = e.clientX
    const startClientY = e.clientY
    const scale = Math.max(0.05, zoom)
    let latest: Point = origin

    setDragging({ key, at: origin })

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClientX) / scale
      const dy = (ev.clientY - startClientY) / scale
      latest = {
        x: Math.round(Math.max(8, Math.min(area.w - 8, origin.x + dx))),
        y: Math.round(Math.max(8, Math.min(area.h - 8, origin.y + dy)))
      }
      setDragging({ key, at: latest })
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      setDragging(null)
      if (latest.x !== origin.x || latest.y !== origin.y) {
        onMoveSeed(key, latest)
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const landEntries = pinEntries.filter((p) => p.domain === 'land')
  const waterEntries = pinEntries.filter((p) => p.domain === 'water')

  return (
    <div
      style={{ width: area.w, height: area.h }}
      className="pointer-events-none absolute left-0 top-0 z-[1] overflow-hidden select-none"
    >
      <svg width={area.w} height={area.h} className="pointer-events-none absolute inset-0">
        {terrain.hasSplit && (
          <defs>
            {terrain.landPath && (
              <clipPath id={landClipId} clipPathUnits="userSpaceOnUse">
                <path d={terrain.landPath} clipRule="evenodd" />
              </clipPath>
            )}
            {terrain.waterPath && (
              <clipPath id={waterClipId} clipPathUnits="userSpaceOnUse">
                <path d={terrain.waterPath} clipRule="evenodd" />
              </clipPath>
            )}
          </defs>
        )}

        {/* LAND VORONOI POLYGON SET (strictly clipped to land coastlines — zero ocean bleed) */}
        {landEntries.length > 0 && (
          <g clipPath={terrain.hasSplit && terrain.landPath ? `url(#${landClipId})` : undefined}>
            {landEntries.map(({ key, domainIdx }) => {
              const poly = voronoiCellPolygon(key, landSeeds, area)
              if (poly.length < 3) return null
              const color = colorVarFor('land', domainIdx)
              const isSelected = selectedRegion === key
              const pts = poly.map((p) => `${p.x},${p.y}`).join(' ')
              return (
                <polygon
                  key={key}
                  points={pts}
                  fill={`color-mix(in srgb, ${color} ${isSelected ? '20%' : '11%'}, transparent)`}
                  stroke={`color-mix(in srgb, ${color} ${isSelected ? '90%' : '55%'}, transparent)`}
                  strokeWidth={isSelected ? 2.5 : 1.5}
                  strokeDasharray={isSelected ? undefined : '8 5'}
                />
              )
            })}
            {/* Crisp shoreline border tracing the land coastline */}
            {terrain.hasSplit && terrain.landPath && (
              <path
                d={terrain.landPath}
                fill="none"
                fillRule="evenodd"
                stroke="color-mix(in srgb, var(--color-accent) 55%, transparent)"
                strokeWidth={2}
              />
            )}
          </g>
        )}

        {/* WATER / SEA VORONOI POLYGON SET (completely separate set of polygons for oceans & seas) */}
        {waterEntries.length > 0 && terrain.hasSplit && terrain.waterPath && (
          <g clipPath={`url(#${waterClipId})`}>
            {waterEntries.map(({ key, domainIdx }) => {
              const poly = voronoiCellPolygon(key, waterSeeds, area)
              if (poly.length < 3) return null
              const color = colorVarFor('water', domainIdx)
              const isSelected = selectedRegion === key
              const pts = poly.map((p) => `${p.x},${p.y}`).join(' ')
              return (
                <polygon
                  key={key}
                  points={pts}
                  fill={`color-mix(in srgb, ${color} ${isSelected ? '20%' : '10%'}, transparent)`}
                  stroke={`color-mix(in srgb, ${color} ${isSelected ? '90%' : '50%'}, transparent)`}
                  strokeWidth={isSelected ? 2.5 : 1.5}
                  strokeDasharray="4 6"
                />
              )
            })}
          </g>
        )}

        {/* Region Labels */}
        {pinEntries.map(({ key, seed, domain, domainIdx }) => {
          const color = colorVarFor(domain, domainIdx)
          const name = String(regions[key]?.Name || key)
          return (
            <text
              key={`lbl-${key}`}
              x={seed.x}
              y={seed.y + 24}
              textAnchor="middle"
              fill={`color-mix(in srgb, ${color} 92%, var(--color-ink))`}
              fontSize={12}
              fontWeight={700}
              style={{
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                textShadow: '0 1px 6px color-mix(in srgb, var(--color-canvas) 95%, transparent)'
              }}
            >
              {domain === 'water' ? `${name} · Sea` : name}
            </text>
          )
        })}
      </svg>

      {/* Interactive Draggable Voronoi Seed Pins */}
      {pinEntries.map(({ key, seed, domain, domainIdx }) => {
        const color = colorVarFor(domain, domainIdx)
        const isSelected = selectedRegion === key
        const name = String(regions[key]?.Name || key)
        const isWater = domain === 'water'
        return (
          <button
            key={key}
            type="button"
            title={
              editable
                ? `Drag to reshape ${isWater ? 'Water/Sea' : 'Land'} Voronoi region "${name}"`
                : `${name} (${isWater ? 'Water' : 'Land'})`
            }
            onPointerDown={(e) => startDrag(e, key, seed)}
            style={{
              left: seed.x,
              top: seed.y,
              borderColor: color,
              color
            }}
            className={cn(
              'pointer-events-auto absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 bg-bg/90 shadow-lg transition-transform',
              editable ? 'cursor-grab active:cursor-grabbing hover:scale-115' : 'cursor-pointer',
              isSelected && 'scale-120 ring-2 ring-accent'
            )}
          >
            {isWater ? <Waves className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
          </button>
        )
      })}
    </div>
  )
}
