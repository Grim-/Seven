import { useMemo, useState, type ReactNode } from 'react'
import {
  Compass,
  Eye,
  Flag,
  Grid,
  Layers,
  Layers3,
  X
} from 'lucide-react'
import { showName } from '@shared/ids'
import type { CreatureDisposition } from '@shared/maps'
import type { WorldNpc } from '@shared/worldNpcs'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import {
  CanvasLayerList,
  StudioSlateButtonRow,
  StudioToolRail,
  useCanvasEditor,
  type ToolProps
} from '../canvasEditor'
import type { AtlasToolContext } from './tools/AtlasTool'
import { StudioMapReadout } from './studio/StudioMapReadout'
import { studioMapButtons } from './studio/studioMapButtons'
import type { AnyStudioMap } from './studio/useStudioMap'
import type { AnyMapTool as AnyAtlasTool } from './tools/MapTool'
import { useCompendiumList } from '../dnd/useCompendiumList'
import { FactionSelect } from '../factions/FactionSelect'
import { SheetPortrait } from '../data/SheetPortrait'
import { Button, CollapsibleSearch, CountStepper, Popover, Segmented } from '../ui'

/** The atlas's tools as its tool bar needs them (from `useCanvasToolController`). */
export interface AtlasToolRail {
  tools: readonly AnyAtlasTool[]
  activeTool: AnyAtlasTool | null
  propsOf(tool: AnyAtlasTool): ToolProps<AtlasToolContext, any>
  selectTool(id: string): void
  /** Picks a tool, or leaves it when it is the active one. */
  toggleTool(id: string): void
  disarm(): void
}

export interface StampBrush {
  source: 'world-npc' | 'bestiary'
  id: string
  name: string
  /** Their portrait, for the stamp on the pointer. */
  image?: string | null
  count: number
  faction: string | null
  disposition: CreatureDisposition
}

export const DISPOSITION_OPTS: { value: CreatureDisposition; label: string }[] = [
  { value: 'neutral', label: 'Neutral' },
  { value: 'friendly', label: 'Friendly' },
  { value: 'hostile', label: 'Hostile' }
]


/**
 * Compact, auto-search-focused Stamp picker used both in the docked top toolbar popover
 * and directly inside the expanding right-click context menu.
 */
export function StampPickerPanel({
  worldId,
  value,
  onPick,
  actionHint
}: {
  worldId: string
  value: StampBrush | null
  onPick: (brush: StampBrush) => void
  actionHint?: string
}) {
  const [stampTab, setStampTab] = useState<'archetypes' | 'bestiary'>('archetypes')
  const [query, setQuery] = useState('')
  const [count, setCount] = useState(value?.count ?? 1)
  const [faction, setFaction] = useState<string | null>(value?.faction ?? null)
  const [disposition, setDisposition] = useState<CreatureDisposition>(value?.disposition ?? 'neutral')

  const templateNpcs: WorldNpc[] =
    useLive(() => engine('npcs.list', { world: worldId, layer: 'template' }), 'npcs.changed', [worldId]) ?? []
  const { refs: monsters } = useCompendiumList('monster')

  const shownNpcs = useMemo(() => {
    const q = query.trim().toLowerCase()
    const sorted = [...templateNpcs].sort(
      (a, b) => Number(Boolean(b.archetype)) - Number(Boolean(a.archetype)) || a.title.localeCompare(b.title)
    )
    return q ? sorted.filter((n) => n.title.toLowerCase().includes(q) || n.id.toLowerCase().includes(q)) : sorted
  }, [templateNpcs, query])

  const shownMonsters = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = q
      ? monsters.filter((m) =>
          [m.name, String(m.facts?.type ?? ''), String(m.facts?.cr ?? '')].some((v) => v.toLowerCase().includes(q))
        )
      : monsters
    return filtered.slice(0, 40)
  }, [monsters, query])

  return (
    <div className="flex w-80 flex-col font-ui select-none">
      <div className="flex items-center justify-between gap-2 border-b border-line/40 p-2.5">
        <Segmented
          value={stampTab}
          onChange={setStampTab}
          options={[
            { value: 'archetypes', label: `NPCs (${templateNpcs.length})` },
            { value: 'bestiary', label: `Bestiary (${monsters.length})` }
          ]}
        />
        <CollapsibleSearch
          value={query}
          onChange={setQuery}
          placeholder={stampTab === 'archetypes' ? 'Filter NPCs…' : 'Filter creatures…'}
          autoFocus
        />
      </div>

      <div className="max-h-56 min-h-24 overflow-y-auto divide-y divide-line/20">
        {stampTab === 'archetypes' ? (
          shownNpcs.length ? (
            shownNpcs.map((npc) => {
              const picked = value?.source === 'world-npc' && value.id === npc.id
              return (
                <button
                  key={npc.id}
                  type="button"
                  onClick={() =>
                    onPick({
                      source: 'world-npc',
                      id: npc.id,
                      name: showName(npc.title),
                      image: npc.image,
                      count,
                      faction: npc.faction ?? faction,
                      disposition: npc.disposition ?? disposition
                    })
                  }
                  className={cn(
                    'flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors cursor-pointer',
                    picked ? 'bg-accent/15 text-ink' : 'text-dim hover:tone-card-40 hover:text-ink'
                  )}
                >
                  <SheetPortrait image={npc.image} className="h-7 w-7 shrink-0 border border-line/50" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-semibold text-ink">{showName(npc.title)}</div>
                    <div className="truncate text-[10px] text-faint">
                      {npc.archetype ? 'Archetype' : 'World NPC'}
                    </div>
                  </div>
                </button>
              )
            })
          ) : (
            <div className="p-3 text-[11px] text-faint">No matching World NPCs or Archetypes.</div>
          )
        ) : shownMonsters.length ? (
          shownMonsters.map((m) => {
            const picked = value?.source === 'bestiary' && value.id === m.id
            return (
              <button
                key={m.id}
                type="button"
                onClick={() =>
                  onPick({
                    source: 'bestiary',
                    id: m.id,
                    name: m.name,
                    count,
                    faction,
                    disposition: 'hostile'
                  })
                }
                className={cn(
                  'flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors cursor-pointer',
                  picked ? 'bg-accent/15 text-ink' : 'text-dim hover:tone-card-40 hover:text-ink'
                )}
              >
                <span className="truncate text-[12px] font-semibold text-ink">{m.name}</span>
                {m.facts?.cr !== undefined && (
                  <span className="shrink-0 font-data text-[10px] text-dim">CR {String(m.facts.cr)}</span>
                )}
              </button>
            )
          })
        ) : (
          <div className="p-3 text-[11px] text-faint">No bestiary match.</div>
        )}
      </div>

      <div className="flex flex-col gap-2.5 border-t border-line/40 tone-well-40 p-3">
        <div className="flex items-center justify-between gap-3">
          <span className="font-label text-[10px] font-bold caps-8 text-dim">Count</span>
          <CountStepper value={count} min={1} max={12} small onChange={setCount} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="font-label text-[10px] font-bold caps-8 text-dim">Posture</span>
          <Segmented value={disposition} onChange={setDisposition} options={DISPOSITION_OPTS} />
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-label text-[10px] font-bold caps-8 text-dim">Faction</span>
          <FactionSelect worldId={worldId} value={faction} onChange={setFaction} />
        </div>
        {actionHint && <div className="pt-0.5 text-[10.5px] text-dim">{actionHint}</div>}
      </div>
    </div>
  )
}

export interface AtlasTopToolbarProps {
  /** The map as every studio works on it: undo and redo, zoom, size, and the buttons all map studios have. */
  studio: AnyStudioMap
  /** What the map's work and saving are doing. */
  saving?: ReactNode
  regionCount?: number
  placeCount?: number
  backToPlace?: { label: string; mapName: string; onBack: () => void } | null
  outlinerOpen: boolean
  onToggleOutliner: () => void
  catalogOpen?: boolean
  onToggleCatalog?: () => void
  tools: AtlasToolRail
  linkingSourceLabel?: string | null
  onCancelLink?: () => void
  showVoronoi: boolean
  onToggleVoronoi: () => void
  onEditTerritory?: () => void
  onOpenGating: () => void
  relevantFlags: string[]
  flags: Record<string, unknown>
  onToggleFlag: (flagKey: string) => void
  pendingCreateLabel?: string | null
  onCancelPendingCreate?: () => void
}

/**
 * Single clean floating top toolbar matching MapScreen's Director Slate Pattern
 * over a 100% full-bleed World Atlas canvas.
 */
export function AtlasTopToolbar({
  studio,
  saving,
  regionCount = 0,
  placeCount = 0,
  backToPlace,
  outlinerOpen,
  onToggleOutliner,
  catalogOpen = false,
  onToggleCatalog,
  tools,
  linkingSourceLabel,
  onCancelLink,
  showVoronoi,
  onToggleVoronoi,
  onEditTerritory,
  onOpenGating,
  relevantFlags,
  flags,
  onToggleFlag,
  pendingCreateLabel,
  onCancelPendingCreate
}: AtlasTopToolbarProps) {
  const canvasLayers = useCanvasEditor((s) => s.layers)
  const activeTool = tools.activeTool

  const hiddenOrLockedCount = useMemo(
    () => canvasLayers.filter((l) => !l.visible || l.locked).length,
    [canvasLayers]
  )

  /** While linking, the tool that links things shows as the active one. */
  const shownActiveId = (linkingSourceLabel ? tools.tools.find((t) => t.linksThings)?.id : undefined) ?? activeTool?.id ?? null
  const statusOf = (tool: AnyAtlasTool) =>
    linkingSourceLabel && tool.linksThings ? `Link from ${linkingSourceLabel} → click destination prop or trigger` : tool.status(tools.propsOf(tool))
  const pendingCreate = pendingCreateLabel ? { text: `Click map to place ${pendingCreateLabel}`, onDone: onCancelPendingCreate } : null

  const activeFlagCount = relevantFlags.filter((k) => Boolean(flags[k])).length

  return (
    <>
      {/* Single Clean Top Floating Toolbar (Visual Novel Director Slate Pattern — 100% Full-Bleed Canvas) */}
      <div
        data-slate-avoid="top"
        className="pointer-events-none absolute inset-x-3 top-2.5 z-30 flex flex-wrap items-center justify-between gap-2 font-ui select-none"
      >
        {/* Left: Back (when inside a sub-map) + Zoom & Atlas Telemetry */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          {backToPlace && (
            <button
              type="button"
              onClick={backToPlace.onBack}
              className="inline-flex h-7 items-center gap-1.5 border border-line/60 tone-panel-90 px-2.5 text-[10.5px] font-semibold text-ink shadow-panel hover:border-accent cursor-pointer"
            >
              <span>← {backToPlace.label}</span>
              <span className="text-faint">·</span>
              <span className="text-dim">{backToPlace.mapName}</span>
            </button>
          )}
          <StudioMapReadout studio={studio}>
            {(regionCount > 0 || placeCount > 0) && (
              <>
                <span className="text-line/70">·</span>
                <span className="text-ok">{regionCount}R</span>
                <span className="text-tint-cyan">{placeCount}P</span>
              </>
            )}
          </StudioMapReadout>
          {saving}
        </div>

        {/* Center: the tools both studios share and World Studio's own, from the shared tool bar */}
          <StudioToolRail
            className="pointer-events-auto"
            tools={tools.tools}
            activeToolId={shownActiveId}
            onSelectTool={(t) => {
              if (linkingSourceLabel && t.linksThings) onCancelLink?.()
              tools.toggleTool(t.id)
            }}
            noticeOf={(t) => t.notice(tools.propsOf(t))}
            fixOf={(t) => t.fix(tools.propsOf(t))}
            flyoutOf={(t, close) => t.options(tools.propsOf(t), close)}
            statusOf={statusOf}
          />


        {/* Right: Focused Slate & View Triggers (shared StudioSlateButtonRow) */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1">
          <StudioSlateButtonRow
            items={[
              ...studioMapButtons(studio),
              {
                id: 'outliner',
                label: 'Outliner',
                icon: <Layers3 />,
                title: outlinerOpen ? 'Hide Atlas Outliner Slate' : 'Show Atlas Outliner Slate',
                active: outlinerOpen,
                group: 'spatial',
                onClick: onToggleOutliner
              },
              ...(onToggleCatalog
                ? [
                    {
                      id: 'catalog',
                      label: 'Catalog',
                      icon: <Grid />,
                      title: catalogOpen ? 'Hide Atlas Catalog Slate' : 'Show Atlas Catalog Slate',
                      active: catalogOpen,
                      tone: 'cyan' as const,
                      group: 'spatial',
                      onClick: onToggleCatalog
                    }
                  ]
                : []),
              ...(onEditTerritory
                ? [
                    {
                      id: 'territory',
                      label: 'Edit territory',
                      title: 'Edit selected territory (G)',
                      active: false,
                      group: 'view',
                      onClick: onEditTerritory
                    }
                  ]
                : []),
              {
                id: 'borders',
                label: 'Borders',
                icon: <Compass />,
                title: 'Toggle Land & Water Voronoi region borders',
                active: showVoronoi,
                group: 'view',
                onClick: onToggleVoronoi
              }
            ]}
          />

          <Popover
            align="end"
            side="bottom"
            className="w-64 p-0"
            title="Map overlay visibility, locks, and flag gating"
            trigger={
              <span
                className={cn(
                  'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold shadow-panel transition-colors cursor-pointer',
                  hiddenOrLockedCount > 0
                    ? 'border-warn/60 bg-warn/15 text-warn tone-panel-90'
                    : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
                )}
              >
                <Eye className="h-3 w-3" />
                <span>Layers</span>
                {hiddenOrLockedCount > 0 && (
                  <span className="font-data text-[9px]">{hiddenOrLockedCount}</span>
                )}
              </span>
            }
          >
            {(close) => (
              <div className="flex flex-col font-ui select-none">
                <div className="flex items-center justify-between border-b border-line/50 tone-well-60 px-2.5 py-1.5">
                  <span className="font-label text-[10px] font-bold caps-8 text-dim">Overlays &amp; Locks</span>
                  <span className="text-[10px] text-faint">Click eye or lock</span>
                </div>
                <div className="max-h-64 overflow-y-auto">
                  <CanvasLayerList reorderable={false} />
                </div>
                  <div className="border-t border-line/45 tone-well-50 p-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Layers />}
                      onClick={() => {
                        close()
                        onOpenGating()
                      }}
                      className="w-full justify-center"
                    >
                      Layer Flag Gating…
                    </Button>
                  </div>
              </div>
            )}
          </Popover>

          {relevantFlags.length > 0 && (
            <Popover
              align="end"
              side="bottom"
              className="w-64 p-2"
              title="Preview map visibility with world flags"
              trigger={
                <span
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold shadow-panel transition-colors cursor-pointer',
                    activeFlagCount > 0
                      ? 'border-ok/60 bg-ok/15 text-ok tone-panel-90'
                      : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
                  )}
                >
                  <Flag className="h-3 w-3" />
                  <span>Flags</span>
                  <span className="font-data text-[9px]">
                    {activeFlagCount}/{relevantFlags.length}
                  </span>
                </span>
              }
            >
              <div className="flex flex-col gap-1.5 font-ui select-none">
                <span className="font-label text-[10px] font-bold caps-8 text-dim">Preview World Flags</span>
                <div className="flex flex-wrap gap-1">
                  {relevantFlags.map((flagKey) => {
                    const active = Boolean(flags[flagKey])
                    return (
                      <button
                        key={flagKey}
                        type="button"
                        onClick={() => onToggleFlag(flagKey)}
                        className={cn(
                          'flex items-center gap-1 border px-2 py-0.5 text-[10.5px] font-semibold transition-colors cursor-pointer',
                          active
                            ? 'border-ok/50 bg-ok/12 text-ok'
                            : 'border-line/45 tone-well-40 text-dim hover:text-ink'
                        )}
                      >
                        <span>{flagKey}</span>
                        <span className="font-data text-[9.5px]">{active ? 'ON' : 'OFF'}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </Popover>
          )}
        </div>
      </div>

      {/* A place or region being created waits for a click on the map */}
      {pendingCreate && (
        <div
          data-slate-avoid="top"
          className="pointer-events-auto absolute left-1/2 top-11 z-30 flex -translate-x-1/2 flex-wrap items-center gap-2 border border-accent/45 tone-panel-95 px-2.5 py-1 text-[11px] text-accent shadow-panel font-ui select-none phone:w-max phone:max-w-[calc(100vw-1rem)]"
        >
          <span className="truncate font-semibold">{pendingCreate.text}</span>
          <span className="hidden text-[10px] text-dim sm:inline">· Right-click or Esc cancels</span>
          {pendingCreate.onDone && (
            <Button size="sm" variant="ghost" icon={<X />} onClick={pendingCreate.onDone}>
              Done
            </Button>
          )}
        </div>
      )}
    </>
  )
}
