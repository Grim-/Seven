import { useCallback, useEffect, useMemo, useState } from 'react'
import { Copy, ExternalLink, Flame, FolderOpen, HardDriveDownload, HardDriveUpload, Lock, LockOpen, MapPin, Play, Search, Sparkles, Target, Trash2, User, Users } from 'lucide-react'
import { sessionAgentSheets, sessionPlayerSheet, type CachePhase, type CharacterSheet, type SavedCacheMatch, type SessionCacheStatus } from '@shared/types'
import type { WorldMeta } from '@shared/world'
import { stripRef } from '@shared/ids'
import { Button, EmptyState, Eyebrow, Input, Meter, Select, StatusBadge, openMenu, type Tone } from '../ui'
import { useWorldPlayer } from '../play/useWorldPlayer'
import { useUserPlayer } from '../chat/useChatPlayer'
import { useSheetWorld } from '../worlds/useSheetWorld'
import { OutcomeChoices } from '../worldEvents/OutcomeChoices'
import { openMetaScene } from '../worldEvents/useMetaScene'
import { useWorldEvents } from '../worldEvents/useWorldEvents'
import { AssetMedia } from '../pictures/AssetMedia'
import { SheetPortrait } from '../data/SheetPortrait'
import { engine, on } from '../../lib/ipc'
import { formatBytes, formatRelative } from '../../lib/format'
import { copyText, failed } from '../../lib/notify'
import { onLibraryChange, openEntry, showInData } from '../../lib/library'
import { useOptionalConversation } from '../../lib/conversation'
import { useSessions } from '../../store/sessions'
import { useModels } from '../../store/models'
import { useAgents } from '../../store/agents'
import { useData } from '../../store/data'
import { useImageHost } from '../../store/image'
import { toast } from '../../store/toasts'
import { noteFailure } from '../../store/problems'
import { cn } from '../../lib/cn'

const CACHE_LABEL = new Map<CachePhase, string>([
  ['building', 'Building cache…'],
  ['warming', 'Warming cache…'],
  ['saving', 'Saving cache…'],
  ['restoring', 'Restoring cache…']
])

const GLANCE_MATCH = new Map<SavedCacheMatch, { label: string; tone: Tone }>([
  ['exact', { label: 'Exact', tone: 'ok' }],
  ['prefix', { label: 'Prefix', tone: 'ok' }],
  ['model-mismatch', { label: 'Other model', tone: 'warn' }],
  ['stale', { label: 'Outdated', tone: 'warn' }],
  ['none', { label: 'None', tone: 'idle' }]
])

function fmtTok(n: number): string {
  return n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n)
}

/** Live prompt/KV cache status, disk cache size, hit rate, frozen-prompt savings, and manual warm/save/restore. */
export function ModelCacheGlance() {
  const sessionId = useOptionalConversation()?.sessionId ?? null
  const usage = useSessions((s) => (sessionId ? (s.usage[sessionId] ?? null) : null))
  const busy = useSessions((s) => (sessionId ? s.running[sessionId] === true || s.compacting[sessionId] === true : false))
  const loaded = useModels((s) => s.host.status === 'ready')
  const [cacheState, setCacheState] = useState<CachePhase>('idle')
  const [status, setStatus] = useState<SessionCacheStatus | null>(null)
  const [working, setWorking] = useState<'warm' | 'save' | 'restore' | null>(null)

  const refresh = useCallback(() => {
    if (!sessionId) {
      setStatus(null)
      return
    }
    void engine('sessions.cacheStatus', { id: sessionId })
      .then(setStatus)
      .catch(noteFailure('cache', 'Could not read context cache status'))
  }, [sessionId])

  useEffect(() => {
    setCacheState('idle')
    refresh()
    if (!sessionId) return
    const offState = on('cache.state', (e) => {
      if (e.sessionId !== null && e.sessionId !== sessionId) return
      if (e.phase !== null) setCacheState(e.phase)
      else refresh()
    })
    const offFinish = on('turn.finish', (e) => {
      if (e.sessionId === sessionId) refresh()
    })
    return () => {
      offState()
      offFinish()
    }
  }, [sessionId, refresh])

  if (!sessionId) {
    return <EmptyState title="No active chat">Open a chat to inspect, warm, and save its model cache.</EmptyState>
  }

  const label = CACHE_LABEL.get(cacheState)
  const usedFraction = usage && usage.size > 0 ? usage.used / usage.size : null
  const canLocal = Boolean(loaded && status && !status.isRemote)
  const disabled = busy || working !== null || cacheState !== 'idle' || !canLocal
  const savedMatch = status?.saved?.match ? GLANCE_MATCH.get(status.saved.match) : undefined
  const canRestore = Boolean(canLocal && status?.saved && (status.saved.match === 'exact' || status.saved.match === 'prefix') && !status.live.isThisSession)

  return (
    <div className="flex h-full flex-col gap-2 overflow-y-auto font-ui text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-ink/90">
          <span className={cn('h-1.5 w-1.5 shrink-0', label ? 'animate-pulse bg-accent' : status?.live.isThisSession ? 'bg-ok' : loaded ? 'bg-secondary' : 'bg-faint')} />
          <span className="truncate">
            {label ?? (status?.isRemote ? 'Remote prefix cache' : status?.live.isThisSession ? `In VRAM${status.live.cachedTokens ? ` · ${fmtTok(status.live.cachedTokens)} tok` : ''}` : loaded ? 'Cold in VRAM' : 'No model loaded')}
          </span>
        </span>
        {status && status.stats.hitRate !== null && (
          <StatusBadge tone={status.stats.hitRate >= 70 ? 'ok' : status.stats.hitRate >= 30 ? 'warn' : 'idle'}>
            {status.stats.hitRate}% reused
          </StatusBadge>
        )}
      </div>

      {usage && (
        <Meter
          label="Context"
          value={usedFraction}
          text={`${usage.used.toLocaleString()} / ${usage.size.toLocaleString()}`}
        />
      )}

      {status && (
        <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
          <div className="border border-line/35 tone-well-35 px-2 py-1">
            <div className="flex items-center justify-between gap-1 text-faint">
              <span className="caps-5">Disk</span>
              {savedMatch && <StatusBadge tone={savedMatch.tone}>{savedMatch.label}</StatusBadge>}
            </div>
            <div className="truncate font-data text-[11.5px] text-ink">
              {status.saved ? formatBytes(status.saved.sizeBytes) : 'Not saved'}
            </div>
            {status.saved && <div className="truncate text-dim">{formatRelative(status.saved.savedAt)}</div>}
          </div>
          <div className="border border-line/35 tone-well-35 px-2 py-1">
            <div className="text-faint caps-5">Hits & frozen</div>
            <div className="truncate font-data text-[11.5px] text-ink">
              {status.stats.turnsMeasured > 0 ? `${status.stats.cacheHits}/${status.stats.turnsMeasured} hits` : `~${fmtTok(status.frozen.totalFrozenTokens)} frozen`}
            </div>
            <div className="truncate text-dim">
              {status.stats.secondsSaved ? `Saved ${status.stats.secondsSaved}s reading` : `~${fmtTok(status.frozen.totalFrozenTokens)} tok prefix`}
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center gap-1.5 text-dim">
        {status?.encrypted ? <Lock className="h-3 w-3 shrink-0 text-ok" /> : <LockOpen className="h-3 w-3 shrink-0 text-faint" />}
        <span className="truncate" title={status?.storageDir}>
          {status?.encrypted ? 'Vault encrypted' : 'Unencrypted'} · {status?.autoSave ? 'Auto-save on' : 'Manual save'}
        </span>
      </div>

      {!status?.isRemote && (
        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
          <Button
            size="sm"
            variant="secondary"
            icon={<Flame />}
            disabled={disabled}
            onClick={() => {
              setWorking('warm')
              void engine('sessions.warmCache', { id: sessionId, save: false })
                .then((r) => {
                  toast.success('Cache warmed', `${r.cachedTokens.toLocaleString()} reused, ${r.evaluatedTokens.toLocaleString()} cached.`)
                  refresh()
                })
                .catch(failed('Could not warm cache'))
                .finally(() => setWorking(null))
            }}
          >
            {working === 'warm' || cacheState === 'warming' ? 'Warming…' : 'Warm'}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={<HardDriveDownload />}
            disabled={disabled}
            onClick={() => {
              setWorking('save')
              void engine('sessions.saveCache', { id: sessionId })
                .then((res) => {
                  if (res.ok) toast.success('Cache saved to disk', `${formatBytes(res.sizeBytes)} written.`)
                  else toast.info('Nothing saved', 'Load a local model first.')
                  refresh()
                })
                .catch(failed('Could not save cache'))
                .finally(() => setWorking(null))
            }}
          >
            {working === 'save' || cacheState === 'saving' ? 'Saving…' : 'Save'}
          </Button>
          {canRestore && (
            <Button
              size="sm"
              variant="secondary"
              icon={<HardDriveUpload />}
              disabled={disabled}
              onClick={() => {
                setWorking('restore')
                void engine('sessions.restoreCache', { id: sessionId })
                  .then((res) => {
                    if (res.ok) toast.success('Cache restored', `Loaded into VRAM (${res.match} match).`)
                    refresh()
                  })
                  .catch(failed('Could not restore cache'))
                  .finally(() => setWorking(null))
              }}
            >
              Restore
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

/** Compact image prompt history glance with copy, Files jump, and prompt/image deletion. */
export function ImageHistoryGlance() {
  const history = useImageHost((s) => s.history)
  const refreshHistory = useImageHost((s) => s.refreshHistory)
  const removeHistory = useImageHost((s) => s.removeHistory)
  const assets = useData((s) => s.assets)
  const assetSet = useMemo(() => new Set(assets.map((a) => a.id)), [assets])
  const [query, setQuery] = useState('')

  useEffect(() => {
    void refreshHistory().catch(noteFailure('image', 'Could not load image prompt history'))
  }, [refreshHistory])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    const base = q
      ? history.filter((e) => `${e.prompt} ${e.modelName} ${e.contextTitle ?? ''}`.toLowerCase().includes(q))
      : history
    return base.slice(0, 12)
  }, [history, query])

  if (history.length === 0) {
    return <EmptyState title="No saved prompts">Generated images and their prompts appear here.</EmptyState>
  }

  return (
    <div className="flex h-full flex-col gap-2 overflow-hidden">
      <div className="relative shrink-0">
        <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-faint" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter image prompts…"
          className="h-7 pl-7 text-[11.5px]"
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
        {shown.map((entry) => {
          const exists = assetSet.has(entry.assetId)
          return (
            <div key={entry.id} className="flex items-start gap-2 border border-line/50 tone-well-35 p-1.5">
              <div className="h-11 w-11 shrink-0 overflow-hidden border border-line/50 tone-panel-60">
                {exists ? (
                  <AssetMedia id={entry.assetId} className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center font-ui text-[9px] text-faint">Missing</span>
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-center gap-1.5 font-ui text-[10px] text-faint">
                  <span className="truncate text-dim">{entry.modelName}</span>
                  <span>· {entry.width}×{entry.height}</span>
                  <span className="ml-auto shrink-0">{formatRelative(entry.createdAt)}</span>
                </div>
                <p className="line-clamp-2 text-[11.5px] leading-snug text-ink/90">{entry.prompt}</p>
                <div className="flex items-center gap-1">
                  <Button size="sm" variant="ghost" icon={<Copy />} onClick={() => void copyText(entry.prompt, 'Prompt copied')}>
                    Copy
                  </Button>
                  {exists && (
                    <Button size="sm" variant="ghost" icon={<FolderOpen />} onClick={() => showInData({ kind: 'asset', id: entry.assetId })}>
                      Files
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 />}
                    className="ml-auto"
                    title="Delete prompt"
                    onClick={(e) => {
                      if (!exists) return void removeHistory(entry.id, false)
                      openMenu(e, 'Delete prompt', [
                        { label: 'Remove prompt only', icon: <Trash2 />, onSelect: () => void removeHistory(entry.id, false) },
                        { label: 'Delete prompt & image', icon: <Trash2 />, danger: true, onSelect: () => void removeHistory(entry.id, true) }
                      ])
                    }}
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Live present-state glance ('where I am right now and who I am') for active chat/scene characters. */
export function CharacterStateGlance() {
  const conv = useOptionalConversation()
  const sessionId = conv?.sessionId ?? null
  const convKey = conv?.key ?? ''
  const session = useSessions((s) => (sessionId ? (s.list.find((x) => x.id === sessionId) ?? null) : null))
  const draftAgentId = useSessions((s) => s.drafts[convKey]?.agentId ?? null)
  const agents = useAgents((s) => s.list)
  const agentId = session?.agentId ?? draftAgentId
  const agent = useMemo(() => agents.find((a) => a.id === agentId) ?? null, [agents, agentId])

  const agentWorld = useSheetWorld(agent?.sheet)
  const worldPlayer = useWorldPlayer(session?.scene?.worldId ?? agentWorld ?? null)
  const userPlayer = useUserPlayer()
  const playerId = sessionPlayerSheet(agent, session?.scene, worldPlayer, userPlayer)
  const agentSheetIds = useMemo(() => (agent ? sessionAgentSheets(agent, session?.scene) : []), [agent, session?.scene])

  const sheetRefs = useMemo(() => {
    const fromScene = (session?.scene?.characters ?? [])
      .map((c) => stripRef(c).replace(/^sheet:/i, '').trim())
      .filter(Boolean)
    return [...new Set([...(playerId ? [playerId] : []), ...agentSheetIds, ...fromScene])]
  }, [playerId, agentSheetIds, session?.scene?.characters])

  const [sheets, setSheets] = useState<CharacterSheet[]>([])
  useEffect(() => {
    if (!sheetRefs.length) {
      setSheets([])
      return
    }
    let alive = true
    const load = () => {
      void Promise.all(
        sheetRefs.map((id) =>
          engine('sheets.get', { id }).catch((err) => {
            noteFailure('sheets', 'Could not load active character sheet')(err)
            return null
          })
        )
      ).then((rows) => {
        if (alive) setSheets(rows.filter((x): x is CharacterSheet => x !== null))
      })
    }
    load()
    return onLibraryChange(load)
  }, [sheetRefs])

  if (!sheetRefs.length) {
    return <EmptyState title="No active character">Choose your player character or assign a character to this agent or scene to track their live state here.</EmptyState>
  }

  return (
    <div className="flex h-full flex-col gap-2 overflow-y-auto">
      {sheets.map((s) => {
        const openThreads = s.story.threads.filter((t) => !t.done).length
        const isPlayer = s.id === playerId
        const isAgent = agentSheetIds.includes(s.id)
        const roleTag = isPlayer ? 'You' : isAgent ? 'Agent' : 'Scene'
        return (
          <div key={s.id} className="flex flex-col gap-1.5 border border-line/50 tone-well-35 p-2.5">
            <div className="flex items-center gap-2">
              <SheetPortrait image={s.image} className="h-7 w-7 shrink-0" />
              <span className="min-w-0 flex-1 truncate font-display text-[13px] font-semibold text-ink">{s.title}</span>
              <StatusBadge tone={isPlayer ? 'ok' : 'idle'}>{roleTag}</StatusBadge>
              <Button size="sm" variant="ghost" icon={<ExternalLink />} onClick={() => openEntry('sheet', s.id)} title="Open character sheet" />
            </div>
            <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 text-[11.5px]">
              <span className="inline-flex items-center gap-1 text-faint"><MapPin className="h-3 w-3" /> Where</span>
              <span className="truncate text-ink/90">{s.story.where || 'Not set'}</span>
              <span className="inline-flex items-center gap-1 text-faint"><User className="h-3 w-3" /> Doing</span>
              <span className="truncate text-ink/90">{s.story.doing || '—'}</span>
              <span className="inline-flex items-center gap-1 text-faint"><Target className="h-3 w-3" /> Goal</span>
              <span className="truncate text-ink/90">{s.story.goal || '—'}</span>
              <span className="inline-flex items-center gap-1 text-faint"><Sparkles className="h-3 w-3" /> Mood</span>
              <span className="truncate text-ink/90">{s.story.mood || '—'}</span>
            </div>
            {openThreads > 0 && (
              <Eyebrow className="pt-0.5 text-accent-soft">{openThreads} open thread{openThreads === 1 ? '' : 's'}</Eyebrow>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** Meta narrative events glance: activate, open Round Table, or resolve outcomes directly. */
export function WorldEventsGlance() {
  const sessionId = useOptionalConversation()?.sessionId ?? null
  const sceneWorld = useSessions((s) => (sessionId ? (s.list.find((x) => x.id === sessionId)?.scene?.worldId ?? null) : null))
  const [worlds, setWorlds] = useState<WorldMeta[]>([])
  const [pickedWorld, setPickedWorld] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    const load = () => void engine('worlds.list').then(setWorlds).catch(failed('Could not load worlds'))
    load()
    return on('worlds.changed', load)
  }, [])

  const effectiveWorld = sceneWorld ?? (pickedWorld || worlds[0]?.id || null)
  const events = useWorldEvents(effectiveWorld)

  if (!effectiveWorld) {
    return <EmptyState title="No world">Create a world to track and resolve meta narrative events here.</EmptyState>
  }

  const ordered = [...events].sort((a, b) => {
    const rank = (s: string) => (s === 'active' ? 0 : s === 'dormant' ? 1 : 2)
    return rank(a.status) - rank(b.status) || a.title.localeCompare(b.title)
  })

  return (
    <div className="flex h-full flex-col gap-2 overflow-hidden">
      {!sceneWorld && worlds.length > 0 && (
        <div className="flex shrink-0 items-center justify-between gap-2">
          <Eyebrow>World</Eyebrow>
          <Select
            value={effectiveWorld}
            options={worlds.map((w) => ({ value: w.id, label: w.name }))}
            onChange={setPickedWorld}
            className="h-7 w-40 text-[11px]"
          />
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-0.5">
        {ordered.length === 0 ? (
          <EmptyState title="No world events">Add meta narrative events in this world to run or resolve them here.</EmptyState>
        ) : (
          ordered.map((ev) => (
            <div key={ev.id} className="flex flex-col gap-2 border border-line/50 tone-well-35 p-2.5">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-ui text-[12px] font-semibold text-ink">{ev.title}</span>
                <StatusBadge tone={ev.resolution ? 'ok' : ev.status === 'active' ? 'warn' : 'idle'}>
                  {ev.resolution ? 'Resolved' : ev.status === 'active' ? 'Active' : 'Dormant'}
                </StatusBadge>
              </div>
              {ev.rumours[0]?.text && <p className="line-clamp-2 text-[11.5px] text-dim">{ev.rumours[0].text}</p>}
              <div className="flex flex-wrap items-center gap-1.5">
                {!ev.resolution && ev.status === 'dormant' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Play />}
                    disabled={busyId === ev.id}
                    onClick={() => {
                      setBusyId(ev.id)
                      void engine('worldEvents.setStatus', { id: ev.id, status: 'active', worldId: effectiveWorld })
                        .catch(failed('Could not activate event'))
                        .finally(() => setBusyId(null))
                    }}
                  >
                    Activate
                  </Button>
                )}
                {!ev.resolution && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Users />}
                    onClick={() => void openMetaScene(effectiveWorld, ev.id).catch(failed('Could not open meta-narrative scene'))}
                  >
                    Open in chat
                  </Button>
                )}
              </div>
              {(ev.status === 'active' || ev.resolution) && (
                <OutcomeChoices
                  ev={ev}
                  busy={busyId === ev.id}
                  onResolve={(outcomeId) => {
                    setBusyId(ev.id)
                    void engine('worldEvents.resolve', { id: ev.id, worldId: effectiveWorld, outcomeId })
                      .catch(failed('Could not resolve event'))
                      .finally(() => setBusyId(null))
                  }}
                />
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
