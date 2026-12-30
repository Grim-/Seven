import { useMemo, useState, type ReactNode } from 'react'
import { Map as MapIcon } from 'lucide-react'
import { MapCells } from '@shared/game/cells/MapCells'
import { mapSpace } from '@shared/mapLayers/completeMap'
import type { HeldMap, WorldMapOutline } from '@shared/mapLayers'
import type { MapData, MapSpot, WorldMapUse } from '@shared/maps'
import { placeInsides } from '@shared/game/placeInsides'
import { EmptyState, ShellTabs, openMenu, type MenuItem } from '../../ui'
import { LoadingScreen } from '../../ui/LoadingScreen'
import { MapCanvas, type MapInsides } from '../../maps/MapCanvas'
import { MapLoadGate, MapLoadTracker, useMapLoadProgress } from '../../maps/MapLoadGate'
import { showName } from '@shared/ids'
import { MapLayerSwitcher } from '../../maps/MapLayerSwitcher'
import { useMapSpace } from '../../maps/useMapSpace'
import type { MapToken } from '../../maps/TokenLayer'
import { MapCellsDrawing } from '../../maps/cells/MapCellsDrawing'
import { useHeldMap, useHeldView, useWorldMapOutlines } from '../../maps/useMap'
import { useRegionRecords } from '../../maps/usePlaceRecords'
import { useStored } from '../../../lib/stored'
import { useKeyActions } from '../../../store/keybinds'
import { CameraButtons } from '../../space/CameraButtons'
import { MapFrame } from './MapFrame'
import { MapCamera } from './MapCamera'
import { MapOverview } from '../../maps/MapOverview'
import { cameraItems, cameraKeys, type CameraTargets, type MinimapSwitch } from './mapCameraActions'
import { MAP_KEY_STATE } from './mapKeys'
import { useWorldMapRead } from './useWorldMapRead'
import type { WorldMapSource } from './WorldMapSource'

/**
 * The world's maps as the reader knows them (`worldMap.read`): the maps they know, the regions they know on each, and
 * their own place on the map they stand on. Opens on the map last looked at, or the one they stand on. Every surface
 * shows this one screen; they differ only in the source they give it and the actions of their own they add to its menu.
 */
export function WorldMapScreen({ source, actions = [], keysOn = false }: {
  source: WorldMapSource
  actions?: MenuItem[]
  /** The map's keys work even with the pointer elsewhere (it fills the screen). */
  keysOn?: boolean
}) {
  const { world, reader } = source
  const atlas = useWorldMapOutlines(world)
  const regions = useRegionRecords(world)
  const known = useWorldMapRead(world, reader, source.save, source.placed)
  const [lastShown, setLastShown] = useStored<string | null>(`seven.play.worldMap.${world}.${reader}`, null)

  const read = known?.read ?? null
  const outlines = useMemo(() => {
    const maps = new Set(read?.maps.map((m) => m.map) ?? [])
    return (atlas?.outlines ?? []).filter((o) => maps.has(o.use.map))
  }, [atlas, read])
  const uses = useMemo(() => outlines.map((o) => o.use), [outlines])
  const self = read?.people.find((p) => p.who === reader) ?? null
  const standingOn = self?.map ?? null
  const shownId = (lastShown && uses.some((u) => u.map === lastShown) ? lastShown : null) ?? (standingOn && uses.some((u) => u.map === standingOn) ? standingOn : uses[0]?.map) ?? null
  const use = uses.find((u) => u.map === shownId) ?? null
  const held = useHeldMap(world, outlines.find((o) => o.use.map === shownId))
  /** The shown map with the cells of the chunks in view. */
  const cells = useHeldView(held)
  const owners = useMemo(() => {
    const knownRegions = new Set(read?.regions.map((r) => r.key) ?? [])
    return Object.fromEntries(Object.entries(use?.cellRegions ?? {}).filter(([, region]) => knownRegions.has(region)))
  }, [use?.cellRegions, read])
  const standing = shownId && shownId === standingOn ? (self?.spot ?? null) : null
  /** Where the people known live stand on the shown map: the reader and their party. */
  const party = useMemo(
    () => (read?.people ?? []).flatMap((p) => (p.state === 'live' && p.map === shownId && p.spot ? [p.spot] : [])),
    [read, shownId]
  )

  if (!atlas || !known) return <div role="status" className="p-4 font-ui text-xs text-dim">Unfolding the map…</div>
  if (!read) return <EmptyState title="The map won't unfold">It couldn't be read just now.</EmptyState>
  if (!use || !held || !cells) return <EmptyState title="Nothing drawn">You know none of this world's maps yet.</EmptyState>
  const separator: MenuItem = { separator: true, label: '' }
  const menu = (camera: MenuItem[]): MenuItem[] => [
    ...uses.map((u): MenuItem => ({ label: `Show ${u.instance.name}`, icon: <MapIcon />, disabled: u.map === use.map, onSelect: () => setLastShown(u.map) })),
    separator,
    ...camera,
    ...(actions.length ? [separator, ...actions] : [])
  ]
  return (
    <ShownMap
      key={use.map}
      world={world}
      reader={reader}
      use={use}
      held={held}
      cells={cells}
      outlines={outlines}
      owners={owners}
      regions={regions}
      standing={standing}
      party={party}
      me={source.me}
      keysOn={keysOn}
      onShow={setLastShown}
      menu={menu}
      top={
        uses.length > 1 && (
          <ShellTabs value={use.map} options={uses.map((u) => ({ value: u.map, label: u.instance.name }))} onChange={setLastShown} />
        )
      }
    />
  )
}

/**
 * One map of the world map: one map layer shown at a time, opening on the one the reader stands in, the switcher
 * looking at the others (each with its camera remembered).
 */
function ShownMap({ world, reader, use, held, cells, outlines, owners, regions, standing, party, me, keysOn, onShow, menu, top }: {
  world: string
  reader: string
  use: WorldMapUse
  held: HeldMap
  /** The map with the cells of the chunks in view. */
  cells: MapData
  outlines: readonly WorldMapOutline[]
  owners: Readonly<Record<string, string>>
  regions: ReturnType<typeof useRegionRecords>
  /** Where the reader stands on this map; null when elsewhere or unknown. */
  standing: MapSpot | null
  /** Where the reader and their party stand on this map. */
  party: readonly MapSpot[]
  /** The reader's own token, drawn where they stand; null when the surface has none. */
  me: MapToken | null
  keysOn: boolean
  onShow: (map: string) => void
  /** The map's right-click menu, given the camera's part of it. */
  menu: (camera: MenuItem[]) => MenuItem[]
  top: ReactNode
}) {
  const place = `play.worldMap.${world}.${reader}.${use.map}`
  const shown = useMapSpace(held.outline, place, standing)
  const spaceId = shown.space?.space ?? null
  const cellSpace = useMemo(() => (spaceId ? mapSpace(cells, spaceId) : null), [cells, spaceId])
  const here = standing?.layer === spaceId ? standing : null
  const mine = here && me ? me : null
  const hereRegion = here && cellSpace ? MapCells.of(cellSpace).dataAt(owners, mine?.at ?? here.at) : null
  const camera = useMemo(() => new MapCamera(held.outline.tile), [held.outline.tile])
  const [minimapShown, setMinimapShown] = useStored('seven.play.worldMap.minimap', true)
  const [over, setOver] = useState(false)
  const targets: CameraTargets = {
    me: here ? (mine?.at ?? here.at) : null,
    party: party.filter((s) => s.layer === spaceId).map((s) => s.at)
  }
  const minimap: MinimapSwitch = { shown: minimapShown, toggle: () => setMinimapShown(!minimapShown) }
  const items = cameraItems(camera, targets, minimap)
  useKeyActions(cameraKeys(camera, targets, minimap), over || keysOn ? [MAP_KEY_STATE] : [])
  // The maps inside places in the space shown, drawn over their entrances when zoomed in; a click shows that map.
  const insideList = useMemo(() => (shown.space ? placeInsides(use.entrances ?? {}, shown.space.layers, outlines) : []), [use, shown.space, outlines])
  const insides: MapInsides = { world, list: insideList, onEnter: (spot) => onShow(spot.inside.outline.use.map) }
  const gate = useMemo(() => new MapLoadTracker(true), [use.map, spaceId, held])
  const progress = useMapLoadProgress(gate)

  if (!shown.space || !cellSpace) return <EmptyState title="No map layer">This map has nothing to show.</EmptyState>
  return (
    <MapLoadGate.Provider value={gate}>
      <MapFrame
        top={top}
        onHover={setOver}
        bottomLeft={<MapLayerSwitcher map={held.outline} held={held} active={spaceId} onPick={shown.goTo} />}
        bottomRight={
          <>
            <CameraButtons items={items} />
            {minimapShown && <MapOverview held={held} space={shown.space} camera={camera} />}
          </>
        }
      >
        <div className="relative h-full w-full">
          <MapCanvas
            map={shown.space}
            held={held}
            place={place}
            insides={insides}
            tokens={mine ? [mine] : []}
            focus={shown.focus}
            camera={camera}
            zoomOnDoubleClick
            controls={false}
            onBlankMenu={(e) => openMenu(e, 'Map', menu(items))}
            className="h-full w-full"
            underlay={<MapCellsDrawing map={cellSpace} look="clear" owners={owners} regions={regions} selectedRegion={hereRegion} followPointer />}
          />
          {progress && !progress.settled && (
            <LoadingScreen
              title={showName(shown.space.name)}
              progress={progress.total > 0 ? progress.done / progress.total : null}
              className="absolute inset-0 z-40 tone-ground"
              steps={[
                { label: 'Map', done: true },
                { label: 'Map sections', done: progress.chunksReady },
                {
                  label: 'Terrain tiles',
                  done: progress.settled,
                  detail: progress.total > 0 ? `${progress.done} / ${progress.total}` : undefined
                }
              ]}
            />
          )}
        </div>
      </MapFrame>
    </MapLoadGate.Provider>
  )
}
