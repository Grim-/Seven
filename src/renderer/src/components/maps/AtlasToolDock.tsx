import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Box,
  Cable,
  Compass,
  Eye,
  Flag,
  Grid,
  Layers,
  Layers3,
  MapPin,
  MousePointer2,
  Skull,
  Stamp,
  UserPlus,
  X,
  Zap
} from 'lucide-react'
import { showName } from '@shared/ids'
import type { CreatureDisposition } from '@shared/maps'
import type { WorldNpc } from '@shared/worldNpcs'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { CanvasLayerList, useCanvasEditor } from '../canvasEditor'
import { useCompendiumList } from '../dnd/useCompendiumList'
import { FactionSelect } from '../factions/FactionSelect'
import { SheetPortrait } from '../data/SheetPortrait'
import { Button, CollapsibleSearch, CountStepper, FloatLayer, Popover, Segmented } from '../ui'

export type AtlasCanvasTool =
  | 'select'
  | 'region'
  | 'place'
  | 'stamp'
  | 'character'
  | 'spawner'
  | 'trigger'
  | 'prop'
  | 'link'

export interface StampBrush {
  source: 'world-npc' | 'bestiary'
  id: string
  name: string
  count: number
  faction: string | null
  disposition: CreatureDisposition
}

const DISPOSITION_OPTS: { value: CreatureDisposition; label: string }[] = [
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

interface ToolItem {
  id: AtlasCanvasTool
  label: string
  shortcut?: string
  group: 'nav' | 'zones' | 'place' | 'wire'
  icon: typeof MousePointer2
}

const ATLAS_TOOLS: readonly ToolItem[] = [
  { id: 'select', label: 'Select', shortcut: 'V', group: 'nav', icon: MousePointer2 },
  { id: 'region', label: 'Region', shortcut: 'R', group: 'zones', icon: Layers },
  { id: 'place', label: 'Place', shortcut: 'P', group: 'zones', icon: MapPin },
  { id: 'stamp', label: 'Stamp', shortcut: 'S', group: 'place', icon: Stamp },
  { id: 'character', label: 'Actor', group: 'place', icon: UserPlus },
  { id: 'spawner', label: 'Spawner', group: 'place', icon: Skull },
  { id: 'trigger', label: 'Trigger', group: 'place', icon: Zap },
  { id: 'prop', label: 'Prop', group: 'place', icon: Box },
  { id: 'link', label: 'Link', shortcut: 'L', group: 'wire', icon: Cable }
]

export interface AtlasTopToolbarProps {
  worldId: string
  isPlayerMode: boolean
  zoom: number
  gridCols: number
  gridRows: number
  regionCount?: number
  placeCount?: number
  backToPlace?: { label: string; mapName: string; onBack: () => void } | null
  outlinerOpen: boolean
  onToggleOutliner: () => void
  catalogOpen?: boolean
  onToggleCatalog?: () => void
  activeTool: AtlasCanvasTool
  onSelectTool: (tool: AtlasCanvasTool) => void
  stampBrush: StampBrush | null
  onStampBrushChange: (brush: StampBrush | null) => void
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
  worldId,
  isPlayerMode,
  zoom,
  gridCols,
  gridRows,
  regionCount = 0,
  placeCount = 0,
  backToPlace,
  outlinerOpen,
  onToggleOutliner,
  catalogOpen = false,
  onToggleCatalog,
  activeTool,
  onSelectTool,
  stampBrush,
  onStampBrushChange,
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
  const [stampOpen, setStampOpen] = useState(false)
  const stampAnchorRef = useRef<HTMLDivElement>(null)
  const canvasLayers = useCanvasEditor((s) => s.layers)

  const hiddenOrLockedCount = useMemo(
    () => canvasLayers.filter((l) => !l.visible || l.locked).length,
    [canvasLayers]
  )

  useEffect(() => {
    if (activeTool !== 'stamp') setStampOpen(false)
  }, [activeTool])

  const handleToolClick = (id: AtlasCanvasTool) => {
    if (id === 'stamp') {
      if (activeTool === 'stamp') {
        setStampOpen((v) => !v)
      } else {
        onSelectTool('stamp')
        setStampOpen(true)
      }
      return
    }
    if (id !== 'link' && linkingSourceLabel) onCancelLink?.()
    setStampOpen(false)
    onSelectTool(id)
  }

  const activeModeBanner = useMemo(() => {
    if (pendingCreateLabel) {
      return {
        text: `Click map to place ${pendingCreateLabel}`,
        onDone: onCancelPendingCreate
      }
    }
    if (linkingSourceLabel) {
      return {
        text: `Link from ${linkingSourceLabel} → click destination prop or trigger`,
        onDone: () => {
          onCancelLink?.()
          onSelectTool('select')
        }
      }
    }
    if (activeTool === 'link') {
      return {
        text: 'Click a source prop or trigger to start a link',
        onDone: () => onSelectTool('select')
      }
    }
    if (activeTool === 'stamp' && stampBrush) {
      return {
        text: `Stamping ${stampBrush.name} ×${stampBrush.count} · Click map to place`,
        onDone: () => onSelectTool('select'),
        stamp: true
      }
    }
    if (activeTool === 'character') {
      return { text: 'Click map to station a character', onDone: () => onSelectTool('select') }
    }
    if (activeTool === 'spawner') {
      return { text: 'Click map to place a spawner', onDone: () => onSelectTool('select') }
    }
    if (activeTool === 'trigger') {
      return { text: 'Click map to place a trigger zone', onDone: () => onSelectTool('select') }
    }
    if (activeTool === 'prop') {
      return { text: 'Click map to place a prop', onDone: () => onSelectTool('select') }
    }
    return null
  }, [
    pendingCreateLabel,
    onCancelPendingCreate,
    linkingSourceLabel,
    onCancelLink,
    activeTool,
    stampBrush,
    onSelectTool
  ])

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
          <div className="pointer-events-none flex h-7 items-center gap-2 border border-line/60 tone-panel-90 px-2.5 font-data text-[10px] text-dim shadow-panel">
            <strong className="text-ink">{Math.round(zoom * 100)}%</strong>
            <span className="text-line/70">·</span>
            <strong className="text-secondary-ink">
              {gridCols}×{gridRows}
            </strong>
            {(regionCount > 0 || placeCount > 0) && (
              <>
                <span className="text-line/70">·</span>
                <span className="text-ok">{regionCount}R</span>
                <span className="text-tint-cyan">{placeCount}P</span>
              </>
            )}
          </div>
        </div>

        {/* Center: Primary Canvas Mode Tools */}
        {!isPlayerMode && (
          <div className="pointer-events-auto flex items-center gap-0.5 border border-line/60 tone-panel-90 p-0.5 shadow-panel">
            {ATLAS_TOOLS.map((t, idx) => {
              const Icon = t.icon
              const prevGroup = idx > 0 ? ATLAS_TOOLS[idx - 1].group : t.group
              const groupBreak = idx > 0 && prevGroup !== t.group
              const active = activeTool === t.id || (t.id === 'link' && Boolean(linkingSourceLabel))
              const btn = (
                <button
                  type="button"
                  title={t.shortcut ? `${t.label} (${t.shortcut})` : t.label}
                  onClick={() => handleToolClick(t.id)}
                  className={cn(
                    'inline-flex h-6 shrink-0 items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold transition-colors cursor-pointer',
                    active
                      ? 'border-accent bg-accent text-on-accent'
                      : 'border-transparent text-dim hover:text-ink'
                  )}
                >
                  <Icon className="h-3 w-3 shrink-0" />
                  <span>{t.label}</span>
                </button>
              )

              if (t.id === 'stamp') {
                return (
                  <div key={t.id} className="flex items-center">
                    {groupBreak && <div className="mx-0.5 h-3.5 w-px bg-line/45" />}
                    <div ref={stampAnchorRef} className="relative">
                      {btn}
                      {activeTool === 'stamp' && stampOpen && (
                        <FloatLayer
                          anchor={stampAnchorRef}
                          onClose={() => setStampOpen(false)}
                          side="bottom"
                          align="start"
                          className="p-0"
                        >
                          <div className="flex items-center justify-between border-b border-line/50 px-2.5 py-1.5">
                            <span className="font-label text-[10px] font-bold caps-10 text-accent-soft">
                              Pick Stamp Brush
                            </span>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setStampOpen(false)}
                              className="h-5 px-1 text-[10px]"
                            >
                              Hide
                            </Button>
                          </div>
                          <StampPickerPanel
                            worldId={worldId}
                            value={stampBrush}
                            onPick={(brush) => {
                              onStampBrushChange(brush)
                              setStampOpen(false)
                            }}
                            actionHint="Pick one, then click map to stamp · Right-click cancels"
                          />
                        </FloatLayer>
                      )}
                    </div>
                  </div>
                )
              }

              return (
                <div key={t.id} className="flex items-center">
                  {groupBreak && <div className="mx-0.5 h-3.5 w-px bg-line/45" />}
                  {btn}
                </div>
              )
            })}
          </div>
        )}

        {/* Right: Focused Slate & View Triggers */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={onToggleOutliner}
            title={outlinerOpen ? 'Hide Atlas Outliner Slate' : 'Show Atlas Outliner Slate'}
            className={cn(
              'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold shadow-panel cursor-pointer',
              outlinerOpen
                ? 'border-accent bg-accent text-on-accent'
                : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
            )}
          >
            <Layers3 className="h-3 w-3" />
            <span>Outliner</span>
          </button>

          {!isPlayerMode && onToggleCatalog && (
            <button
              type="button"
              onClick={onToggleCatalog}
              title={catalogOpen ? 'Hide Atlas Catalog Slate' : 'Show Atlas Catalog Slate'}
              className={cn(
                'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold shadow-panel cursor-pointer',
                catalogOpen
                  ? 'border-tint-cyan bg-tint-cyan text-on-accent'
                  : 'border-line/55 tone-panel-90 text-dim hover:border-tint-cyan hover:text-ink'
              )}
            >
              <Grid className="h-3 w-3" />
              <span>Catalog</span>
            </button>
          )}

          {!isPlayerMode && onEditTerritory && (
            <button
              type="button"
              title="Edit selected territory (G)"
              onClick={onEditTerritory}
              className="inline-flex h-6 items-center gap-1 border border-accent/60 tone-panel-90 px-2 font-ui text-[10px] font-semibold text-accent shadow-panel hover:border-accent cursor-pointer"
            >
              <span>Edit territory</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleVoronoi}
            title="Toggle Land & Water Voronoi region borders"
            className={cn(
              'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold shadow-panel transition-colors cursor-pointer',
              showVoronoi
                ? 'border-ok/60 bg-ok/15 text-ok tone-panel-90'
                : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
            )}
          >
            <Compass className="h-3 w-3" />
            <span>Borders</span>
          </button>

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
                {!isPlayerMode && (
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
                )}
              </div>
            )}
          </Popover>

          {!isPlayerMode && relevantFlags.length > 0 && (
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

      {/* Floating Contextual Mode Strip (only visible while a tool / draw / link / spawn mode is active) */}
      {activeModeBanner && (
        <div
          data-slate-avoid="top"
          className="pointer-events-auto absolute left-1/2 top-11 z-30 flex -translate-x-1/2 flex-wrap items-center gap-2 border border-accent/45 tone-panel-95 px-2.5 py-1 text-[11px] text-accent shadow-panel font-ui select-none"
        >
          <span className="truncate font-semibold">{activeModeBanner.text}</span>
          <span className="hidden text-[10px] text-dim sm:inline">· Right-click or Esc cancels</span>
          {activeModeBanner.stamp && (
            <Button size="sm" variant="secondary" onClick={() => setStampOpen((v) => !v)}>
              Brush…
            </Button>
          )}
          {activeModeBanner.onDone && (
            <Button size="sm" variant="ghost" icon={<X />} onClick={activeModeBanner.onDone}>
              Done
            </Button>
          )}
        </div>
      )}
    </>
  )
}
