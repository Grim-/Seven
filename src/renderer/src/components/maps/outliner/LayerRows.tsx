import type { MouseEvent } from 'react'
import { ArrowDown, ArrowUp, ArrowUpFromLine, ChevronRight, Eye, EyeOff, FolderInput, Layers, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { changeLayer, childLayers, groupsIn, moveInto, moveLayer, type MapLayer } from '@shared/maps'
import { askText, confirmDelete, openMenu, ScrubNumber, type MenuItem } from '../../ui'
import { cn } from '../../../lib/cn'
import { layerTypeOf } from '../layerTypes'
import type { LayerDrag } from './useLayerDrag'

export interface LayerRowsHost {
  /** Every layer of the map, for edits that reach across it. */
  all: MapLayer[]
  onChange: (layers: MapLayer[]) => void
  /** The tile layer painted on. */
  active: string | null
  picked: ReadonlySet<string>
  onPick: (e: MouseEvent, id: string) => void
  closed: ReadonlySet<string>
  onFold: (id: string) => void
  drag: LayerDrag
}

const listed = (layer: MapLayer) => !layerTypeOf(layer)?.counted

/** What a layer row offers (its right-click menu and its … button): on every picked layer when it is one of them. */
export function layerRowActions(host: LayerRowsHost, layer: MapLayer, siblings: MapLayer[], nested: boolean): MenuItem[] {
  const { all, onChange, picked } = host
  const ids = picked.size > 1 && picked.has(layer.id) ? [...picked] : [layer.id]
  const many = ids.length > 1
  const each = (edit: (layers: MapLayer[], id: string) => MapLayer[]) => onChange(ids.reduce(edit, all))
  const index = siblings.findIndex((l) => l.id === layer.id)
  const step = (by: number) => {
    let to = index + by
    while (to >= 0 && to < siblings.length && !listed(siblings[to])) to += by
    if (to >= 0 && to < siblings.length) onChange(moveLayer(all, layer.id, to))
  }
  const holders = groupsIn(all)
  const groups = holders.filter((g) => !ids.includes(g.id))
  const holderOf = (id: string | null) => (id ? holders.find((g) => childLayers(g)?.some((c) => c.id === id))?.id ?? null : null)
  return [
    {
      label: layer.visible ? 'Hide' : 'Show',
      icon: layer.visible ? <EyeOff /> : <Eye />,
      onSelect: () => each((list, id) => changeLayer(list, id, (l) => ({ ...l, visible: !layer.visible }) as MapLayer))
    },
    {
      label: 'Rename',
      icon: <Pencil />,
      disabled: many,
      onSelect: () =>
        askText('Rename layer', 'Name', layer.name, async (name) => {
          if (name.trim()) onChange(changeLayer(all, layer.id, (l) => ({ ...l, name: name.trim() }) as MapLayer))
        })
    },
    { label: 'Move up', icon: <ArrowUp />, disabled: many || index <= 0, onSelect: () => step(-1) },
    { label: 'Move down', icon: <ArrowDown />, disabled: many || index >= siblings.length - 1, onSelect: () => step(1) },
    {
      label: many ? `Put ${ids.length} into group` : 'Put into group',
      icon: <FolderInput />,
      disabled: !groups.length,
      children: groups.map((g) => ({ label: g.name, onSelect: () => each((list, id) => moveInto(list, id, g.id)) }))
    },
    ...(nested ? [{ label: many ? `Take ${ids.length} out` : 'Take out of group', icon: <ArrowUpFromLine />, onSelect: () => each((list, id) => moveInto(list, id, holderOf(holderOf(id)))) }] : []),
    { separator: true, label: '' },
    {
      label: many ? `Delete ${ids.length} layers` : 'Delete layer',
      icon: <Trash2 />,
      danger: true,
      onSelect: () =>
        confirmDelete(many ? `Delete ${ids.length} layers?` : `Delete "${layer.name}"?`, 'Layers inside groups go with them.', async () =>
          each((list, id) => changeLayer(list, id, () => null))
        )
    }
  ]
}

function LayerRow({ host, layer, siblings, depth }: { host: LayerRowsHost; layer: MapLayer; siblings: MapLayer[]; depth: number }) {
  const { active, picked, onPick, closed, onFold, drag, all, onChange } = host
  const type = layerTypeOf(layer)
  const kids = childLayers(layer)
  const open = !closed.has(layer.id)
  const isPicked = picked.has(layer.id)
  const spot = drag.spotOn(layer.id)
  const opacity = typeof layer.opacity === 'number' ? layer.opacity : 1
  const menu = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const ids = picked.size > 1 && isPicked ? picked.size : 1
    openMenu(e, ids > 1 ? `${ids} layers` : layer.name, layerRowActions(host, layer, siblings, depth > 0))
  }
  const set = (patch: Partial<MapLayer>) => onChange(changeLayer(all, layer.id, (l) => ({ ...l, ...patch }) as MapLayer))
  return (
    <>
      <div
        {...drag.rowProps(layer, Boolean(kids))}
        onClick={(e) => onPick(e, layer.id)}
        onContextMenu={menu}
        style={{ paddingLeft: 6 + depth * 14 }}
        className={cn(
          'group relative flex h-7 shrink-0 cursor-pointer items-center gap-1 border-l-2 pr-1 select-none transition-colors',
          isPicked ? 'border-l-accent bg-accent/12' : active === layer.id ? 'border-l-secondary-ink bg-secondary/10' : 'border-l-transparent hover:bg-ink/[0.04]',
          spot === 'into' && 'outline outline-1 -outline-offset-1 outline-accent',
          spot === 'before' && 'shadow-[inset_0_2px_0_var(--color-accent)]',
          spot === 'after' && 'shadow-[inset_0_-2px_0_var(--color-accent)]'
        )}
      >
        {kids ? (
          <button
            type="button"
            title={open ? 'Fold' : 'Unfold'}
            onClick={(e) => {
              e.stopPropagation()
              onFold(layer.id)
            }}
            className="grid h-5 w-4 shrink-0 cursor-pointer place-items-center text-faint hover:text-ink"
          >
            <ChevronRight className={cn('h-3 w-3 transition-transform', open && 'rotate-90')} />
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}
        <button
          type="button"
          title={layer.visible ? 'Hide' : 'Show'}
          onClick={(e) => {
            e.stopPropagation()
            set({ visible: !layer.visible })
          }}
          className={cn('grid h-5 w-5 shrink-0 cursor-pointer place-items-center', layer.visible ? 'text-dim hover:text-ink' : 'text-faint/50 hover:text-dim')}
        >
          {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
        </button>
        <span className="grid h-5 w-5 shrink-0 place-items-center" title={type?.label(layer) ?? 'Layer'}>
          {type ? <type.Icon layer={layer} open={open} /> : <Layers className="h-3.5 w-3.5 text-dim" />}
        </span>
        <span className={cn('min-w-0 flex-1 truncate font-ui text-[12px]', layer.visible ? 'text-ink' : 'text-faint line-through')} title={layer.name}>
          {layer.name}
        </span>
        {isPicked && picked.size === 1 ? (
          <div onClick={(e) => e.stopPropagation()} className="w-16 shrink-0">
            <ScrubNumber value={Math.round(opacity * 100)} min={5} max={100} unit="%" title="Opacity" onChange={(v) => set({ opacity: v / 100 })} />
          </div>
        ) : (
          opacity < 1 && <span className="shrink-0 font-data text-[10px] text-faint group-hover:hidden">{Math.round(opacity * 100)}%</span>
        )}
        <button type="button" title="Layer actions" onClick={menu} className="hidden h-5 w-5 shrink-0 cursor-pointer place-items-center text-dim hover:text-accent group-hover:grid">
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>
      </div>
      {kids && open && <LayerRows host={host} list={kids} depth={depth + 1} />}
    </>
  )
}

/** A list of layer rows (groups unfold into theirs); things the list only counts get no row. */
export function LayerRows({ host, list, depth = 0 }: { host: LayerRowsHost; list: MapLayer[]; depth?: number }) {
  return (
    <>
      {list.filter(listed).map((layer) => (
        <LayerRow key={layer.id} host={host} layer={layer} siblings={list} depth={depth} />
      ))}
    </>
  )
}

/** The ids of the layer rows `list` shows, top to bottom (for picking a run with Shift). */
export function layerRowOrder(list: MapLayer[], closed: ReadonlySet<string>): string[] {
  return list.filter(listed).flatMap((l) => {
    const kids = childLayers(l)
    return [l.id, ...(kids && !closed.has(l.id) ? layerRowOrder(kids, closed) : [])]
  })
}
