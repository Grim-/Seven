import { useEffect, useMemo, useState } from 'react'
import { Bug, CloudRain, Cpu, Film, Flame, Play, Zap } from 'lucide-react'
import { isTypedLogicGraph } from '@shared/game/logicBoards/graphDoc'
import { isLogicBoard, type Storyboard } from '@shared/game/storyboards'
import { logicRecipeRegistry } from '@shared/extensions/logicBoards/recipes'
import '@shared/game/logicBoards/recipes'
import type { TriggerDef } from '@shared/game/triggers'
import { BUILTIN_WEATHER_DEFS, type WeatherDef } from '@shared/game/weather'
import { writeMapRef } from '@shared/mapGen/mapRef'
import { cn } from '../../../lib/cn'
import { isEditableKeyboardTarget } from '../../../lib/commandHistory'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useExtensions } from '../../../lib/useExtensions'
import { useLive } from '../../../lib/useLive'
import { toast } from '../../../store/toasts'
import { Button, SearchBox, Segmented } from '../../ui'
import { GraphCanvasSlate } from '../../nodeGraph/GraphCanvasSlate'
import { openMetaScene } from '../../worldEvents/useMetaScene'
import { useWorldEvents } from '../../worldEvents/useWorldEvents'

type DebugSection = 'logic' | 'storyboards' | 'triggers' | 'events' | 'weather'

export interface PlayDebugMenuProps {
  world: string
  mapId: string
  player: string | null
  triggers: readonly TriggerDef[]
  onFireTrigger: (trigger: TriggerDef) => void
  onEnterStoryboard: (boardId: string) => void
}

/**
 * Compact, unobtrusive Play View Debug / Director Menu (`F9` or bottom-left button).
 * Lets creators & testers immediately fire Logic Boards (with real `appliedLog` output),
 * Storyboards, Trigger Zones, World Events, and Weather directly on the live World & Active Map.
 */
export function PlayDebugMenu({
  world,
  mapId,
  player,
  triggers,
  onFireTrigger,
  onEnterStoryboard
}: PlayDebugMenuProps) {
  const [open, setOpen] = useState(false)
  const [section, setSection] = useState<DebugSection>('logic')
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [logs, setLogs] = useState<{ at: string; title: string; lines: string[] }[]>([])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isEditableKeyboardTarget(e.target) || isEditableKeyboardTarget(document.activeElement)) return
      if (e.key === 'F9') {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const worldBoards =
    useLive<Storyboard[]>(
      () => (open ? engine('storyboards.list', { world }).catch(() => []) : Promise.resolve([])),
      'storyboards.changed',
      [world, open]
    ) ?? []

  const globalBoards =
    useLive<Storyboard[]>(
      () => (open ? engine('storyboards.list', { world: '' }).catch(() => []) : Promise.resolve([])),
      'storyboards.changed',
      [open]
    ) ?? []

  const events = useWorldEvents(world)
  const logicRecipes = useExtensions(logicRecipeRegistry)

  const { logicBoards, storyboards } = useMemo(() => {
    const seen = new Set<string>()
    const logic: Storyboard[] = []
    const story: Storyboard[] = []
    for (const b of [...worldBoards, ...globalBoards]) {
      if (seen.has(b.id)) continue
      seen.add(b.id)
      if (isLogicBoard(b) || isTypedLogicGraph(b)) logic.push(b)
      else story.push(b)
    }
    return { logicBoards: logic, storyboards: story }
  }, [worldBoards, globalBoards])

  const q = query.trim().toLowerCase()

  const pushLog = (title: string, lines: string[]) => {
    const at = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    setLogs((prev) => [{ at, title, lines: lines.length ? lines : ['(Completed with no log output)'] }, ...prev].slice(0, 12))
  }

  const runLogic = async (b: Storyboard) => {
    if (busyId) return
    setBusyId(b.id)
    try {
      const res = await engine('logicBoards.runLive', {
        worldId: world,
        boardId: b.id,
        board: b,
        triggererId: player ?? undefined,
        activeMapRef: writeMapRef({ kind: 'world', world, map: mapId })
      })
      const lines = res.appliedLog.length ? res.appliedLog : res.steps.map((s) => s.summary)
      pushLog(b.title || b.id, lines)
      toast.success(`Ran "${b.title || b.id}"`, lines.slice(0, 2).join(' · ') || `${res.steps.length} step(s)`)
    } catch (err) {
      failed(`Could not run "${b.title || b.id}"`)(err)
    } finally {
      setBusyId(null)
    }
  }

  const runPresetLogic = async (recipeId: string, name: string) => {
    if (busyId) return
    setBusyId(`preset:${recipeId}`)
    try {
      const rec = logicRecipeRegistry.get(recipeId)
      if (!rec) return
      const tempBoard = rec.build(world, `debug_${recipeId}`, name)
      const res = await engine('logicBoards.runLive', {
        worldId: world,
        boardId: tempBoard.id,
        board: tempBoard,
        triggererId: player ?? undefined,
        activeMapRef: writeMapRef({ kind: 'world', world, map: mapId })
      })
      const lines = res.appliedLog.length ? res.appliedLog : res.steps.map((s) => s.summary)
      pushLog(`${name} (Preset)`, lines)
      toast.success(`Ran "${name}"`, lines.slice(0, 2).join(' · ') || `${res.steps.length} step(s)`)
    } catch (err) {
      failed(`Could not run "${name}"`)(err)
    } finally {
      setBusyId(null)
    }
  }

  const setWeather = async (w: WeatherDef) => {
    if (busyId) return
    setBusyId(`wx:${w.id}`)
    try {
      const board: Storyboard = {
        id: `debug_wx_${w.id}`,
        worldId: world,
        boardKind: 'logic',
        title: `Weather -> ${w.label}`,
        description: '',
        trigger: { on: 'manual', once: false },
        entryNodeId: 'root',
        nodes: [
          { id: 'root', kind: 'logic_root' as never, title: 'On Trigger', x: 0, y: 0, data: {} },
          {
            id: 'wx',
            kind: 'logic_set_map_weather' as never,
            title: 'Set Weather',
            x: 300,
            y: 0,
            data: {
              'inline:weather': w.id,
              'inline:mood': w.moodPreset === 'none' ? '' : w.moodPreset,
              'inline:intensity': w.moodStrength || 0.35
            } as never
          }
        ],
        edges: [
          { id: 'e1', fromNodeId: 'root', fromPort: 'exec', toNodeId: 'wx', toPort: 'exec' },
          { id: 'e2', fromNodeId: 'root', fromPort: 'activeMap', toNodeId: 'wx', toPort: 'targetMap' }
        ],
        updatedAt: Date.now()
      }
      const res = await engine('logicBoards.runLive', {
        worldId: world,
        boardId: board.id,
        board,
        triggererId: player ?? undefined,
        activeMapRef: writeMapRef({ kind: 'world', world, map: mapId })
      })
      const lines = res.appliedLog.length ? res.appliedLog : [`Set active world atmosphere to "${w.label}"`]
      pushLog(`Weather → ${w.label}`, lines)
      toast.success('Weather updated', lines[0])
    } catch (err) {
      failed('Could not set weather')(err)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      {/* Subtle Bottom-Left Trigger Pill */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Play Debug / Director Menu (F9) — Run Logic Boards, Storyboards, Triggers, Events & Weather"
        className={cn(
          'pointer-events-auto fixed bottom-3 left-3 z-40 inline-flex h-7 cursor-pointer items-center gap-1.5 border px-2.5 font-ui text-[10.5px] font-semibold shadow-panel transition-colors',
          open
            ? 'border-accent bg-accent text-on-accent'
            : 'border-line/60 tone-panel-90 text-dim hover:border-accent hover:text-ink'
        )}
      >
        <Bug className="h-3.5 w-3.5" />
        <span>Debug</span>
        <span className="font-data text-[9.5px] opacity-70">F9</span>
      </button>

      {/* Floating / Dockable Debug Slate */}
      <GraphCanvasSlate
        open={open}
        title={`Play Debug · ${world}`}
        shortTitle="Debug"
        tag="DEBUG"
        storageKey="seven.play.debug.slate"
        defaultDock="float"
        defaultCorner="bottom-left"
        defaultWidth={520}
        defaultHeight={540}
        minWidth={360}
        zIndex={50}
        onClose={() => setOpen(false)}
      >
        <div className="flex h-full min-h-0 flex-col font-ui text-ink">
          <div className="flex shrink-0 flex-col gap-2 border-b border-line/40 tone-panel-40 px-3 py-2">
            <Segmented<DebugSection>
              value={section}
              onChange={setSection}
              options={[
                { value: 'logic', label: `Logic (${logicBoards.length})` },
                { value: 'storyboards', label: `Story (${storyboards.length})` },
                { value: 'triggers', label: `Triggers (${triggers.length})` },
                { value: 'events', label: `Events (${events.length})` },
                { value: 'weather', label: 'Weather' }
              ]}
            />
            {section !== 'weather' && (
              <SearchBox value={query} onChange={setQuery} placeholder="Filter…" />
            )}
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-3">
            {section === 'logic' && (
              <>
                {logicBoards
                  .filter((b) => !q || (b.title || b.id).toLowerCase().includes(q))
                  .map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-2 border border-line/45 tone-well-50 px-2.5 py-1.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Cpu className="h-3.5 w-3.5 shrink-0 text-tint-blue" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-ink">{b.title || b.id}</div>
                          <div className="truncate text-[10px] text-dim">
                            {b.worldId ? 'World' : 'Global'} · {b.nodes.length} nodes
                          </div>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={busyId !== null}
                        icon={<Play className="h-3 w-3" />}
                        onClick={() => void runLogic(b)}
                      >
                        {busyId === b.id ? 'Running…' : 'Run'}
                      </Button>
                    </div>
                  ))}

                <div className="mt-2 font-label text-[9.5px] font-bold caps-10 text-dim">
                  Built-In Logic Presets (Direct Test)
                </div>
                {logicRecipes
                  .filter((r) => r.id !== 'blank_logic' && (!q || r.name.toLowerCase().includes(q)))
                  .map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-2 border border-line/35 tone-panel-40 px-2.5 py-1.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Cpu className="h-3.5 w-3.5 shrink-0 text-tint-blue/80" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-ink">{r.name}</div>
                          {r.description && <div className="truncate text-[10px] text-dim">{r.description}</div>}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId !== null}
                        icon={<Play className="h-3 w-3" />}
                        onClick={() => void runPresetLogic(r.id, r.name)}
                      >
                        {busyId === `preset:${r.id}` ? 'Running…' : 'Run'}
                      </Button>
                    </div>
                  ))}
              </>
            )}

            {section === 'storyboards' &&
              (storyboards.filter((b) => !q || (b.title || b.id).toLowerCase().includes(q)).length === 0 ? (
                <div className="py-4 text-center text-xs text-dim">No Storyboards found.</div>
              ) : (
                storyboards
                  .filter((b) => !q || (b.title || b.id).toLowerCase().includes(q))
                  .map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-2 border border-line/45 tone-well-50 px-2.5 py-1.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Film className="h-3.5 w-3.5 shrink-0 text-accent" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-ink">{b.title || b.id}</div>
                          <div className="truncate text-[10px] text-dim">
                            {b.worldId ? 'World' : 'Global'} · {b.nodes.length} nodes
                          </div>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<Play className="h-3 w-3" />}
                        onClick={() => {
                          setOpen(false)
                          onEnterStoryboard(b.id)
                        }}
                      >
                        Play
                      </Button>
                    </div>
                  ))
              ))}

            {section === 'triggers' &&
              (triggers.filter((t) => !q || t.name.toLowerCase().includes(q)).length === 0 ? (
                <div className="py-4 text-center text-xs text-dim">No Trigger Zones on this map.</div>
              ) : (
                triggers
                  .filter((t) => !q || t.name.toLowerCase().includes(q))
                  .map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-2 border border-line/45 tone-well-50 px-2.5 py-1.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Zap className="h-3.5 w-3.5 shrink-0 text-accent" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-ink">{t.name}</div>
                          <div className="truncate text-[10px] text-dim">
                            {t.fires} · {t.targets.length} target(s)
                          </div>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<Zap className="h-3 w-3" />}
                        onClick={() => {
                          onFireTrigger(t)
                          pushLog(`Trigger "${t.name}"`, ['Fired directly from Play Debug'])
                        }}
                      >
                        Fire
                      </Button>
                    </div>
                  ))
              ))}

            {section === 'events' &&
              (events.filter((e) => !q || e.title.toLowerCase().includes(q)).length === 0 ? (
                <div className="py-4 text-center text-xs text-dim">No World Events defined.</div>
              ) : (
                events
                  .filter((e) => !q || e.title.toLowerCase().includes(q))
                  .map((e) => (
                    <div
                      key={e.id}
                      className="flex items-center justify-between gap-2 border border-line/45 tone-well-50 px-2.5 py-1.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Flame className="h-3.5 w-3.5 shrink-0 text-accent" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-ink">{e.title}</div>
                          <div className="truncate text-[10px] text-dim">
                            {e.status} · {e.outcomes.length} outcome(s)
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            void engine('worldEvents.resolve', { id: e.id, worldId: world })
                              .then((r) => {
                                pushLog(e.title, [r.resolution?.outcomeLabel ?? 'Resolved'])
                                toast.success(e.title, r.resolution?.outcomeLabel ?? 'Resolved')
                              })
                              .catch(failed(`Could not resolve "${e.title}"`))
                          }}
                        >
                          Resolve
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setOpen(false)
                            void openMetaScene(world, e.id).catch(failed(`Could not open "${e.title}"`))
                          }}
                        >
                          Scene
                        </Button>
                      </div>
                    </div>
                  ))
              ))}

            {section === 'weather' && (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {BUILTIN_WEATHER_DEFS.map((w) => (
                    <Button
                      key={w.id}
                      size="sm"
                      variant="secondary"
                      disabled={busyId !== null}
                      title={w.description}
                      icon={<CloudRain className="h-3 w-3" />}
                      onClick={() => void setWeather(w)}
                    >
                      {w.label}
                    </Button>
                  ))}
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busyId !== null}
                  onClick={() =>
                    void engine('worlds.applyMutations', {
                      world,
                      mutations: [{ kind: 'set_atmosphere', weather: 'clear', effectsMode: 'clear' }]
                    })
                      .then(() => {
                        pushLog('Atmosphere Cleared', ['Cleared weather, mood, and stacked VFX effects'])
                        toast.success('Atmosphere Cleared')
                      })
                      .catch(failed('Could not clear atmosphere'))
                  }
                >
                  Clear Weather &amp; Stacked VFX
                </Button>
              </div>
            )}
          </div>

          {/* Live Execution Output Log */}
          {logs.length > 0 && (
            <div className="max-h-36 shrink-0 overflow-y-auto border-t border-line/50 tone-well-80 px-3 py-2 font-mono text-[10.5px]">
              <div className="mb-1 flex items-center justify-between font-label text-[9px] font-bold caps-10 text-dim">
                <span>Live Output</span>
                <button
                  type="button"
                  onClick={() => setLogs([])}
                  className="cursor-pointer text-faint hover:text-ink"
                >
                  Clear
                </button>
              </div>
              {logs.map((entry, idx) => (
                <div key={idx} className="mb-1.5 border-l-2 border-accent/60 pl-2">
                  <div className="text-accent">
                    [{entry.at}] {entry.title}
                  </div>
                  {entry.lines.map((line, i) => (
                    <div key={i} className="text-ink/85">
                      {line}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </GraphCanvasSlate>
    </>
  )
}
