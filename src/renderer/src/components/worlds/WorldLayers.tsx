import { useMemo, type MouseEvent } from 'react'
import { ArrowDown, ArrowRight, ArrowUp, Map as MapIcon, Plus } from 'lucide-react'
import type { WorldMapUse } from '@shared/maps'
import type { WorldEntity } from '@shared/world'
import { depthLabel, worldLayerJoins, worldLayerOf, worldLayersInOrder, type WorldLayerDef, type WorldLayerJoin } from '@shared/worldLayers'
import { mainMapItem, mainMapMark } from './mainMap'
import { MapChip } from './MapChip'
import { useMapRename } from './useMapRename'
import { Button, CountStepper, InlineEdit, openMenu } from '../ui'
import { mapWorldLayerItem, newWorldLayer, renameWorldLayer, setWorldLayerDepth, useWorldLayers, worldLayerItems } from './worldLayerActions'

interface WorldLayersProps {
  world: string
  mainMap: string | null
  uses: readonly WorldMapUse[]
  places: Record<string, WorldEntity>
  activeMap: string | null
  onShowMap: (map: string) => void
}

/** One band of the stack: a world layer (or the maps on none), its maps and the doors leading out of it. */
interface Band {
  layer: WorldLayerDef | null
  maps: string[]
  joins: WorldLayerJoin[]
}

const depthOf = (layer: WorldLayerDef | null | undefined): number => layer?.depth ?? 0

/** World Studio's World Layers slate: every world layer top first, its maps, and the places joining layers. */
export function WorldLayers({ world, mainMap, uses, places, activeMap, onShowMap }: WorldLayersProps) {
  const layers = useWorldLayers(world)
  const rename = useMapRename(world)
  const bands = useMemo<Band[]>(() => {
    const joins = worldLayerJoins(layers, uses)
    const unlayered = uses.map((u) => u.map).filter((m) => !worldLayerOf(layers, m))
    const stack: Band[] = worldLayersInOrder(layers).map((l) => ({ layer: l, maps: l.maps, joins: joins.filter((j) => j.from === l.id) }))
    return unlayered.length || !layers.length ? [...stack, { layer: null, maps: unlayered, joins: joins.filter((j) => j.from === null) }] : stack
  }, [layers, uses])
  const mapName = (map: string) => uses.find((u) => u.map === map)?.instance.name ?? map
  const layerById = (id: string | null) => (id ? layers.find((l) => l.id === id) ?? null : null)
  const blankMenu = (e: MouseEvent) => {
    if (e.target !== e.currentTarget) return
    openMenu(e, 'World layers', [{ label: 'New world layer…', icon: <Plus />, onSelect: () => newWorldLayer(world, layers) }])
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-bg">
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3" onContextMenu={blankMenu}>
        {bands.map((band) => (
          <section
            key={band.layer?.id ?? ''}
            className="border border-line/50 tone-panel-50"
            onContextMenu={(e) => {
              if (!band.layer || e.defaultPrevented) return
              openMenu(e, band.layer.name, worldLayerItems(world, layers, band.layer))
            }}
          >
            <header className="flex items-center gap-2 border-b border-line/40 px-2 py-1.5">
              {band.layer ? (
                <>
                  <span title="Depth: 0 ground, below is negative, above is positive; equal depths sit beside each other">
                    <CountStepper small min={-99} max={99} value={band.layer.depth} onChange={(d) => band.layer && setWorldLayerDepth(world, layers, band.layer.id, d)} />
                  </span>
                  <InlineEdit
                    required
                    className="min-w-0 flex-1 font-label text-xs font-bold text-ink"
                    value={band.layer.name}
                    onSave={(name) => band.layer && renameWorldLayer(world, layers, band.layer.id, name)}
                  />
                  <span className="type-label text-faint">{depthLabel(band.layer.depth)}</span>
                </>
              ) : (
                <span className="type-label text-dim">{layers.length ? 'On no layer' : 'Every map · no world layers yet'}</span>
              )}
            </header>
            <div className="flex flex-wrap gap-1.5 p-2">
              {band.maps.map((map) => (
                <MapChip
                  key={map}
                  name={mapName(map)}
                  current={map === activeMap}
                  icon={mainMapMark({ id: world, mainMap }, map) ?? <MapIcon className="h-3 w-3" />}
                  title={`${mapName(map)} · Double-click to rename · Right-click to move it to another world layer`}
                  rename={rename.chip(map)}
                  onClick={() => onShowMap(map)}
                  onMenu={(e) => {
                    e.preventDefault()
                    openMenu(e, mapName(map), [{ label: 'Show', icon: <MapIcon />, onSelect: () => onShowMap(map) }, rename.item(map), mainMapItem({ id: world, mainMap }, map), mapWorldLayerItem(world, layers, map)])
                  }}
                />
              ))}
              {!band.maps.length && <span className="type-label text-faint">No maps · right-click a map to put it here</span>}
            </div>
            {band.joins.length > 0 && (
              <ul className="flex flex-col gap-1 border-t border-line/40 p-2">
                {band.joins.map((j) => {
                  const to = layerById(j.to)
                  const rise = depthOf(to) - depthOf(band.layer)
                  const Arrow = rise < 0 ? ArrowDown : rise > 0 ? ArrowUp : ArrowRight
                  return (
                    <li key={j.place + '/' + j.door + '/' + j.fromMap}>
                      <button
                        type="button"
                        onClick={() => onShowMap(j.fromMap)}
                        title={`Show ${mapName(j.fromMap)}, where this door is`}
                        className="flex w-full cursor-pointer items-center gap-1.5 text-left font-ui text-xs text-dim hover:text-ink"
                      >
                        <Arrow className="h-3 w-3 shrink-0 text-accent" />
                        <span className="truncate">
                          {String(places[j.place]?.Name || j.place)} · {j.label} → {mapName(j.toMap)} ({to?.name ?? 'no layer'})
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
      <div className="flex items-center gap-2 border-t border-line/40 p-2">
        <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => newWorldLayer(world, layers)} title="Make a world layer">
          World layer
        </Button>
      </div>
    </div>
  )
}
