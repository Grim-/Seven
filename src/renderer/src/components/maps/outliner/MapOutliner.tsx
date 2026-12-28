import { useMemo, useState, type MouseEvent, type ReactNode } from 'react'
import { Boxes, Layers3, Map as MapIcon, Plus, Skull } from 'lucide-react'
import type { MapData, MapLayer } from '@shared/maps'
import { openMenu, Segmented, type MenuItem } from '../../ui'
import { useViewPlace } from '../../../lib/viewPlace'
import { pickWith } from '../../../lib/picking'
import { PropThumb } from '../PropThumb'
import { LayerRows, layerRowOrder, type LayerRowsHost } from './LayerRows'
import { OutlineSection } from './OutlineSection'
import { ThingGroupRow } from './ThingGroupRow'
import { useLayerDrag } from './useLayerDrag'
import { useSpaceOutline, type OutlineGroup, type OutlineSection as Section } from './useSpaceOutline'

export interface ThingGroupHandlers {
  onPick: (group: OutlineGroup) => void
  onMenu: (e: MouseEvent, group: OutlineGroup) => void
}

interface Props {
  map: MapData
  /** The map layer worked on (what the list shows unless All maps is on); null when the map has none. */
  current: string | null
  onChangeLayers: (layers: MapLayer[]) => void
  /** The tile layer painted on. */
  active: string | null
  /** A layer row clicked (one of another map layer, picked under All maps, goes to that map layer). */
  onLayer: (id: string) => void
  /** The things picked on the map (thing keys): groups wholly picked are lit. */
  picked: readonly string[]
  props: ThingGroupHandlers
  spawners: ThingGroupHandlers
  /** New layers: the + on each Layers header, and the right-click menu on the list. */
  adds: MenuItem[]
  /** Kept by the view: whether every map layer is shown, not just the one worked on. */
  place: string
  /** Small controls at the right of the top bar (Map Studio's Overlays). */
  aside?: ReactNode
}

/**
 * Map Studio's layer list: the map layer worked on (its layers, its props and spawners counted by look rather than one
 * row each), or with All maps every map layer under its name.
 */
export function MapOutliner({ map, current, onChangeLayers, active, onLayer, picked, props, spawners, adds, place, aside }: Props) {
  const sections = useSpaceOutline(map)
  const [all, setAll] = useViewPlace<boolean>(`${place}.allMaps`, false)
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set())
  const [rowsPicked, setRowsPicked] = useState<ReadonlySet<string>>(new Set())
  const [anchor, setAnchor] = useState<string | null>(null)
  const drag = useLayerDrag(map.layers, rowsPicked, onChangeLayers)
  const mapLayers = sections.length
  const shown = all || mapLayers < 2 ? sections : sections.filter((s) => s.layer.id === current)
  const order = useMemo(() => shown.flatMap((s) => layerRowOrder(s.rows, folded)), [shown, folded])
  const pickedSet = useMemo(() => new Set(picked), [picked])

  const fold = (key: string) =>
    setFolded((was) => {
      const next = new Set(was)
      if (!next.delete(key)) next.add(key)
      return next
    })

  const host: LayerRowsHost = {
    all: map.layers,
    onChange: onChangeLayers,
    active,
    picked: rowsPicked,
    onPick: (e, id) => {
      const run = pickWith(e, id, { picked: [...rowsPicked], anchor, selected: active, order })
      setRowsPicked(new Set(run ? run.picked : [id]))
      setAnchor(run ? run.anchor : id)
      if (!run) onLayer(id)
    },
    closed: folded,
    onFold: fold,
    drag
  }

  const groups = (key: string, title: string, icon: ReactNode, list: OutlineGroup[], on: ThingGroupHandlers, thumb: (g: OutlineGroup) => ReactNode) =>
    list.length > 0 && (
      <OutlineSection icon={icon} title={title} count={list.reduce((n, g) => n + g.ids.length, 0)} open={!folded.has(key)} onFold={() => fold(key)}>
        {list.map((g) => (
          <ThingGroupRow key={g.key} group={g} thumb={thumb(g)} picked={g.things.every((t) => pickedSet.has(t))} onPick={on.onPick} onMenu={on.onMenu} />
        ))}
      </OutlineSection>
    )

  const body = (s: Section) => {
    const id = s.layer.id
    return (
      <>
        <OutlineSection
          icon={<Layers3 className="h-3 w-3" />}
          title="Layers"
          count={s.rows.length}
          open={!folded.has(`${id}:layers`)}
          onFold={() => fold(`${id}:layers`)}
          aside={
            <button
              type="button"
              title="New layer"
              onClick={(e) => {
                e.stopPropagation()
                openMenu(e, 'New layer', adds)
              }}
              className="grid h-5 w-5 shrink-0 cursor-pointer place-items-center text-dim hover:text-accent"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          }
        >
          <LayerRows host={host} list={s.rows} />
        </OutlineSection>
        {groups(`${id}:props`, 'Props', <Boxes className="h-3 w-3" />, s.props, props, (g) => <PropThumb image={g.image} name={g.name} sizeClass="h-6 w-6" />)}
        {groups(`${id}:spawners`, 'Spawners', <Skull className="h-3 w-3" />, s.spawners, spawners, () => <Skull className="h-3.5 w-3.5 text-alert" />)}
      </>
    )
  }

  const titled = all || mapLayers > 1
  return (
    <div className="flex h-full min-h-0 flex-col select-none">
      {(mapLayers > 1 || aside) && (
        <div className="flex shrink-0 items-center gap-2 border-b border-line/40 tone-panel-50 px-2 py-1.5">
          {mapLayers > 1 && (
          <Segmented
            value={all ? 'all' : 'this'}
            options={[
              { value: 'this', label: sections.find((s) => s.layer.id === current)?.layer.name ?? 'This map', hint: 'Only the map layer worked on' },
              { value: 'all', label: 'All maps', hint: 'Every map layer, under its name' }
            ]}
            onChange={(v) => setAll(v === 'all')}
          />
          )}
          <div className="ml-auto flex items-center gap-1">{aside}</div>
        </div>
      )}
      <div
        className="min-h-0 flex-1 overflow-y-auto"
        onContextMenu={(e) => {
          e.preventDefault()
          openMenu(e, 'New layer', adds)
        }}
      >
        {shown.map((s) => {
          const id = s.layer.id
          if (!titled || !all) return <div key={id}>{body(s)}</div>
          return (
            <OutlineSection key={id} strong pinned icon={<MapIcon className="h-3.5 w-3.5 text-accent" />} title={s.layer.name} open={!folded.has(id)} onFold={() => fold(id)}>
              {body(s)}
            </OutlineSection>
          )
        })}
      </div>
    </div>
  )
}
