import { useMemo, type MouseEvent } from 'react'
import { Map as MapIcon, Plus, Trash2 } from 'lucide-react'
import type { MapData, MapLayerData } from '@shared/maps'
import type { HeldMap } from '@shared/mapLayers'
import { COLLISION_CHUNK } from '@shared/mapLayers/chunk'
import { overviewKeysOver, overviewLevels, overviewPlace } from '@shared/mapLayers/overview'
import { mapSpaces } from '@shared/mapLayers/completeMap'
import { cn } from '../../lib/cn'
import { openMenu, type MenuItem } from '../ui'
import { useOverviewPictures } from './useOverviewPictures'

/** A thumbnail's side, in screen pixels. */
const THUMB_PX = 44

/** A space's picture from its stored overview: the fewest pictures that cover it, fitted into the thumbnail. */
export function MapLayerThumb({ held, space, size = THUMB_PX }: { held: HeldMap | null; space: MapLayerData; size?: number }) {
  const { area } = space
  const side = Math.max(1, area.columns, area.rows)
  const level = Math.min(overviewLevels(area) - 1, Math.max(0, Math.ceil(Math.log2(side / COLLISION_CHUNK))))
  const keys = useMemo(() => overviewKeysOver(area, level), [area, level])
  const urls = useOverviewPictures(held, space.id, level, keys)
  const scale = size / side
  return (
    <span className="relative block overflow-hidden" style={{ width: area.columns * scale, height: area.rows * scale }}>
      {keys.map((key) => {
        const url = urls.get(key)
        if (!url) return null
        const { column, row, span } = overviewPlace(key, level)
        return (
          <img
            key={key}
            src={url}
            alt=""
            draggable={false}
            className="absolute max-w-none [image-rendering:pixelated]"
            style={{ left: (column - area.column) * scale, top: (row - area.row) * scale, width: span * scale, height: span * scale }}
          />
        )
      })}
    </span>
  )
}

interface Props {
  map: MapData
  /** The map's chunks, whose stored overview draws the thumbnails; null draws none. */
  held: HeldMap | null
  /** The map layer picked (by id); null when none is. */
  active: string | null
  onPick: (space: MapLayerData) => void
  /** Given, a + makes a new, empty map layer. */
  onAdd?: () => void
  /** Given (editors only — never Play view), allows deleting a map layer when more than one exists. */
  onRemove?: (space: MapLayerData) => void
  className?: string
}

/**
 * The one way to move between a map's map layers, in every view of a map: a thumbnail of each (click goes to it), the
 * picked one lit, and in editors a + for a new one and delete (hover icon or right-click) when more than one exists.
 * Shows nothing for a map with one map layer and no +.
 */
export function MapLayerSwitcher({ map, held, active, onPick, onAdd, onRemove, className }: Props) {
  const spaces = useMemo(() => mapSpaces(map), [map.layers])
  if (spaces.length < 2 && !onAdd) return null
  const current = spaces.find((s) => s.id === active) ?? spaces[0]
  const canDelete = Boolean(onRemove && spaces.length > 1)
  const menuFor = (e: MouseEvent, target?: MapLayerData) => {
    e.preventDefault()
    e.stopPropagation()
    const items: MenuItem[] = spaces.map((s) => ({ label: `Go to ${s.name}`, icon: <MapIcon />, disabled: s === current, onSelect: () => onPick(s) }))
    if (onAdd) items.push({ separator: true, label: '' }, { label: 'New map layer', icon: <Plus />, onSelect: () => onAdd() })
    if (canDelete && onRemove) {
      const del = target ?? current
      if (del) {
        items.push({ separator: true, label: '' }, { label: `Delete ${del.name}`, icon: <Trash2 />, danger: true, onSelect: () => onRemove(del) })
      }
    }
    openMenu(e, target ? target.name : 'Map layers', items)
  }
  return (
    <div data-slate-avoid="bottom" onContextMenu={(e) => menuFor(e)} className={cn('pointer-events-auto flex items-end gap-1.5 border border-line/60 tone-panel-90 p-1.5 shadow-panel', className)}>
      {spaces.map((s) => (
        <div key={s.id} className="group relative shrink-0" onContextMenu={(e) => menuFor(e, s)}>
          <button
            type="button"
            title={`${s.name} · ${s.area.columns}×${s.area.rows}`}
            onClick={() => onPick(s)}
            className={cn(
              'notch-sm flex shrink-0 flex-col items-center gap-1 border tone-well-75 p-1 transition-colors hover:border-accent touch:p-2',
              s === current ? 'border-accent text-accent' : 'border-line text-dim hover:text-ink'
            )}
          >
            <span className="flex items-center justify-center" style={{ width: THUMB_PX, height: THUMB_PX }}>
              <MapLayerThumb held={held} space={s} />
            </span>
            <span className="type-label max-w-[52px] truncate font-label text-[9px]">{s.name}</span>
          </button>
          {canDelete && onRemove && (
            <button
              type="button"
              title={`Delete map layer "${s.name}"`}
              onClick={(e) => {
                e.stopPropagation()
                onRemove(s)
              }}
              className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center border border-line/60 tone-panel-95 text-dim opacity-0 transition-opacity hover:border-alert hover:text-alert group-hover:opacity-100 touch:opacity-100 cursor-pointer"
            >
              <Trash2 className="h-2.5 w-2.5" />
            </button>
          )}
        </div>
      ))}
      {onAdd && (
        <button
          type="button"
          title="New map layer"
          onClick={() => onAdd()}
          className="notch-sm flex shrink-0 items-center justify-center border border-dashed border-line tone-well-50 text-dim transition-colors hover:border-accent hover:text-accent"
          style={{ width: THUMB_PX + 10, height: THUMB_PX + 10 }}
        >
          <Plus className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}
