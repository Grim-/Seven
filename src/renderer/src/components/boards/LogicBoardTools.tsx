import { useMemo, useState } from 'react'
import { AlertTriangle, Bot, CheckCircle2, Copy, Link2, Play, Plus, Radio, Trash2, XCircle, Zap } from 'lucide-react'
import { dryRunLogicBoard, findBoardBrokenRefs, type DryRunResult } from '@shared/boards/logicDryRun'
import { formatLogicRecipe } from '@shared/graphTypes/logicRecipeDsl'
import type { Storyboard } from '@shared/game/storyboards'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { toast } from '../../store/toasts'
import { BrowsePick, Button, Input, OptionTile, Popover } from '../ui'
import { thingsInSpaces } from '@shared/mapLayers/completeMap'

interface Props {
  board: Storyboard
  worldId: string
  allBoards: readonly Storyboard[]
  onToggleDmCallable: (next: boolean) => void
  onChangeSignals?: (signals: string[]) => void
  onSelectBoard?: (boardId: string) => void
}

/**
 * Compact Logic-Board-only toolbar controls:
 * - Dry-Run Test Bench (live step-by-step pass/fail trace with mock flags)
 * - Used-By Backlinks (every TriggerZone & Board calling this Logic Board)
 * - Gentle Broken-Reference Warning badge
 * - Opt-in "DM Can Invoke" toggle
 *
 * Rendered ONLY when editing a Logic Board (`isLogicBoard(board)`) so Storyboards remain untouched.
 */
export function LogicBoardTools({
  board,
  worldId,
  allBoards,
  onToggleDmCallable,
  onChangeSignals,
  onSelectBoard
}: Props) {
  const uses =
    useLive(
      () => (worldId ? engine('worlds.outlineUses', { id: worldId }) : Promise.resolve([])),
      'worlds.changed',
      [worldId]
    ) ?? []

  const worlds = useLive(() => engine('worlds.list').catch(() => []), 'worlds.changed', []) ?? []
  const [liveWorldId, setLiveWorldId] = useState(worldId)
  const [liveTriggerer, setLiveTriggerer] = useState('')
  const [runningLive, setRunningLive] = useState(false)
  const [liveLog, setLiveLog] = useState<string[] | null>(null)

  const [mockFlagInput, setMockFlagInput] = useState('')
  const [newSignal, setNewSignal] = useState('')
  const [passChecks, setPassChecks] = useState(true)
  const [trace, setTrace] = useState<DryRunResult | null>(null)
  const signals = board.trigger.signals ?? []

  const effectiveLiveWorld = liveWorldId || worldId || worlds[0]?.id || ''
  const worldOptions = useMemo(
    () => worlds.map((w) => ({ value: w.id, label: w.name, group: 'Worlds' })),
    [worlds]
  )

  const runLive = async () => {
    if (runningLive) return
    setRunningLive(true)
    try {
      const res = await engine('logicBoards.runLive', {
        worldId: effectiveLiveWorld,
        boardId: board.id,
        board,
        triggererId: liveTriggerer.trim() || undefined,
        signal: signals[0] || undefined
      })
      setLiveLog(res.appliedLog.length ? res.appliedLog : res.steps.map((s) => s.summary))
      toast.success('Logic Board Executed', `Ran ${res.steps.length} step(s)${effectiveLiveWorld ? ` on world` : ''}`)
    } catch (err) {
      failed('Could not execute Logic Board live')(err)
    } finally {
      setRunningLive(false)
    }
  }

  const usedBy = useMemo(() => {
    const triggers: { mapId: string; name: string }[] = []
    for (const u of uses) {
      for (const t of thingsInSpaces(u.instance, 'triggers')) {
        if (t.targets.some((x) => x.kind === 'board' && x.boardId === board.id)) {
          triggers.push({ mapId: u.map, name: t.name })
        }
      }
    }
    const callers = allBoards
      .filter((other) => other.id !== board.id)
      .filter((other) =>
        other.nodes.some(
          (n) =>
            n.kind === 'sub_storyboard' &&
            String((n.data as Record<string, unknown> | undefined)?.storyboardId ?? '').trim() === board.id
        )
      )
      .map((other) => ({ id: other.id, title: other.title || other.id }))
    return { triggers, callers, total: triggers.length + callers.length }
  }, [uses, allBoards, board.id])

  const brokenRefs = useMemo(() => {
    const ids = new Set(allBoards.map((b) => b.id))
    return findBoardBrokenRefs(board, ids)
  }, [board, allBoards])

  const runDry = () => {
    const flags: Record<string, boolean> = {}
    for (const raw of mockFlagInput.split(',')) {
      const k = raw.trim()
      if (k) flags[k] = true
    }
    setTrace(dryRunLogicBoard(board, { flags, passChecks, boards: allBoards }))
  }

  return (
    <div className="flex items-center gap-1.5 font-ui">
      {/* Run Live on World / Active Map (User Trigger UI) */}
      <Popover
        side="bottom"
        align="end"
        className="w-80 p-3"
        triggerClassName="inline-flex h-7 items-center gap-1.5 border border-ok/60 bg-ok/14 px-2 font-label text-[10px] font-bold caps-8 text-ok hover:bg-ok/22 cursor-pointer"
        trigger={
          <>
            <Zap className="h-3 w-3" />
            <span>Run Live</span>
          </>
        }
      >
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[10px] font-bold caps-10 text-ok">Trigger Logic Board Live</span>
            <Button
              size="sm"
              variant="primary"
              disabled={runningLive}
              icon={<Zap className="h-3 w-3" />}
              onClick={() => void runLive()}
            >
              {runningLive ? 'Running…' : 'Fire Now'}
            </Button>
          </div>
          {worldOptions.length > 0 && (
            <BrowsePick
              value={effectiveLiveWorld || null}
              options={worldOptions}
              placeholder="Target World…"
              searchable
              onChange={(v) => setLiveWorldId(v ?? '')}
            />
          )}
          <Input
            value={liveTriggerer}
            onChange={(e) => setLiveTriggerer(e.target.value)}
            placeholder="Triggerer entity ID (blank = active player)…"
            className="h-7 text-[11px]"
          />
          {liveLog && (
            <div className="flex max-h-48 flex-col gap-1 overflow-y-auto border-t border-line/40 pt-2">
              {liveLog.map((line, idx) => (
                <div key={idx} className="border border-ok/30 bg-ok/6 px-2 py-1 text-[10.5px] text-ink">
                  {line}
                </div>
              ))}
            </div>
          )}
        </div>
      </Popover>

      {/* Dry-Run Test Bench */}
      <Popover
        side="bottom"
        align="end"
        className="w-80 p-3"
        triggerClassName="inline-flex h-7 items-center gap-1.5 border border-tint-blue/50 bg-tint-blue/12 px-2 font-label text-[10px] font-bold caps-8 text-tint-blue hover:bg-tint-blue/20 cursor-pointer"
        trigger={
          <>
            <Play className="h-3 w-3" />
            <span>Test Run</span>
          </>
        }
      >
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[10px] font-bold caps-10 text-tint-blue">Logic Test Bench</span>
            <Button size="sm" variant="primary" icon={<Play className="h-3 w-3" />} onClick={runDry}>
              Run
            </Button>
          </div>
          <Input
            value={mockFlagInput}
            onChange={(e) => setMockFlagInput(e.target.value)}
            placeholder="Mock true flags (comma-separated)…"
            className="h-7 text-[11px]"
          />
          <OptionTile
            icon={<CheckCircle2 />}
            title="Simulate checks passing"
            checked={passChecks}
            onChange={setPassChecks}
          />
          {trace && (
            <div className="flex max-h-56 flex-col gap-1 overflow-y-auto border-t border-line/40 pt-2">
              {trace.steps.length === 0 ? (
                <span className="text-[11px] text-dim">No entry node found.</span>
              ) : (
                trace.steps.map((s, idx) => (
                  <div
                    key={`${s.nodeId}-${idx}`}
                    className={cn(
                      'flex items-start gap-1.5 border px-2 py-1 text-[11px]',
                      s.status === 'fail'
                        ? 'border-alert/45 bg-alert/10 text-alert'
                        : 'border-ok/40 bg-ok/8 text-ink'
                    )}
                  >
                    {s.status === 'fail' ? (
                      <XCircle className="mt-0.5 h-3 w-3 shrink-0 text-alert" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-ok" />
                    )}
                    <span className="min-w-0 flex-1 leading-snug">{s.summary}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </Popover>

      {/* Used-By Backlinks */}
      <Popover
        side="bottom"
        align="end"
        className="w-72 p-3"
        triggerClassName="inline-flex h-7 items-center gap-1 border border-line/55 tone-well-70 px-2 font-label text-[10px] font-bold caps-8 text-dim hover:border-tint-blue hover:text-ink cursor-pointer"
        trigger={
          <>
            <Link2 className="h-3 w-3 text-tint-blue" />
            <span>Used by {usedBy.total}</span>
          </>
        }
      >
        <div className="flex flex-col gap-2">
          <span className="font-label text-[10px] font-bold caps-10 text-dim">References to this board</span>
          {usedBy.total === 0 ? (
            <span className="text-[11px] text-dim">Not linked from any TriggerZone or Board in this world yet.</span>
          ) : (
            <div className="flex flex-col gap-1 text-[11px]">
              {usedBy.triggers.map((t, i) => (
                <div key={`${t.mapId}-${t.name}-${i}`} className="flex items-center justify-between border border-line/40 tone-panel-40 px-2 py-1">
                  <span className="truncate text-ink">{t.name}</span>
                  <span className="shrink-0 text-[10px] text-faint">Zone · {t.mapId}</span>
                </div>
              ))}
              {usedBy.callers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectBoard?.(c.id)}
                  className="flex items-center justify-between border border-line/40 tone-panel-40 px-2 py-1 text-left hover:border-tint-blue cursor-pointer"
                >
                  <span className="truncate text-ink">{c.title}</span>
                  <span className="shrink-0 text-[10px] text-tint-blue">Board →</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </Popover>

      {/* Gentle Broken-Reference Warning */}
      {brokenRefs.length > 0 && (
        <Popover
          side="bottom"
          align="end"
          className="w-72 p-3"
          triggerClassName="inline-flex h-7 items-center gap-1 border border-alert/60 bg-alert/12 px-2 font-label text-[10px] font-bold caps-8 text-alert cursor-pointer"
          trigger={
            <>
              <AlertTriangle className="h-3 w-3" />
              <span>{brokenRefs.length} missing</span>
            </>
          }
        >
          <div className="flex flex-col gap-1.5 text-[11px] text-alert">
            {brokenRefs.map((r) => (
              <div key={`${r.nodeId}-${r.refId}`}>{r.message}</div>
            ))}
          </div>
        </Popover>
      )}

      {/* World Signal Listeners */}
      {onChangeSignals && (
        <Popover
          side="bottom"
          align="end"
          className="w-72 p-3"
          triggerClassName={cn(
            'inline-flex h-7 items-center gap-1 border px-2 font-label text-[10px] font-bold caps-8 transition-colors cursor-pointer',
            signals.length > 0
              ? 'border-tint-blue/60 bg-tint-blue/12 text-tint-blue'
              : 'border-line/55 tone-well-70 text-dim hover:border-tint-blue hover:text-ink'
          )}
          trigger={
            <>
              <Radio className="h-3 w-3 text-tint-blue" />
              <span>Signals{signals.length > 0 ? ` (${signals.length})` : ''}</span>
            </>
          }
        >
          <div className="flex flex-col gap-2">
            <span className="font-label text-[10px] font-bold caps-10 text-tint-blue">Listen to World Signals</span>
            <p className="text-[11px] leading-snug text-dim">
              Runs automatically whenever any TriggerZone or board emits one of these signal names.
            </p>
            <div className="flex items-center gap-1">
              <Input
                value={newSignal}
                onChange={(e) => setNewSignal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newSignal.trim()) {
                    const clean = newSignal.trim()
                    if (!signals.includes(clean)) onChangeSignals([...signals, clean])
                    setNewSignal('')
                  }
                }}
                placeholder="e.g. lever_pulled…"
                className="h-7 min-w-0 flex-1 text-[11px]"
              />
              <Button
                size="sm"
                variant="secondary"
                icon={<Plus className="h-3 w-3" />}
                onClick={() => {
                  const clean = newSignal.trim()
                  if (!clean) return
                  if (!signals.includes(clean)) onChangeSignals([...signals, clean])
                  setNewSignal('')
                }}
              >
                Add
              </Button>
            </div>
            {signals.length > 0 && (
              <div className="flex flex-col gap-1">
                {signals.map((sig) => (
                  <div key={sig} className="flex items-center justify-between border border-line/40 tone-panel-40 px-2 py-1 text-[11px]">
                    <span className="truncate font-data text-ink">{sig}</span>
                    <button
                      type="button"
                      onClick={() => onChangeSignals(signals.filter((s) => s !== sig))}
                      className="text-dim hover:text-alert cursor-pointer"
                      title={`Stop listening to ${sig}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Popover>
      )}

      {/* Copy .logicrecipe */}
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard
            .writeText(formatLogicRecipe(board))
            .then(() => toast.success('Copied .logicrecipe', `"${board.title}" copied to clipboard`))
            .catch(failed('Could not copy .logicrecipe'))
        }}
        title="Copy this Logic Board as a compact .logicrecipe text file"
        className="inline-flex h-7 items-center gap-1 border border-line/50 tone-well-70 px-2 font-label text-[10px] font-bold caps-8 text-dim hover:border-tint-blue hover:text-tint-blue cursor-pointer"
      >
        <Copy className="h-3 w-3" />
        <span>.logicrecipe</span>
      </button>

      {/* Opt-in DM Can Invoke Toggle */}
      <button
        type="button"
        onClick={() => onToggleDmCallable(!board.dmCallable)}
        title={
          board.dmCallable
            ? 'Play DM is allowed to invoke this Logic Board with validated inputs (click to disable)'
            : 'Allow the Play DM agent to invoke this Logic Board'
        }
        className={cn(
          'inline-flex h-7 items-center gap-1 border px-2 font-label text-[10px] font-bold caps-8 transition-colors cursor-pointer',
          board.dmCallable
            ? 'border-tint-blue bg-tint-blue/15 text-tint-blue'
            : 'border-line/50 tone-well-70 text-dim hover:text-ink'
        )}
      >
        <Bot className="h-3 w-3" />
        <span>DM {board.dmCallable ? 'On' : 'Off'}</span>
      </button>
    </div>
  )
}
