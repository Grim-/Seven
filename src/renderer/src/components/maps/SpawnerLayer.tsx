import { useRef, type MouseEvent, type PointerEvent } from 'react'
import { Skull, Compass } from 'lucide-react'
import type { CreatureSpawner } from '@shared/maps'
import type { Point, Size } from '@shared/shapes'
import { cn } from '../../lib/cn'
import { useViewZoom } from '../space/viewZoom'
import { useSpaceDrag } from '../space/useSpaceDrag'

interface SpawnerLayerProps {
  spawners: CreatureSpawner[]
  selectedId: string | null
  snapTile?: Size
  onSelect: (spawner: CreatureSpawner) => void
  onMove: (id: string, at: Point) => void
  onMenu?: (spawner: CreatureSpawner, e: MouseEvent) => void
}

/** How a spawner looks on the map: its disposition-coloured pin and name. Placed and held spawners both use it. */
export function SpawnerPinFace({ spawner, selected = false }: { spawner: Pick<CreatureSpawner, 'name' | 'disposition' | 'facing' | 'spawnWhen'>; selected?: boolean }) {
  const borderClass =
    spawner.disposition === 'friendly'
      ? 'border-tint-green shadow-[0_0_12px_color-mix(in_srgb,var(--color-tint-green)_calc(40%*var(--glow)),transparent)]'
      : spawner.disposition === 'neutral'
      ? 'border-tint-amber-ink shadow-[0_0_12px_color-mix(in_srgb,var(--color-tint-amber-ink)_calc(40%*var(--glow)),transparent)]'
      : 'border-alert shadow-[0_0_12px_color-mix(in_srgb,var(--color-alert)_calc(50%*var(--glow)),transparent)]'

  return (
    <>
      {/* TOKEN CIRCLE */}
        <div
          className={cn(
            'relative h-11 w-11 rounded-full border-2 tone-well-90 flex items-center justify-center transition-all',
            borderClass,
            selected && 'ring-2 ring-ink ring-offset-1 ring-offset-shade scale-105'
          )}
        >
          <Skull
            className={cn(
              'h-5 w-5',
              spawner.disposition === 'friendly'
                ? 'text-tint-green-ink'
                : spawner.disposition === 'neutral'
                ? 'text-tint-amber-ink'
                : 'text-alert'
            )}
          />
          {spawner.facing !== undefined && spawner.facing !== 0 && (
            <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-ink rounded-full shadow-[0_0_4px_var(--color-ink)]" />
          )}
        </div>
    
        {/* LABEL PILL */}
        <div
          style={{ transform: `rotate(-${spawner.facing ?? 0}deg)` }}
          className="mt-1 flex items-center gap-1 tone-panel-90 border border-line px-1.5 py-0.5 font-ui text-[10px] text-ink whitespace-nowrap shadow-md pointer-events-none"
        >
          <span className="font-bold truncate max-w-[120px]">{spawner.name}</span>
          {spawner.spawnWhen === 'proximity' && <Compass className="h-2.5 w-2.5 text-secondary-ink" />}
        </div>
    </>
  )
}

function snapSpawnerPoint(raw: Point, snapTile: Size | undefined, alt: boolean): Point {
  const snap = Boolean(snapTile) !== alt
  const w = snapTile?.w ?? 32
  const h = snapTile?.h ?? 32
  if (!snap) return { x: Math.round(raw.x), y: Math.round(raw.y) }
  return {
    x: Math.round((Math.floor(raw.x / w) + 0.5) * w),
    y: Math.round((Math.floor(raw.y / h) + 0.5) * h)
  }
}

function SpawnerToken({
  spawner,
  selected,
  snapTile,
  onSelect,
  onMove,
  onMenu
}: {
  spawner: CreatureSpawner
  selected: boolean
  snapTile?: Size
  onSelect: (s: CreatureSpawner) => void
  onMove: (id: string, at: Point) => void
  onMenu?: (s: CreatureSpawner, e: MouseEvent) => void
}) {
  const zoom = useViewZoom()
  const boxRef = useRef<HTMLDivElement>(null)

  const drag = useSpaceDrag<'move'>(
    true,
    (d) => {
      onSelect(spawner)
      onMove(
        spawner.id,
        snapSpawnerPoint(
          { x: spawner.at.x + d.delta.x / zoom, y: spawner.at.y + d.delta.y / zoom },
          snapTile,
          d.alt
        )
      )
    },
    () => onSelect(spawner)
  )

  const livePt = drag.live
    ? snapSpawnerPoint(
        { x: spawner.at.x + drag.live.delta.x / zoom, y: spawner.at.y + drag.live.delta.y / zoom },
        snapTile,
        drag.live.alt
      )
    : spawner.at
  const posX = livePt.x
  const posY = livePt.y
  const radius = spawner.triggerRadius ?? 128

  return (
    <>
      {/* PROXIMITY DETECTION RADIUS CIRCLE */}
      {spawner.spawnWhen === 'proximity' && selected && (
        <div
          className="pointer-events-none absolute rounded-full border-2 border-dashed border-secondary-ink/60 bg-secondary-ink/5 transition-all"
          style={{
            left: posX - radius,
            top: posY - radius,
            width: radius * 2,
            height: radius * 2
          }}
        >
          <span className="absolute top-1 left-1/2 -translate-x-1/2 tone-panel-85 px-1.5 py-0.5 font-label text-[9px] text-secondary-ink caps font-bold border border-secondary-ink/40">
            Ambush Radius: {radius}px
          </span>
        </div>
      )}

      {/* TOKEN BODY */}
      <div
        ref={boxRef}
        data-hit
        onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
          drag.begin('move', boxRef)(e)
        }}
        onPointerMove={drag.move}
        onPointerUp={drag.end}
        onPointerCancel={drag.cancel}
        onContextMenu={(e) => {
          e.preventDefault()
          e.stopPropagation()
          onMenu?.(spawner, e)
        }}
        style={{
          left: posX,
          top: posY,
          transform: `translate(-50%, -50%) rotate(${spawner.facing ?? 0}deg) scale(${spawner.scale ?? 1})`
        }}
        className={cn(
          'pointer-events-auto absolute flex flex-col items-center cursor-grab active:cursor-grabbing select-none group touch-none',
          selected ? 'z-30' : 'z-20'
        )}
        title={`${spawner.name} (${spawner.monsterId}) · ${spawner.disposition} · Spawn: ${spawner.spawnWhen}`}
      >
        <SpawnerPinFace spawner={spawner} selected={selected} />
      </div>
    </>
  )
}

export function SpawnerLayer({
  spawners,
  selectedId,
  snapTile,
  onSelect,
  onMove,
  onMenu
}: SpawnerLayerProps) {
  if (!spawners || spawners.length === 0) return null

  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      {spawners.map((spawner) => (
        <SpawnerToken
          key={spawner.id}
          spawner={spawner}
          selected={selectedId === spawner.id}
          snapTile={snapTile}
          onSelect={onSelect}
          onMove={onMove}
          onMenu={onMenu}
        />
      ))}
    </div>
  )
}
