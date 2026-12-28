import { useMemo, useState, type ReactNode } from 'react'
import { ArrowLeftRight, Compass, Crosshair, DoorOpen, Globe, Layers, Settings, X } from 'lucide-react'
import type { ComponentDef } from '@shared/game/core'
import { PassagePiece, type PassageMode } from '@shared/game/components/world/Passage'
import type { HeldMap } from '@shared/mapLayers'
import { changeMapSpace, changeSpaceLayers, mapLayerHolding, mapSpaces } from '@shared/mapLayers/completeMap'
import { objectCenter, type Flags, type MapData, type ObjectLayerData, type WorldMapUse } from '@shared/maps'
import type { Point } from '@shared/shapes'
import { readPlaceStage } from '@shared/stageSet'
import type { WorldEntity } from '@shared/world'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { assetUrl, useAsset } from '../../store/data'
import { FlagSelect } from '../game/FlagSelect'
import { Button, InlineEdit, Popover, ScrubNumber, Segmented } from '../ui'
import { PlaceStageSummaryCard } from '../worlds/PlaceStageSummaryCard'
import { PlaceVisualPick } from '../worlds/PlaceVisualPick'
import { openPlaceStageSlate } from '../worlds/usePlaceStage'
import { WorldMapPick, WorldMapThumb } from '../worlds/WorldMapPick'
import { WorldVisualPick } from '../worlds/WorldVisualPick'
import { MapLayerThumb } from './MapLayerSwitcher'
import { MapThumb } from './MapSurfaces'
import { useMapIn, useWorldMapOutlines } from './useMap'

export interface PassageEditorProps {
  object: ObjectLayerData
  /** Current map data (present in Map Studio & World Studio; omitted in Map Object Studio). */
  map?: MapData | null
  /** Live chunked HeldMap for `map`. */
  held?: HeldMap | null
  /** Optional World Studio context. */
  world?: string
  uses?: WorldMapUse[]
  places?: Record<string, Record<string, unknown>>
  flags?: Flags
  /** Launches live on-canvas destination picking right on the studio's full-bleed viewport. */
  onStartCanvasPick?: () => void
  /** 1-click creates a new World Place bound to this object. */
  onMakePlace?: () => void
  /** Optional PlaceDoors slot tucked inside the advanced Doors popover when bound to a World Place. */
  placeDoors?: ReactNode
  /** When bound to a World Place in World Studio, summary of that Place's binding & doors. */
  boundPlace?: { key: string; name: string; doorCount: number; firstMapId?: string; firstLayerId?: string; onOpenMap?: () => void }
  onChange: (next: ObjectLayerData) => void
}

const EMPTY_USES: WorldMapUse[] = []
const EMPTY_PLACES: Record<string, Record<string, unknown>> = {}

/**
 * Clones `source` onto `targetLayerId` at `arrival`, pre-wired with a `world.passage` leading straight back to `sourceLayerId`.
 */
export function withReturnPassageObject(
  map: MapData,
  source: ObjectLayerData,
  targetLayerId: string,
  arrival: Point,
  sourceLayerId: string
): MapData {
  const sourceCenter = objectCenter(source, map.layers)
  const sourceName = mapSpaces(map).find((s) => s.id === sourceLayerId)?.name ?? 'Previous Floor'
  const w = source.size.w * source.scale
  const h = source.size.h * source.scale
  const otherComps = (source.comps ?? []).filter((c) => c.type !== PassagePiece.type)
  const clone: ObjectLayerData = {
    ...source,
    id: crypto.randomUUID(),
    offset: { x: Math.round(arrival.x - w / 2), y: Math.round(arrival.y - h / 2) },
    comps: [
      ...otherComps,
      {
        type: PassagePiece.type,
        mode: 'layer',
        layer: sourceLayerId,
        arrivalX: Math.round(sourceCenter.x),
        arrivalY: Math.round(sourceCenter.y),
        label: `Go to ${sourceName}`
      }
    ]
  }
  return changeMapSpace(map, targetLayerId, (s) => changeSpaceLayers(s, (list) => [...list, clone]))
}

/**
 * Slim floating top banner shown over the real full-bleed studio canvas while picking a destination arrival spot.
 * Shared by World Studio (`WorldMapView`) and Map Studio (`MapScreen`).
 */
export function PassagePickBar({
  sourceName,
  targetLabel,
  twoWay,
  canTwoWay,
  onToggleTwoWay,
  onUseSpawn,
  onCancel
}: {
  sourceName: string
  targetLabel: string
  twoWay: boolean
  canTwoWay: boolean
  onToggleTwoWay: (next: boolean) => void
  onUseSpawn?: () => void
  onCancel: () => void
}) {
  return (
    <div
      data-slate-avoid="top"
      className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 border border-accent bg-bg/95 px-3 py-1.5 font-ui text-[12px] shadow-panel"
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="shrink-0 bg-accent px-1.5 py-0.5 font-label text-[9.5px] font-bold caps-8 text-bg">
          Picking Arrival
        </span>
        <span className="truncate text-ink">
          Switch floor{onUseSpawn ? ' or map' : ''} below, then click open ground for <strong className="text-accent">{sourceName}</strong>
          {targetLabel ? <span className="text-dim"> · {targetLabel}</span> : null}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {canTwoWay && (
          <button
            type="button"
            aria-pressed={twoWay}
            onClick={() => onToggleTwoWay(!twoWay)}
            className={cn(
              'inline-flex h-6 cursor-pointer items-center gap-1 border px-2 font-label text-[10px] font-bold caps-5 transition-colors',
              twoWay ? 'border-accent bg-accent/15 text-accent' : 'border-line/60 tone-well-60 text-dim hover:border-accent'
            )}
            title="Automatically drop a matching return object on the target floor linking back here"
          >
            <ArrowLeftRight className="h-3 w-3" /> 2-Way
          </button>
        )}
        {onUseSpawn && (
          <Button size="sm" variant="secondary" onClick={onUseSpawn}>
            Use Map Spawn
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

function StageBackdropThumb({ image }: { image?: string }) {
  const isDirect = Boolean(image && (image.startsWith('data:') || image.startsWith('http') || image.includes('/')))
  const asset = useAsset(isDirect ? '' : image ?? '')
  const src = isDirect ? image : asset ? assetUrl(asset) : ''
  if (!src) {
    return (
      <span className="flex h-full w-full items-center justify-center bg-bg text-accent">
        <Compass className="h-4 w-4" />
      </span>
    )
  }
  return <img src={src} alt="" className="h-full w-full object-cover" draggable={false} />
}

function WorldFirstMapThumb({ worldId }: { worldId: string }) {
  const atlas = useWorldMapOutlines(worldId || null)
  const first = atlas?.outlines[0]
  if (!first) {
    return (
      <span className="flex h-full w-full items-center justify-center bg-bg text-accent">
        <Globe className="h-4 w-4" />
      </span>
    )
  }
  return <WorldMapThumb world={worldId} outline={first} />
}

/**
 * Compact V3 Destination Card (~42px unlinked / ~72px linked) shared by World Studio, Map Studio & Map Object Studio.
 * Uses live on-canvas picking for Map / Floor destinations and anchored Popovers for Visual Scene, World, and rare options.
 */
export function PassageEditor({
  object,
  map = null,
  held = null,
  world = '',
  uses = EMPTY_USES,
  places = EMPTY_PLACES,
  onStartCanvasPick,
  onMakePlace,
  placeDoors,
  boundPlace,
  onChange
}: PassageEditorProps) {
  const comps = object.comps ?? []
  const existing = comps.find((c) => c.type === PassagePiece.type)
  const mode: PassageMode | null = existing ? (String(existing.mode ?? 'layer') as PassageMode) : null

  const label = String(existing?.label ?? '')
  const targetMapId = String(existing?.map ?? '')
  const targetLayerId = String(existing?.layer ?? '')
  const arrivalX = typeof existing?.arrivalX === 'number' ? existing.arrivalX : -1
  const arrivalY = typeof existing?.arrivalY === 'number' ? existing.arrivalY : -1
  const targetPlaceKey = String(existing?.place ?? '')
  const targetWorldId = String(existing?.world ?? '')
  const ask = existing?.ask === true
  const seconds = typeof existing?.seconds === 'number' ? existing.seconds : 0
  const requiredFlag = String(existing?.requiredFlag ?? '')
  const lockedMessage = String(existing?.lockedMessage ?? 'The way ahead is sealed.')

  const [showDoorsPopover, setShowDoorsPopover] = useState(false)
  const atlas = useWorldMapOutlines(world || null)
  const worldsList = useLive(() => (mode === 'world' ? engine('worlds.list') : Promise.resolve([])), 'worlds.changed', [mode]) ?? []
  const resolvedMap = useMapIn(mode === 'world' ? targetWorldId || null : world || null, targetMapId)

  const currentLayerId = map ? (mapLayerHolding(map.layers, object.id)?.id ?? mapSpaces(map)[0]?.id ?? '') : ''

  const patchPassage = (patch: Record<string, unknown>) => {
    const nextDef: ComponentDef = existing
      ? { ...existing, ...patch }
      : { type: PassagePiece.type, mode: 'layer', ...patch }
    const nextComps = existing
      ? comps.map((c) => (c === existing ? nextDef : c))
      : [...comps, nextDef]
    onChange({ ...object, comps: nextComps })
  }

  const clearPassage = () => {
    onChange({ ...object, comps: comps.filter((c) => c.type !== PassagePiece.type) })
  }

  // Compute compact summary for the 72px linked card
  const summary = useMemo(() => {
    if (mode === 'layer' && map) {
      const sp = mapSpaces(map).find((s) => s.id === targetLayerId) ?? mapSpaces(map)[0]
      return {
        badge: 'Floor',
        title: sp?.name ?? 'Layer',
        sub: arrivalX >= 0 && arrivalY >= 0 ? `Spot (${arrivalX}, ${arrivalY})` : 'Layer center',
        hasPin: arrivalX >= 0 && arrivalY >= 0,
        thumb: sp ? <MapLayerThumb held={held} space={sp} size={56} /> : <Layers className="h-4 w-4 text-accent" />
      }
    }
    if (mode === 'map') {
      const outline = atlas?.outlines.find((o) => o.use.map === targetMapId)
      const mapName = outline?.use.instance.name ?? resolvedMap?.name ?? (targetMapId || 'Pick a map')
      const sp = outline?.use.instance ? mapSpaces(outline.use.instance).find((s) => s.id === targetLayerId) : undefined
      return {
        badge: 'Map',
        title: sp ? `${mapName} · ${sp.name}` : mapName,
        sub: targetPlaceKey
          ? `Place: ${String(places[targetPlaceKey]?.Name || targetPlaceKey)}`
          : arrivalX >= 0 && arrivalY >= 0
            ? `Spot (${arrivalX}, ${arrivalY})`
            : 'Map spawn',
        hasPin: arrivalX >= 0 && arrivalY >= 0,
        thumb: outline && world ? <WorldMapThumb world={world} outline={outline} /> : targetMapId ? <MapThumb id={targetMapId} /> : <DoorOpen className="h-4 w-4 text-accent" />
      }
    }
    if (mode === 'scene') {
      const rec = places[targetPlaceKey]
      const stage = rec ? readPlaceStage(rec as WorldEntity) : null
      return {
        badge: 'Scene',
        title: String(rec?.Name || targetPlaceKey || 'Pick a scene'),
        sub: stage?.backdrop ? 'Illustrated Stage · Dialogue · Chat' : 'Visual Scene (no backdrop yet)',
        hasPin: false,
        thumb: <StageBackdropThumb image={stage?.backdrop} />
      }
    }
    if (mode === 'world') {
      const wName = worldsList.find((w) => w.id === targetWorldId)?.name ?? (targetWorldId || 'Pick a world')
      return {
        badge: 'World',
        title: wName,
        sub: resolvedMap ? `Arrives on ${resolvedMap.name}` : 'World starting map',
        hasPin: false,
        thumb: <WorldFirstMapThumb worldId={targetWorldId} />
      }
    }
    // Bound World Place with no explicit PassagePiece override
    if (boundPlace) {
      const rec = places[boundPlace.key]
      const stage = rec ? readPlaceStage(rec as WorldEntity) : null
      const doorOutline = boundPlace.firstMapId ? atlas?.outlines.find((o) => o.use.map === boundPlace.firstMapId) : undefined
      if (boundPlace.doorCount > 0) {
        return {
          badge: `Interior (${boundPlace.doorCount})`,
          title: doorOutline?.use.instance.name ?? boundPlace.name,
          sub: 'Place Door · Zoom-in interior preview',
          hasPin: true,
          thumb: doorOutline && world ? <WorldMapThumb world={world} outline={doorOutline} /> : <DoorOpen className="h-4 w-4 text-accent" />
        }
      }
      return {
        badge: 'Visual Scene',
        title: boundPlace.name,
        sub: stage?.backdrop ? 'Place Stage · Dialogue · Chat' : 'Opens Place Visual Scene',
        hasPin: false,
        thumb: <StageBackdropThumb image={stage?.backdrop} />
      }
    }
    return null
  }, [mode, map, held, targetLayerId, targetMapId, targetPlaceKey, targetWorldId, arrivalX, arrivalY, atlas, resolvedMap, places, world, worldsList, boundPlace])

  const metaBits = [
    summary?.sub,
    seconds > 0 ? `${Math.round(seconds / 60)}m` : null,
    requiredFlag ? `Locked (${requiredFlag})` : null,
    ask ? 'Ask' : null
  ].filter(Boolean)

  // Popover: Visual Scene picker
  const scenePopover = (trigger: ReactNode) => (
    <Popover title="Pick Visual Scene" trigger={trigger}>
      {(close) => (
        <div className="flex w-72 max-w-full flex-col gap-2 p-2.5">
          <PlaceVisualPick
            places={places}
            uses={uses}
            value={targetPlaceKey}
            onCreateNew={
              onMakePlace
                ? () => {
                    close()
                    onMakePlace()
                  }
                : undefined
            }
            createLabel="New Place Scene"
            onChange={(pk) => {
              patchPassage({
                mode: 'scene',
                place: pk,
                map: '',
                layer: '',
                world: '',
                arrivalX: -1,
                arrivalY: -1,
                ...(label ? {} : { label: `Enter ${String(places[pk]?.Name || pk)}` })
              })
              close()
            }}
          />
          {targetPlaceKey && places[targetPlaceKey] && (
            <PlaceStageSummaryCard
              worldId={world}
              placeKey={targetPlaceKey}
              placeName={String(places[targetPlaceKey]?.Name || targetPlaceKey)}
            />
          )}
        </div>
      )}
    </Popover>
  )

  // Popover: Another World picker
  const worldPopover = (trigger: ReactNode) => (
    <Popover title="Pick Destination World" trigger={trigger}>
      {(close) => (
        <div className="flex w-72 max-w-full flex-col gap-2.5 p-2.5">
          <WorldVisualPick
            value={targetWorldId}
            excludeWorldId={world || undefined}
            onChange={(w) => patchPassage({ mode: 'world', world: w, map: '', layer: '', place: '', arrivalX: -1, arrivalY: -1 })}
          />
          {targetWorldId && (
            <div className="flex flex-col gap-1">
              <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Arrival Map (Optional)</span>
              <WorldMapPick
                world={targetWorldId}
                value={targetMapId}
                placeholder="World’s starting map…"
                onChange={(m) => {
                  patchPassage({ mode: 'world', world: targetWorldId, map: m })
                  close()
                }}
              />
            </div>
          )}
        </div>
      )}
    </Popover>
  )

  // Fallback Map picker popover (only when no live canvas is available, e.g. Map Object Studio)
  const mapFallbackPopover = (trigger: ReactNode) => (
    <Popover title="Pick Destination Map" trigger={trigger}>
      {(close) => (
        <div className="flex w-72 max-w-full flex-col gap-2 p-2.5">
          <WorldMapPick
            world={world || undefined}
            value={targetMapId}
            placeholder="Choose map…"
            onChange={(m) => {
              patchPassage({ mode: 'map', map: m, layer: '', place: '', world: '', arrivalX: -1, arrivalY: -1 })
              close()
            }}
          />
        </div>
      )}
    </Popover>
  )

  // UNLINKED: ONE 42px horizontal quick bar (ZERO vertical wall!)
  if (!summary) {
    return (
      <div className="flex flex-col gap-1.5 font-ui text-[12px]">
        <div className={cn('grid gap-1', world ? 'grid-cols-3' : 'grid-cols-2')}>
          {onStartCanvasPick ? (
            <button
              type="button"
              onClick={onStartCanvasPick}
              title="Switch to any floor or map on the canvas and click where the party arrives"
              className="flex h-8 cursor-pointer items-center justify-center gap-1.5 border border-accent/70 bg-accent/12 px-2 font-label text-[10px] font-bold caps-5 text-accent transition-colors hover:border-accent hover:bg-accent/20"
            >
              <Crosshair className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Map / Floor</span>
            </button>
          ) : (
            mapFallbackPopover(
              <button
                type="button"
                className="flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 border border-accent/70 bg-accent/12 px-2 font-label text-[10px] font-bold caps-5 text-accent transition-colors hover:border-accent"
              >
                <DoorOpen className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Map</span>
              </button>
            )
          )}
          {world &&
            scenePopover(
              <button
                type="button"
                title="Open a Place’s Illustrated Visual Scene"
                className="flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 border border-line/55 tone-well-70 px-2 font-label text-[10px] font-bold caps-5 text-ink transition-colors hover:border-accent"
              >
                <Compass className="h-3.5 w-3.5 shrink-0 text-dim" />
                <span className="truncate">Scene</span>
              </button>
            )}
          {worldPopover(
            <button
              type="button"
              title="Portal to another Seven World"
              className="flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 border border-line/55 tone-well-70 px-2 font-label text-[10px] font-bold caps-5 text-ink transition-colors hover:border-accent"
            >
              <Globe className="h-3.5 w-3.5 shrink-0 text-dim" />
              <span className="truncate">World</span>
            </button>
          )}
        </div>
      </div>
    )
  }

  // LINKED: ONE ~72px compact visual card + anchored popovers!
  return (
    <div className="flex flex-col gap-1.5 font-ui text-[12px]">
      {/* Compact 1-line quick-switch strip */}
      <div className="flex items-center justify-between gap-1">
        <span className="font-label text-[9.5px] font-bold caps-8 text-dim">
          {mode ? 'Passage' : 'Place Entry'}
        </span>
        <div className="flex items-center gap-1">
          {onStartCanvasPick && (
            <button
              type="button"
              onClick={onStartCanvasPick}
              title="Pick a map or floor arrival spot directly on the canvas"
              className="inline-flex h-5 cursor-pointer items-center gap-1 border border-line/55 tone-well-60 px-1.5 font-label text-[9px] font-bold caps-5 text-ink transition-colors hover:border-accent hover:text-accent"
            >
              <Crosshair className="h-2.5 w-2.5 text-accent" /> Re-pick
            </button>
          )}
          {world &&
            scenePopover(
              <button
                type="button"
                title="Switch to a Visual Scene"
                className="inline-flex h-5 cursor-pointer items-center border border-line/55 tone-well-60 px-1.5 text-dim transition-colors hover:border-accent hover:text-accent"
              >
                <Compass className="h-3 w-3" />
              </button>
            )}
          {worldPopover(
            <button
              type="button"
              title="Switch to Another World"
              className="inline-flex h-5 cursor-pointer items-center border border-line/55 tone-well-60 px-1.5 text-dim transition-colors hover:border-accent hover:text-accent"
            >
              <Globe className="h-3 w-3" />
            </button>
          )}
          {placeDoors && (
            <button
              type="button"
              onClick={() => setShowDoorsPopover((v) => !v)}
              title="Manage Place Doors, zoom-in interiors & entrance collision"
              className={cn(
                'inline-flex h-5 cursor-pointer items-center gap-1 border px-1.5 font-label text-[9px] font-bold caps-5 transition-colors',
                showDoorsPopover
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/55 tone-well-60 text-dim hover:border-accent hover:text-accent'
              )}
            >
              <DoorOpen className="h-2.5 w-2.5" /> Doors
            </button>
          )}
        </div>
      </div>

      {/* THE ONE ~72px VISUAL DESTINATION CARD */}
      <div className="flex items-stretch overflow-hidden border border-line/60 tone-well-60">
        <div
          onClick={
            boundPlace && !mode && boundPlace.doorCount === 0 && world
              ? () => openPlaceStageSlate(world, boundPlace.key, boundPlace.name, { preview: true })
              : onStartCanvasPick
          }
          title={boundPlace && !mode && boundPlace.doorCount === 0 ? 'Open Visual Stage Editor' : 'Click to re-pick arrival on map'}
          className="relative flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden border-r border-line/50 bg-bg"
        >
          {summary.thumb}
          {summary.hasPin && (
            <span className="pointer-events-none absolute right-1 top-1 h-2.5 w-2.5 rounded-full border border-ink bg-accent" />
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-2 py-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 border border-accent/50 bg-accent/10 px-1 py-0.2 font-label text-[8.5px] font-bold caps-5 text-accent">
              {summary.badge}
            </span>
            <span className="truncate font-semibold text-ink">{summary.title}</span>
          </div>
          <span className="truncate text-[10.5px] text-dim">{metaBits.join(' · ')}</span>
          {boundPlace?.onOpenMap && boundPlace.doorCount > 0 && !mode && (
            <button
              type="button"
              onClick={boundPlace.onOpenMap}
              className="mt-0.5 self-start font-label text-[9.5px] font-bold caps-5 text-accent hover:underline cursor-pointer"
            >
              Open interior map →
            </button>
          )}
        </div>

        {/* Right Icon Rail: Options Popover + Clear */}
        <div className="flex shrink-0 flex-col border-l border-line/50">
          {mode ? (
            <>
              <Popover
                title="Passage Options"
                trigger={
                  <button
                    type="button"
                    title="Label, travel time, lock flag & confirmation"
                    className="flex flex-1 cursor-pointer items-center justify-center px-2 text-dim transition-colors hover:bg-bg/40 hover:text-accent"
                  >
                    <Settings className="h-3.5 w-3.5" />
                  </button>
                }
              >
                {() => (
                  <div className="flex w-72 max-w-full flex-col gap-2.5 p-2.5 font-ui text-[12px]">
                    <div className="flex flex-col gap-1">
                      <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Action Label</span>
                      <InlineEdit
                        value={label}
                        placeholder={mode === 'layer' ? 'Go to floor…' : 'Enter…'}
                        onSave={(nextLabel) => patchPassage({ label: nextLabel })}
                        className="border border-line/55 tone-well-70 px-2 py-1 text-[11.5px] text-ink"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <Segmented
                        value={ask ? 'ask' : 'direct'}
                        options={[
                          { value: 'direct', label: 'Direct' },
                          { value: 'ask', label: 'Ask' }
                        ]}
                        onChange={(v) => patchPassage({ ask: v === 'ask' })}
                      />
                      <ScrubNumber
                        label="Min"
                        value={Math.round(seconds / 60)}
                        min={0}
                        max={1440}
                        step={1}
                        onChange={(mins) => patchPassage({ seconds: Math.max(0, Math.round(mins)) * 60 })}
                      />
                    </div>
                    {mode === 'map' && arrivalX >= 0 && arrivalY >= 0 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => patchPassage({ arrivalX: -1, arrivalY: -1 })}
                        className="self-start"
                      >
                        Reset to Map Spawn
                      </Button>
                    )}
                    {mode === 'layer' && map && targetLayerId !== currentLayerId && arrivalX >= 0 && arrivalY >= 0 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => patchPassage({ arrivalX: -1, arrivalY: -1 })}
                        className="self-start"
                      >
                        Reset to Layer Center
                      </Button>
                    )}
                    {world && (
                      <div className="flex flex-col gap-1.5">
                        <FlagSelect
                          world={world}
                          value={requiredFlag}
                          placeholder="Always open (no lock flag)"
                          onChange={(flag) => patchPassage({ requiredFlag: flag ?? '' })}
                        />
                        {requiredFlag && (
                          <InlineEdit
                            value={lockedMessage}
                            placeholder="Locked message…"
                            onSave={(msg) => patchPassage({ lockedMessage: msg })}
                            className="border border-line/55 tone-well-70 px-2 py-1 text-[11px] text-dim"
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </Popover>
              <button
                type="button"
                onClick={clearPassage}
                title="Disconnect passage"
                className="flex flex-1 cursor-pointer items-center justify-center border-t border-line/50 px-2 text-dim transition-colors hover:bg-bg/40 hover:text-alert"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            world &&
            boundPlace && (
              <button
                type="button"
                onClick={() => openPlaceStageSlate(world, boundPlace.key, boundPlace.name, { preview: true })}
                title="Edit Visual Stage"
                className="flex flex-1 cursor-pointer items-center justify-center px-2 text-dim transition-colors hover:bg-bg/40 hover:text-accent"
              >
                <Layers className="h-3.5 w-3.5" />
              </button>
            )
          )}
        </div>
      </div>

      {/* Expandable Place Doors editor ONLY when user clicks "Doors" */}
      {showDoorsPopover && placeDoors && (
        <div className="border border-line/55 tone-panel-85 p-2">
          {placeDoors}
        </div>
      )}
    </div>
  )
}
