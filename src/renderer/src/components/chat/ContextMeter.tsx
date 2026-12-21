import { useCallback, useEffect, useState } from 'react'
import { Flame, FolderOpen, HardDriveDownload, HardDriveUpload, Layers, Lock, LockOpen, RefreshCw, Square, Trash2, X } from 'lucide-react'
import { DEFAULT_CONTEXT, type CacheModelClass, type CachePhase, type CacheSaveJob, type CacheSaveMode, type CacheSavePhase, type ChatMessage, type ContextSettings, type ContextUsage, type ModelFacts, type SavedCacheMatch, type SessionCacheStatus } from '@shared/types'
import { Button, Modal, SegmentBar, Segmented, StatusBadge, Tooltip, meterTone, type Tone } from '../ui'
import { isGameplayScene } from '@shared/almanac'
import { cleanWorldPulseConfig } from '@shared/game/worldPulse'
import { useApp } from '../../store/app'
import { WorldPulseConfigPanel } from '../worlds/WorldPulseConfigPanel'
import { draftOf, useSessions } from '../../store/sessions'
import { useAgentIdOf, useConversation } from '../../lib/conversation'
import { useModels } from '../../store/models'
import { useAgents } from '../../store/agents'
import { toast } from '../../store/toasts'
import { engine, main, on } from '../../lib/ipc'
import { formatBytes, formatRelative } from '../../lib/format'
import { cn } from '../../lib/cn'
import { failed } from '../../lib/notify'
import { noteFailure } from '../../store/problems'

const EMPTY: ChatMessage[] = []

const CACHE_LABEL = new Map<CachePhase, string>([
  ['building', 'Building cache…'],
  ['warming', 'Warming cache…'],
  ['saving', 'Saving cache…'],
  ['restoring', 'Restoring cache…']
])

const MODEL_CLASS = new Map<CacheModelClass, string>([
  ['trimmable', 'ordinary attention, so its cache can be cut back to any point for nothing.'],
  ['sliding-window', 'a sliding window, so its cache cannot be cut back freely — only context checkpoints make an earlier point cheap again.'],
  ['recurrent', 'a recurrent state, so its cache cannot be cut back freely — only context checkpoints make an earlier point cheap again.'],
  ['unknown', 'not a local llama-server model, so Seven holds no cache for it.']
])

const REUSE_FROM = new Map<'live' | 'ram' | 'disk', string>([
  ['live', 'from the slot it was already in'],
  ['ram', "from llama-server's own RAM cache"],
  ['disk', 'from the cache file restored for this chat']
])

const MATCH_META = new Map<SavedCacheMatch, { label: string; tone: Tone }>([
  ['exact', { label: 'Exact match', tone: 'ok' }],
  ['prefix', { label: 'Prefix match', tone: 'ok' }],
  ['model-mismatch', { label: 'Other model', tone: 'warn' }],
  ['stale', { label: 'Outdated', tone: 'warn' }],
  ['none', { label: 'None', tone: 'idle' }]
])

const SAVE_LABEL = new Map<CacheSavePhase, string>([
  ['waiting', 'Save queued'],
  ['server-writing', 'Writing the model slot'],
  ['storing', 'Storing the file'],
  ['done', 'Saved'],
  ['failed', 'Save failed']
])

const SAVE_WHY = new Map<CacheSaveJob['reason'], string>([
  ['manual', 'you asked for it'],
  ['leave', 'you left the chat'],
  ['reply', 'the reply finished'],
  ['unload', 'the model is unloading']
])

interface CacheLive {
  phase: CachePhase
  save: CacheSaveJob | null
  restored: number | null
  restoreTotal: number | null
}

const NO_CACHE_LIVE: CacheLive = { phase: 'idle', save: null, restored: null, restoreTotal: null }

/** What this chat's cache is doing, from the one event that carries the phase, the queued save and progress. */
function useCacheState(sessionId: string | null): CacheLive {
  const [state, setState] = useState<CacheLive>(NO_CACHE_LIVE)
  useEffect(() => {
    setState(NO_CACHE_LIVE)
    if (!sessionId) return
    return on('cache.state', (e) => {
      if (e.sessionId !== sessionId) return
      setState((prev) => ({
        phase: e.phase ?? prev.phase,
        save: e.save,
        restored: e.restored ?? (e.phase === 'restoring' ? prev.restored : null),
        restoreTotal: e.restoreTotal ?? (e.phase === 'restoring' ? prev.restoreTotal : null)
      }))
    })
  }, [sessionId])
  return state
}

/** A queued or running save: what it is doing, how far through the file it is, and Cancel. */
function SaveJobRow({ job, sessionId }: { job: CacheSaveJob; sessionId: string }) {
  const label = SAVE_LABEL.get(job.phase) ?? job.phase
  const why = SAVE_WHY.get(job.reason)
  const total = job.bytesExpected
  const done = total !== null && total > 0 ? Math.min(1, job.bytesWritten / total) : null
  const stoppable = job.phase === 'waiting' || job.phase === 'server-writing' || job.phase === 'storing'
  return (
    <div className="flex flex-col gap-1.5 border border-line/35 tone-panel-40 px-2.5 py-2 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-ink">
          {label}
          {why ? <span className="text-dim"> — {why}</span> : null}
          {job.cancelled ? <span className="text-dim"> — cancelled, its file will be thrown away</span> : null}
        </span>
        {stoppable && !job.cancelled && (
          <Button size="sm" variant="ghost" icon={<X />} onClick={() => void engine('cache.cancelSave', { sessionId }).catch(failed('Could not cancel the save'))}>
            Cancel
          </Button>
        )}
      </div>
      {job.phase === 'server-writing' && <div className="text-dim">The model is writing its slot. A reply can only start once this part is over, and llama-server cannot report how far through it is.</div>}
      {done !== null && job.phase === 'storing' && (
        <>
          <SegmentBar value={done} tone={meterTone(done)} />
          <div className="text-dim">
            {formatBytes(job.bytesWritten)} of {formatBytes(total ?? 0)} — this part runs beside the next reply.
          </div>
        </>
      )}
      {job.error && <div className="text-alert">{job.error}</div>}
    </div>
  )
}

function k(n: number): string {
  return n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n)
}

function seconds(ms: number | null): string {
  return ms === null ? '—' : ms >= 10000 ? `${Math.round(ms / 1000)}s` : `${(ms / 1000).toFixed(1)}s`
}

export function useContextSettings(): ContextSettings {
  const agentId = useAgentIdOf(useConversation())
  const context = useAgents((s) => s.list.find((a) => a.id === agentId)?.context)
  return context ?? DEFAULT_CONTEXT
}

function tone(fraction: number, ctx: ContextSettings): string {
  return fraction >= ctx.summaryAt ? 'text-alert' : fraction >= ctx.trimAt ? 'text-accent' : 'text-secondary'
}

function Bar({ usage, height = 'h-1.5' }: { usage: ContextUsage; height?: string }) {
  const ctx = useContextSettings()
  const pct = (n: number) => `${Math.min(100, (n / usage.size) * 100)}%`
  return (
    <div className={cn('relative w-full overflow-hidden bg-ink/[0.06]', height)}>
      <div className="segment-mask absolute inset-y-0 left-0 flex" style={{ width: pct(usage.used) }}>
        <div className="h-full bg-tint-purple/70" style={{ width: `${(usage.fixed / Math.max(1, usage.used)) * 100}%` }} />
        <div className="h-full bg-accent/70" style={{ width: `${(usage.history / Math.max(1, usage.used)) * 100}%` }} />
        <div className="h-full flex-1 bg-secondary-ink/70" />
      </div>
      <div className="absolute inset-y-0 w-px bg-accent" style={{ left: `${ctx.trimAt * 100}%` }} />
      <div className="absolute inset-y-0 w-px bg-alert" style={{ left: `${ctx.summaryAt * 100}%` }} />
    </div>
  )
}

function StatTile({ label, value, sub, badge }: { label: string; value: string; sub?: string; badge?: { label: string; tone: Tone } }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 border border-line/40 tone-well-35 px-2.5 py-2">
      <div className="flex items-center justify-between gap-1">
        <span className="truncate whitespace-nowrap font-label text-[9.5px] caps-8 text-faint">{label}</span>
        {badge && <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>}
      </div>
      <div className="truncate font-data text-[13.5px] font-semibold text-ink">{value}</div>
      {sub && <div className="truncate font-ui text-[10.5px] text-dim" title={sub}>{sub}</div>}
    </div>
  )
}

function Inspector({ sessionId, usage, cacheState, saveJob, restored, restoreTotal, onClose }: { sessionId: string | null; usage: ContextUsage | null; cacheState: CachePhase; saveJob: CacheSaveJob | null; restored: number | null; restoreTotal: number | null; onClose: () => void }) {
  const messages = useSessions((s) => (sessionId ? (s.messages[sessionId] ?? EMPTY) : EMPTY))
  const sessionMeta = useSessions((s) => (sessionId ? (s.list.find((x) => x.id === sessionId) ?? null) : null))
  const globalPulse = useApp((s) => s.settings?.worldPulse)
  const updateSettings = useApp((s) => s.updateSettings)
  const [pulseEditorOpen, setPulseEditorOpen] = useState(false)
  const ctx = useContextSettings()
  const summaries = useSessions((s) => (sessionId ? (s.summaries[sessionId]?.length ?? 0) : 0))
  const busy = useSessions((s) => (sessionId ? s.running[sessionId] === true || s.compacting[sessionId] === true : true))
  const compact = useSessions((s) => s.compact)
  const loaded = useModels((s) => s.host.status === 'ready')
  const [actionBusy, setActionBusy] = useState<'warm' | 'save' | 'restore' | 'delete' | 'clearLive' | null>(null)
  const [facts, setFacts] = useState<ModelFacts | null | undefined>(undefined)
  const [status, setStatus] = useState<SessionCacheStatus | null>(null)
  const [forkCacheMode, setForkCacheMode] = useState<'ask' | 'reuse' | 'copy'>('ask')

  const refreshStatus = useCallback(() => {
    if (!sessionId) {
      setStatus(null)
      return
    }
    void engine('sessions.cacheStatus', { id: sessionId })
      .then(setStatus)
      .catch(noteFailure('cache', 'Could not read context cache status'))
  }, [sessionId])

  useEffect(() => {
    engine('models.facts')
      .then(setFacts)
      .catch(noteFailure('model', 'Could not read the model facts', () => setFacts(null)))
    engine('contextPrefs.get')
      .then((p) => setForkCacheMode(p.forkCacheMode ?? 'ask'))
      .catch(noteFailure('cache', 'Could not read context preferences'))
  }, [])

  useEffect(() => {
    refreshStatus()
    const offCache = on('cache.state', (e) => {
      if (e.phase === null && (e.sessionId === null || e.sessionId === sessionId)) refreshStatus()
    })
    const offFinish = on('turn.finish', (e) => {
      if (e.sessionId === sessionId) refreshStatus()
    })
    return () => {
      offCache()
      offFinish()
    }
  }, [sessionId, refreshStatus])

  const turns = messages.filter((m) => m.role === 'assistant' && m.stats)
  const canLocal = Boolean(sessionId && loaded && status && !status.isRemote)
  const savedMatch = status?.saved?.match ? MATCH_META.get(status.saved.match) : undefined
  const canRestore = Boolean(canLocal && status?.saved && (status.saved.match === 'exact' || status.saved.match === 'prefix') && !status.live.isThisSession)
  const controlsDisabled = busy || actionBusy !== null || cacheState !== 'idle'

  const vramValue = !status
    ? '—'
    : status.isRemote
      ? 'Remote API'
      : !status.live.loaded
        ? 'No model'
        : status.live.isThisSession
          ? status.live.cachedTokens !== null
            ? `${k(status.live.cachedTokens)} tok`
            : 'Active'
          : status.live.activeSessionId
            ? 'Other chat'
            : 'Cold'

  const vramSub = !status
    ? undefined
    : status.isRemote
      ? 'Provider-managed prefix cache'
      : !status.live.loaded
        ? 'Load a local model first'
        : status.live.isThisSession
          ? `Resident in VRAM (${status.live.modelName ?? 'slot 0'})`
          : status.live.cachedTokens
            ? `Slot 0 holds ${k(status.live.cachedTokens)} tok`
            : 'Not warmed for this chat yet'

  const diskValue = !status
    ? '—'
    : status.saved
      ? formatBytes(status.saved.sizeBytes)
      : 'Not saved'

  const reusable = status?.saved?.reusableTokens ?? null
  const restoreWorth =
    status?.saved && reusable !== null && status.saved.tokens
      ? `Restores ${k(reusable)} of ${k(status.saved.tokens)} tokens${status.saved.cut ? ', cutting the rest' : ''}`
      : null

  const diskSub = !status
    ? undefined
    : status.saved
      ? `${status.saved.tokens !== null ? `${k(status.saved.tokens)} tok · ` : ''}${formatRelative(status.saved.savedAt)}${restoreWorth ? ` · ${restoreWorth.toLowerCase()}` : ''}`
      : status.autoSave
        ? 'Auto-saves when switching chats'
        : 'Manual save only'

  const hitsValue = !status || status.stats.turnsMeasured === 0
    ? 'No turns'
    : `${status.stats.cacheHits}/${status.stats.turnsMeasured} hits`

  const hitsSub = !status || status.stats.turnsMeasured === 0
    ? 'Send a reply to measure'
    : `${status.stats.hitRate ?? 0}% reused · ${k(status.stats.totalReusedTokens)} cached / ${k(status.stats.totalEvaluatedTokens)} read`

  const frozenValue = !status
    ? '—'
    : `~${k(status.frozen.totalFrozenTokens)} tok`

  const frozenSub = !status
    ? undefined
    : status.frozen.frozen
      ? status.stats.secondsSaved
        ? `Saved ${status.stats.secondsSaved}s of reading so far`
        : `~${k(status.frozen.systemTokens)} sys + ~${k(status.frozen.toolTokens)} tools`
      : 'Freezes on first message'

  return (
    <Modal open title="Context & cache" onClose={onClose}>
      <div className="flex max-h-[72vh] flex-col gap-4 overflow-y-auto pr-1 font-ui text-[12px]">
        {usage && (
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between">
              <span className="text-dim">Context window</span>
              <span className={tone(usage.used / usage.size, ctx)}>
                {usage.used.toLocaleString()} / {usage.size.toLocaleString()} tokens ({Math.round((usage.used / usage.size) * 100)}%)
              </span>
            </div>
            <Bar usage={usage} height="h-2" />
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
              <span><span className="text-tint-purple">■</span> frozen prompt + tools {k(usage.fixed)}</span>
              <span><span className="text-accent">■</span> history {k(usage.history)}</span>
              <span><span className="text-secondary-ink">■</span> last turn {k(usage.turn)}</span>
            </div>
            <div className="text-[11px] text-dim">
              Old tool output trims above {Math.round(ctx.trimAt * 100)}% (last {ctx.keepTurns} turns kept); summary {ctx.autoSummary ? 'runs' : 'offered'} above{' '}
              {Math.round(ctx.summaryAt * 100)}%.{summaries ? ` ${summaries} summar${summaries > 1 ? 'ies' : 'y'} so far.` : ''}
            </div>
          </div>
        )}

        {sessionId && status && (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] caps-14 text-accent-soft">Cache state</span>
              {CACHE_LABEL.get(cacheState) && (
                <StatusBadge tone="busy">{CACHE_LABEL.get(cacheState)}</StatusBadge>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <StatTile
                label="Live VRAM"
                value={vramValue}
                sub={vramSub}
                badge={status.live.isThisSession ? { label: 'Ready', tone: 'ok' } : undefined}
              />
              <StatTile
                label="Disk cache"
                value={diskValue}
                sub={diskSub}
                badge={savedMatch}
              />
              <StatTile
                label="Cache hits"
                value={hitsValue}
                sub={hitsSub}
                badge={status.stats.hitRate !== null ? { label: `${status.stats.hitRate}%`, tone: status.stats.hitRate >= 70 ? 'ok' : status.stats.hitRate >= 30 ? 'warn' : 'idle' } : undefined}
              />
              <StatTile
                label="Frozen prefix"
                value={frozenValue}
                sub={frozenSub}
                badge={status.frozen.drifted ? { label: 'Drifted', tone: 'warn' } : status.frozen.frozen ? { label: 'Locked', tone: 'ok' } : undefined}
              />
            </div>

            <div className="border border-line/35 tone-panel-40 px-2.5 py-2 text-[11px] text-dim">
              {status.frozen.frozen ? (
                <span>
                  <strong className="text-ink">Prompt freezing:</strong> ~{status.frozen.systemTokens.toLocaleString()} instruction tokens + ~{status.frozen.toolTokens.toLocaleString()} tool tokens ({status.frozen.toolCount} tool{status.frozen.toolCount === 1 ? '' : 's'}) were locked {status.frozen.builtAt ? formatRelative(status.frozen.builtAt) : 'at chat start'} so every reply reuses that prefix instead of re-reading ~{status.frozen.totalFrozenTokens.toLocaleString()} tokens.
                  {status.stats.secondsSaved && status.stats.readTokensPerSecond
                    ? ` Reusing ${status.stats.totalReusedTokens.toLocaleString()} tokens across this chat has saved ${status.stats.secondsSaved}s, at the ${status.stats.readTokensPerSecond.toLocaleString()} tokens a second this chat's own turns measured.`
                    : ''}
                  {status.frozen.drifted ? ' Instructions or tools changed since freezing — use Refresh in the top banner to re-freeze.' : ''}
                </span>
              ) : (
                <span>
                  <strong className="text-ink">Prompt freezing:</strong> ~{status.frozen.totalFrozenTokens.toLocaleString()} tokens (~{status.frozen.systemTokens.toLocaleString()} instructions + ~{status.frozen.toolTokens.toLocaleString()} across {status.frozen.toolCount} tools) will freeze on the first reply or when you warm the cache below.
                </span>
              )}
            </div>

            {(sessionMeta?.scene?.worldId || sessionMeta?.scene?.stagePlaceRef) && (
              <div className="flex flex-col gap-2 border border-line/35 tone-panel-40 px-2.5 py-2 text-[11px] text-dim">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong className="text-ink">World Pulse &amp; Place Stage:</strong>{' '}
                    {isGameplayScene(sessionMeta.scene)
                      ? `Live World · Cursor #${sessionMeta.scene.lastBeatSeq ?? 0} · Scope: ${cleanWorldPulseConfig(globalPulse).scope} (KV-cache-safe turn delta)`
                      : `Standalone Scene Dressing (${sessionMeta.scene.stagePlaceRef}) — no world gates or save mutations`}
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => setPulseEditorOpen((v) => !v)}>
                    {pulseEditorOpen ? 'Hide Templates' : 'Edit Templates'}
                  </Button>
                </div>
                {pulseEditorOpen && (
                  <WorldPulseConfigPanel
                    title="Global World Pulse Templates"
                    value={cleanWorldPulseConfig(globalPulse)}
                    onChange={(next) => {
                      void updateSettings({ worldPulse: next }).catch(failed('Could not save World Pulse templates'))
                    }}
                  />
                )}
              </div>
            )}

            {!status.isRemote && (
              <div className="flex flex-col gap-1.5 border border-line/35 tone-panel-40 px-2.5 py-2 text-[11px] text-dim">
                <span>
                  <strong className="text-ink">This model:</strong> {MODEL_CLASS.get(status.modelClass)}
                  {status.branchCost !== null
                    ? status.modelClass === 'trimmable'
                      ? ` Rewinding or writing a reply again reads about ${k(status.branchCost)} tokens.`
                      : ` Rewinding or writing a reply again can cost up to ${k(status.branchCost)} tokens of reading.`
                    : ''}
                </span>
                {status.live.cacheRamMb > 0 && (
                  <span>
                    <strong className="text-ink">RAM tier:</strong> llama-server keeps up to {status.live.cacheRamMb.toLocaleString()} MB of prompt cache in RAM during this session. On a fresh start or model reload, saved cache files restore immediately; when returning to a chat already seen this run, RAM is checked first.
                  </span>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink">Save this chat's cache</span>
                  <Segmented
                    value={status.saveMode}
                    options={[
                      { value: 'manual', label: 'Manual' },
                      { value: 'leave', label: 'On leaving' },
                      { value: 'reply', label: 'Each reply' }
                    ]}
                    onChange={(v) => void engine('contextPrefs.set', { saveMode: v as CacheSaveMode }).then(refreshStatus).catch(failed('Could not change the save mode'))}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink">When forking a cached chat</span>
                  <Segmented
                    value={forkCacheMode}
                    options={[
                      { value: 'ask', label: 'Ask' },
                      { value: 'reuse', label: 'Reuse' },
                      { value: 'copy', label: 'Copy' }
                    ]}
                    onChange={(v) => {
                      const next = v as 'ask' | 'reuse' | 'copy'
                      setForkCacheMode(next)
                      void engine('contextPrefs.set', { forkCacheMode: next }).catch(failed('Could not change the fork cache preference'))
                    }}
                  />
                </div>
              </div>
            )}

            {(saveJob ?? status.save) && <SaveJobRow job={(saveJob ?? status.save) as CacheSaveJob} sessionId={sessionId as string} />}

            {cacheState === 'restoring' && (
              <div className="flex flex-col gap-1.5 border border-line/35 tone-panel-40 px-2.5 py-2 text-[11px]">
                <span className="text-ink">Reading the saved cache back into the model</span>
                {restoreTotal !== null && restoreTotal > 0 && (
                  <>
                    <SegmentBar value={Math.min(1, (restored ?? 0) / restoreTotal)} />
                    <div className="text-dim">
                      {formatBytes(restored ?? 0)} of {formatBytes(restoreTotal)}
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {!status.isRemote && (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Flame />}
                    disabled={controlsDisabled || !canLocal}
                    onClick={() => {
                      setActionBusy('warm')
                      void engine('sessions.warmCache', { id: sessionId, save: false })
                        .then((r) => {
                          toast.success(
                            'KV cache built in VRAM',
                            `${r.cachedTokens.toLocaleString()} reused, ${r.evaluatedTokens.toLocaleString()} newly cached.`
                          )
                          refreshStatus()
                        })
                        .catch(failed('Could not warm cache'))
                        .finally(() => setActionBusy(null))
                    }}
                  >
                    {actionBusy === 'warm' || cacheState === 'warming' ? 'Warming…' : status.live.isThisSession ? 'Refresh VRAM cache' : 'Build cache'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<HardDriveDownload />}
                    disabled={controlsDisabled || !canLocal}
                    onClick={() => {
                      setActionBusy('save')
                      void engine('sessions.saveCache', { id: sessionId })
                        .then((res) => {
                          if (res.ok) {
                            toast.success(
                              'Cache saved to disk',
                              `${formatBytes(res.sizeBytes)}${res.tokens !== null ? ` (${res.tokens.toLocaleString()} tok)` : ''} · ${status.encrypted ? 'Encrypted with vault' : 'Unencrypted'}`
                            )
                          } else {
                            toast.info('Nothing saved', 'Load a local model and try again.')
                          }
                          refreshStatus()
                        })
                        .catch(failed('Could not save cache'))
                        .finally(() => setActionBusy(null))
                    }}
                  >
                    {actionBusy === 'save' || cacheState === 'saving' ? 'Saving…' : status.saved ? 'Update disk cache' : 'Save cache to disk'}
                  </Button>
                  {canRestore && (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<HardDriveUpload />}
                      disabled={controlsDisabled}
                      onClick={() => {
                        setActionBusy('restore')
                        void engine('sessions.restoreCache', { id: sessionId })
                          .then((res) => {
                            if (res.ok) {
                              toast.success('Cache restored to VRAM', `${res.tokens !== null ? `${res.tokens.toLocaleString()} tokens` : 'State'} loaded (${res.match} match).`)
                            } else {
                              toast.info('Could not restore cache', 'No matching cache found on disk.')
                            }
                            refreshStatus()
                          })
                          .catch(failed('Could not restore cache'))
                          .finally(() => setActionBusy(null))
                      }}
                    >
                      {actionBusy === 'restore' || cacheState === 'restoring' ? 'Restoring…' : restoreWorth ?? 'Restore to VRAM'}
                    </Button>
                  )}
                  {status.saved && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Trash2 />}
                      disabled={controlsDisabled}
                      onClick={() => {
                        setActionBusy('delete')
                        void engine('cache.delete', { sessionId })
                          .then((ok) => {
                            if (ok) toast.success('Saved cache deleted', 'Removed disk cache for this chat.')
                            refreshStatus()
                          })
                          .catch(failed('Could not delete cache'))
                          .finally(() => setActionBusy(null))
                      }}
                    >
                      Delete disk cache
                    </Button>
                  )}
                  {status.live.loaded && status.live.cachedTokens !== null && status.live.cachedTokens > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={controlsDisabled}
                      onClick={() => {
                        setActionBusy('clearLive')
                        void engine('cache.clearLive')
                          .then((ok) => {
                            if (ok) toast.success('Live VRAM cleared', 'Slot 0 cache erased.')
                            refreshStatus()
                          })
                          .catch(failed('Could not clear VRAM slot'))
                          .finally(() => setActionBusy(null))
                      }}
                    >
                      Clear VRAM
                    </Button>
                  )}
                </>
              )}
              <Button
                size="sm"
                variant="secondary"
                icon={<Layers />}
                disabled={busy}
                onClick={() => {
                  onClose()
                  void compact(sessionId).catch(failed('Could not summarise'))
                }}
              >
                Compact now
              </Button>
            </div>

            {!status.isRemote && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/25 pt-2 text-[11px] text-dim">
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  {status.encrypted ? <Lock className="h-3 w-3 shrink-0 text-ok" /> : <LockOpen className="h-3 w-3 shrink-0 text-faint" />}
                  <span className="truncate font-mono text-[10.5px]" title={status.storageDir}>
                    {status.storageDir}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<FolderOpen />}
                  onClick={() => void main('folder.open', { path: status.storageDir }).catch(failed('Could not open cache folder'))}
                >
                  Open folder
                </Button>
              </div>
            )}
          </div>
        )}

        <div>
          <div className="mb-1 text-[10.5px] caps-14 text-accent-soft">Model & runtime cache</div>
          {facts === undefined ? (
            <span className="text-dim">Loading…</span>
          ) : facts === null ? (
            <span className="text-dim">No local model loaded.</span>
          ) : (
            <div className="grid grid-cols-[170px_1fr] gap-y-0.5 text-[11.5px]">
              <span className="text-faint">Runner</span>
              <span className="text-ink/90">{facts.wrapper}{facts.server?.tag ? ` (${facts.server.tag})` : ''}</span>
              <span className="text-faint">Context</span>
              <span className="text-ink/90">
                {facts.contextSize.toLocaleString()} (trained on {facts.trainContextSize.toLocaleString()})
              </span>
              {status && !status.isRemote && (
                <>
                  <span className="text-faint">Prompt cache</span>
                  <span className="text-ink/90">
                    {status.live.promptCacheEnabled ? 'On' : 'Off'}
                    {status.live.cacheRamMb > 0 ? ` · ${status.live.cacheRamMb.toLocaleString()} MiB RAM cache` : status.live.cacheRamMb < 0 ? ' · unlimited RAM cache' : ' · RAM cache off'}
                    {status.live.cacheReuseTokens > 0 ? ` · reuse ≥${status.live.cacheReuseTokens} tok` : ''}
                  </span>
                </>
              )}
              <span className="text-faint">Auto-save on switch</span>
              <span className="text-ink/90">{status?.autoSave ? 'On (configurable in Settings › Memory and context)' : 'Off (manual saves still restore automatically)'}</span>
            </div>
          )}
        </div>

        <div>
          <div className="mb-1 text-[10.5px] caps-14 text-accent-soft">Turns (real server cache hits)</div>
          {turns.length === 0 ? (
            <span className="text-dim">No measured turns in this chat yet.</span>
          ) : (
            <table className="w-full text-left">
              <thead className="text-[10px] caps-5 text-faint">
                <tr>
                  <th className="py-1 pr-2">#</th>
                  <th className="pr-2">Prompt</th>
                  <th className="pr-2">Reused</th>
                  <th className="pr-2">Read</th>
                  <th className="pr-2">Saved</th>
                  <th className="pr-2">First token</th>
                  <th className="pr-2">Out</th>
                  <th>Speed</th>
                </tr>
              </thead>
              <tbody>
                {turns.map((m, i) => {
                  const st = m.stats!
                  const reusedPct = st.promptTokens ? Math.round((st.reusedTokens / st.promptTokens) * 100) : 0
                  return (
                    <tr key={m.id} className="border-t border-line/20 text-ink/90">
                      <td className="py-1 pr-2 text-faint">{i + 1}</td>
                      <td className="pr-2">{k(st.promptTokens)}</td>
                      <td className={cn('pr-2', reusedPct >= 75 ? 'text-ok' : reusedPct >= 30 ? 'text-accent' : 'text-alert')} title={`${st.reusedTokens.toLocaleString()} tokens reused${st.reuseFrom ? ` ${REUSE_FROM.get(st.reuseFrom) ?? ''}` : ' from cache'}${st.cacheReason ? ` · ${st.cacheReason}` : ''}`}>
                        {reusedPct}% ({k(st.reusedTokens)})
                        {st.reuseFrom && st.reuseFrom !== 'live' ? <span className="text-faint"> {st.reuseFrom === 'ram' ? '· RAM' : '· restored'}</span> : null}
                      </td>
                      <td className="pr-2">{k(st.evaluatedTokens)}</td>
                      <td className="pr-2 text-dim" title="Reused tokens divided by this turn's own reading speed">
                        {st.promptPerSecond ? `${Math.round((st.reusedTokens / st.promptPerSecond) * 10) / 10}s` : '—'}
                      </td>
                      <td className="pr-2">{seconds(st.ttftMs)}</td>
                      <td className="pr-2">{k(st.outputTokens)}</td>
                      <td>{st.tokensPerSecond !== null ? `${st.tokensPerSecond} t/s` : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </Modal>
  )
}

export function ContextMeter({ compact = false }: { compact?: boolean }) {
  const conv = useConversation()
  const activeId = conv.sessionId
  const usage = useSessions((s) => (activeId ? (s.usage[activeId] ?? null) : draftOf(s, conv.key).usage))
  const loaded = useModels((s) => s.host.status === 'ready')
  const [open, setOpen] = useState(false)
  const ctx = useContextSettings()
  const { phase: cacheState, save: saveJob, restored, restoreTotal } = useCacheState(activeId)
  // Only the part that holds the model's slot delays a reply, so that is the only save worth flagging here.
  const holdingSlot = saveJob && (saveJob.phase === 'waiting' || saveJob.phase === 'server-writing') ? saveJob : null
  const cacheLabel = holdingSlot ? 'saving' : CACHE_LABEL.get(cacheState)
  const fraction = usage ? usage.used / usage.size : 0
  const body = usage
    ? `${usage.used.toLocaleString()} of ${usage.size.toLocaleString()} tokens. Frozen prompt + tools ${k(usage.fixed)}, history ${k(usage.history)}, last turn ${k(usage.turn)}. Click to inspect & manage cache.`
    : loaded
      ? 'Not measured yet. Click to inspect & manage cache.'
      : 'No model loaded, so nothing to measure yet.'
  return (
    <>
      <Tooltip
        title="Context & cache"
        side="bottom"
        body={holdingSlot ? `Saving ${holdingSlot.sessionTitle || 'this chat'}'s cache… then reading. ${body}` : cacheLabel ? `${cacheLabel} ${body}` : body}
      >
        <button onClick={() => setOpen(true)} className={cn('flex flex-col items-stretch gap-1', compact ? 'w-20' : 'w-28', !loaded && 'opacity-60')}>
          <span className={cn('flex justify-between font-label text-[10px] caps-5 ', cacheLabel ? 'text-accent' : usage ? tone(fraction, ctx) : 'text-dim')}>
            <span className="inline-flex items-center gap-1">
              {cacheLabel && <span className="h-1.5 w-1.5 animate-pulse bg-accent" />}
              <span>{cacheLabel ?? 'ctx'}</span>
            </span>
            <span>{usage ? `${k(usage.used)}/${k(usage.size)}` : '—'}</span>
          </span>
          {usage ? <Bar usage={usage} /> : <div className="h-1.5 w-full bg-ink/[0.06]" />}
        </button>
      </Tooltip>
      {open && <Inspector sessionId={activeId} usage={usage} cacheState={cacheState} saveJob={saveJob} restored={restored} restoreTotal={restoreTotal} onClose={() => setOpen(false)} />}
    </>
  )
}

export function InstructionsBanner() {
  const { sessionId: activeId } = useConversation()
  const changed = useSessions((s) => (activeId ? s.instructionsChanged[activeId] === true : false))
  const running = useSessions((s) => (activeId ? s.running[activeId] === true : false))
  const refresh = useSessions((s) => s.refreshInstructions)
  if (!activeId || !changed) return null
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-accent/40 bg-accent/[0.06] px-3.5 py-1.5 text-[12.5px] text-ink/90">
      <span className="min-w-0 flex-1">The agent's instructions or tools changed since this chat started. This chat keeps the frozen prefix until you refresh, which re-reads the prompt once.</span>
      <Button
        size="sm"
        variant="secondary"
        icon={<RefreshCw />}
        disabled={running}
        onClick={() => void refresh(activeId).catch(failed('Could not refresh'))}
      >
        Refresh
      </Button>
    </div>
  )
}

export function SummaryCard() {
  const { sessionId: activeId } = useConversation()
  const usage = useSessions((s) => (activeId ? (s.usage[activeId] ?? null) : null))
  const running = useSessions((s) => (activeId ? s.running[activeId] === true : false))
  const compacting = useSessions((s) => (activeId ? s.compacting[activeId] === true : false))
  const compact = useSessions((s) => s.compact)
  const ctx = useContextSettings()
  const [dismissed, setDismissed] = useState<Record<string, number>>({})
  if (!activeId) return null
  if (compacting) {
    return (
      <div className="flex shrink-0 items-center gap-3 border-t border-accent/40 bg-accent/[0.06] px-3.5 py-2 text-[12.5px] text-ink/90">
        <span className="h-1.5 w-1.5 animate-pulse bg-accent" />
        <span className="min-w-0 flex-1">Summarising the oldest turns for the model…</span>
        <Button size="sm" variant="ghost" icon={<Square />} onClick={() => void engine('sessions.abort', { id: activeId }).catch(failed('Could not stop it'))}>
          Stop
        </Button>
      </div>
    )
  }
  if (!usage || running || ctx.autoSummary) return null
  const fraction = usage.used / usage.size
  const hiddenAt = dismissed[activeId]
  if (fraction < ctx.summaryAt || (hiddenAt !== undefined && fraction < hiddenAt + 0.05)) return null
  return (
    <div className="flex shrink-0 items-center gap-3 border-t border-alert/40 bg-alert/[0.06] px-3.5 py-2 text-[12.5px] text-ink/90">
      <span className="min-w-0 flex-1">
        Context is {Math.round(fraction * 100)}% full. Summarise the oldest turns? The model gets a summary instead; the chat here keeps everything.
      </span>
      <Button size="sm" variant="ghost" onClick={() => setDismissed({ ...dismissed, [activeId]: fraction })}>
        Not now
      </Button>
      <Button size="sm" variant="secondary" icon={<Layers />} onClick={() => void compact(activeId).catch(failed('Could not summarise'))}>
        Summarise
      </Button>
    </div>
  )
}
