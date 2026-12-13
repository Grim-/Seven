import { useMemo, useState } from 'react'
import { Bookmark, Film, Link2, Play, Sparkles, UserRound, Volume2, X } from 'lucide-react'
import { sessionAgentSheets, type Widget } from '@shared/types'
import { showName } from '@shared/ids'
import { BrowsePick, Button, Input, type BrowseOption } from '../ui'
import { usePlaces } from '../../store/places'
import { useSessions } from '../../store/sessions'
import { useAgents } from '../../store/agents'
import { useData } from '../../store/data'
import { useFocusedConversation } from '../../lib/conversation'
import { openEntry } from '../../lib/library'
import { useSpeech } from '../../lib/speech'
import { useEntryPreview } from '../entries/entryPreview'
import { CharacterAvatar } from '../chat/CharacterAvatar'
import { AgentAvatar } from '../agents/look'
import { firstSpeakerIn } from '../chat/Roleplay'
import { cn } from '../../lib/cn'

interface SpeakingHeadPrefs {
  target: string // 'auto' | 'sheet:<id>' | 'agent:<id>'
}

function lastAssistantSnippet(sessionId: string | null): string {
  if (!sessionId) return ''
  const messages = useSessions.getState().messages[sessionId] ?? []
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role !== 'assistant') continue
    const text = m.parts
      .map((p) => (p.type === 'text' ? p.text : ''))
      .join(' ')
      .replace(/\[[^\]]+\]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    if (text) return text.length > 140 ? `${text.slice(0, 140)}…` : text
  }
  return ''
}

export function SpeakingHeadGlance({ widget }: { widget?: Widget }) {
  const key = `widget.speakingHead.${widget?.id ?? 'default'}`
  const saved = usePlaces((s) => s.places[key] as SpeakingHeadPrefs | undefined)
  const target = saved?.target || 'auto'
  const setTarget = (next: string) => usePlaces.getState().save(key, { target: next || 'auto' })

  const conv = useFocusedConversation()
  const sessionId = conv?.sessionId ?? null
  const sessions = useSessions((s) => s.list)
  const runningMap = useSessions((s) => s.running)
  const messagesBySession = useSessions((s) => s.messages)
  const agents = useAgents((s) => s.list)
  const pages = useData((s) => s.pages)
  const speech = useSpeech()

  const activeSession = sessionId ? sessions.find((s) => s.id === sessionId) : null
  const activeAgent = activeSession
    ? agents.find((a) => a.id === activeSession.agentId) ?? null
    : agents[0] ?? null

  const sheets = useMemo(
    () => pages.filter((p) => p.type === 'sheet' || p.type === 'core:sheet').sort((a, b) => a.title.localeCompare(b.title)),
    [pages]
  )

  const latestText = useMemo(() => {
    if (!sessionId) return ''
    const list = messagesBySession[sessionId] ?? []
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].role === 'assistant') {
        const joined = list[i].parts.map((p) => (p.type === 'text' ? p.text : '')).join('\n').trim()
        if (joined) return joined
      }
    }
    return ''
  }, [sessionId, messagesBySession])

  const detectedSpeakerSheet = useMemo(() => {
    if (!activeAgent) return null
    const roster = sessionAgentSheets(activeAgent, activeSession?.scene)
    const fromText = latestText ? firstSpeakerIn(latestText) : null
    return fromText ?? roster[0] ?? null
  }, [activeAgent, activeSession?.scene, latestText])

  const resolved = useMemo(() => {
    if (target.startsWith('sheet:')) {
      return { kind: 'sheet' as const, id: target.slice(6), agent: null }
    }
    if (target.startsWith('agent:')) {
      const a = agents.find((x) => x.id === target.slice(6)) ?? activeAgent
      return { kind: 'agent' as const, id: a?.id ?? '', agent: a }
    }
    if (detectedSpeakerSheet) {
      return { kind: 'sheet' as const, id: detectedSpeakerSheet, agent: activeAgent }
    }
    return { kind: 'agent' as const, id: activeAgent?.id ?? '', agent: activeAgent }
  }, [target, agents, activeAgent, detectedSpeakerSheet])

  const sheetPreview = useEntryPreview(resolved.kind === 'sheet' && resolved.id ? `@sheet:${resolved.id}` : '')
  const displayName =
    resolved.kind === 'sheet'
      ? sheetPreview && !('missing' in sheetPreview)
        ? showName(sheetPreview.title)
        : showName(resolved.id)
      : resolved.agent?.name ?? 'Speaker'

  const isRunning = Boolean(sessionId && runningMap[sessionId])
  const isSpeaking =
    (isRunning || speech.speaking) &&
    (target === 'auto' ||
      (resolved.kind === 'sheet' && resolved.id === detectedSpeakerSheet) ||
      (resolved.kind === 'agent' && resolved.agent?.id === activeAgent?.id))

  const snippet = useMemo(() => (sessionId ? lastAssistantSnippet(sessionId) : ''), [sessionId, messagesBySession])

  const pickerOptions = useMemo<BrowseOption[]>(() => {
    const out: BrowseOption[] = [
      { value: 'auto', label: 'Auto-follow active speaker', group: 'Dynamic', note: 'Tracks whoever is speaking in chat' }
    ]
    for (const s of sheets) {
      out.push({ value: `sheet:${s.id}`, label: showName(s.title), group: 'Characters' })
    }
    for (const a of agents) {
      out.push({ value: `agent:${a.id}`, label: a.name, group: 'Agents', note: a.description || undefined })
    }
    return out
  }, [sheets, agents])

  return (
    <div className="group/head relative flex h-full min-h-[150px] w-full flex-col items-center justify-center overflow-hidden p-3">
      {/* Hover character switcher */}
      <div className="absolute right-2 top-8 z-20 w-44 opacity-0 transition-opacity group-hover/head:opacity-100 focus-within:opacity-100">
        <BrowsePick
          value={target}
          options={pickerOptions}
          placeholder="Speaker…"
          clearable={false}
          onChange={(v) => v && setTarget(v)}
          className="h-6 text-[10.5px]"
          triggerClassName="min-h-6 tone-panel-90 px-1.5 text-[10.5px]"
          popoverClassName="w-64 p-2"
        />
      </div>

      {/* Expressive portrait */}
      <button
        type="button"
        onClick={() => {
          if (resolved.kind === 'sheet' && resolved.id) openEntry('sheet', resolved.id)
        }}
        title={resolved.kind === 'sheet' ? `Open ${displayName} sheet` : displayName}
        className={cn(
          'relative flex items-center justify-center rounded-full border-2 p-1 transition-all duration-300 cursor-pointer',
          isSpeaking
            ? 'border-accent shadow-[0_0_28px_color-mix(in_srgb,var(--color-accent)_calc(55%*var(--glow)),transparent)] scale-[1.03]'
            : 'border-line/60 hover:border-accent/60'
        )}
      >
        <div className="overflow-hidden rounded-full">
          {resolved.kind === 'sheet' && resolved.id ? (
            <CharacterAvatar sheetId={resolved.id} size={112} />
          ) : resolved.agent ? (
            <AgentAvatar agent={resolved.agent} size={112} sessionId={sessionId} showCharacterOverlay={false} />
          ) : (
            <div className="flex h-28 w-28 items-center justify-center tone-well-60 text-dim">
              <UserRound className="h-10 w-10" />
            </div>
          )}
        </div>
        {isSpeaking && (
          <span className="absolute -bottom-1 right-1 flex h-6 items-center gap-0.5 rounded-full border border-accent bg-panel px-1.5 text-accent shadow-panel">
            <Volume2 className="h-3 w-3 animate-pulse" />
          </span>
        )}
      </button>

      {/* Nameplate + live beat caption */}
      <div className="mt-2.5 flex w-full flex-col items-center gap-1 text-center">
        <div className="flex items-center gap-1.5">
          <span className="truncate font-label text-[11px] font-bold caps-12 text-ink">{displayName}</span>
          {target === 'auto' && <Sparkles className="h-3 w-3 text-accent/80" />}
        </div>
        {snippet && isSpeaking && (
          <p className="line-clamp-2 max-w-[92%] border border-line/40 tone-panel-75 px-2 py-1 text-[11px] leading-snug text-ink/90">
            {snippet}
          </p>
        )}
      </div>
    </div>
  )
}

interface MediaEmbedPrefs {
  url: string
  assetId: string | null
  bookmarks: { label: string; url: string }[]
}

function parseStartSeconds(raw: string | null): number {
  if (!raw) return 0
  if (/^\d+$/.test(raw)) return Number(raw)
  let total = 0
  const h = /(\d+)h/i.exec(raw)
  const m = /(\d+)m/i.exec(raw)
  const s = /(\d+)s/i.exec(raw)
  if (h) total += Number(h[1]) * 3600
  if (m) total += Number(m[1]) * 60
  if (s) total += Number(s[1])
  return total
}

function resolveVideoSource(rawUrl: string): { kind: 'iframe' | 'video'; src: string; label: string } | null {
  const trimmed = rawUrl.trim()
  if (!trimmed) return null
  let parsed: URL
  try {
    parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
  } catch {
    return null
  }
  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase()

  // YouTube
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
    let id = ''
    if (host === 'youtu.be') {
      id = parsed.pathname.split('/').filter(Boolean)[0] ?? ''
    } else if (parsed.pathname.startsWith('/watch')) {
      id = parsed.searchParams.get('v') ?? ''
    } else {
      const m = /^\/(?:embed|shorts|live)\/([^/?#]+)/.exec(parsed.pathname)
      if (m) id = m[1]
    }
    const list = parsed.searchParams.get('list')
    const start = parseStartSeconds(parsed.searchParams.get('t') ?? parsed.searchParams.get('start'))
    if (id) {
      const qs = new URLSearchParams({ rel: '0' })
      if (start > 0) qs.set('start', String(start))
      if (list) qs.set('list', list)
      return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?${qs.toString()}`, label: 'YouTube' }
    }
    if (list) {
      return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(list)}`, label: 'YouTube Playlist' }
    }
  }

  // Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = /\/(?:video\/)?(\d+)/.exec(parsed.pathname)
    if (m) return { kind: 'iframe', src: `https://player.vimeo.com/video/${m[1]}`, label: 'Vimeo' }
  }

  // Direct media files
  if (/\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i.test(parsed.pathname)) {
    return { kind: 'video', src: parsed.toString(), label: 'Video' }
  }

  // Generic https embed fallback
  return { kind: 'iframe', src: parsed.toString(), label: host }
}

export function MediaEmbedGlance({ widget }: { widget?: Widget }) {
  const key = `widget.mediaEmbed.${widget?.id ?? 'default'}`
  const saved = usePlaces((s) => s.places[key] as Partial<MediaEmbedPrefs> | undefined)
  const url = saved?.url ?? ''
  const assetId = saved?.assetId ?? null
  const bookmarks = saved?.bookmarks ?? []

  const [draftUrl, setDraftUrl] = useState(url)
  const [editing, setEditing] = useState(!url && !assetId)

  const assets = useData((s) => s.assets)
  const videos = useMemo(() => assets.filter((a) => a.kind === 'video'), [assets])
  const activeVideoAsset = assetId ? videos.find((a) => a.id === assetId) ?? null : null
  const resolved = useMemo(() => resolveVideoSource(url), [url])

  const save = (patch: Partial<MediaEmbedPrefs>) => {
    usePlaces.getState().save(key, {
      url: patch.url !== undefined ? patch.url : url,
      assetId: patch.assetId !== undefined ? patch.assetId : assetId,
      bookmarks: patch.bookmarks ?? bookmarks
    })
  }

  const loadUrl = (nextUrl: string) => {
    const clean = nextUrl.trim()
    if (!clean) return
    setDraftUrl(clean)
    save({ url: clean, assetId: null })
    setEditing(false)
  }

  const addBookmark = () => {
    if (!url.trim()) return
    if (bookmarks.some((b) => b.url === url)) return
    const label = resolved?.label ? `${resolved.label} #${bookmarks.length + 1}` : `Video #${bookmarks.length + 1}`
    save({ bookmarks: [...bookmarks, { label, url }] })
  }

  const hasMedia = Boolean(activeVideoAsset || resolved)

  return (
    <div className="group/media relative flex h-full min-h-[180px] w-full flex-col overflow-hidden bg-bg/80">
      {hasMedia && !editing ? (
        <>
          <div className="relative min-h-0 flex-1 w-full">
            {activeVideoAsset ? (
              <video
                key={activeVideoAsset.id}
                src={`seven-asset://${activeVideoAsset.id}/${encodeURIComponent(activeVideoAsset.file)}`}
                controls
                className="h-full w-full object-contain"
              />
            ) : resolved?.kind === 'video' ? (
              <video key={resolved.src} src={resolved.src} controls className="h-full w-full object-contain" />
            ) : resolved ? (
              <iframe
                key={resolved.src}
                src={resolved.src}
                title={resolved.label}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="h-full w-full border-0"
              />
            ) : null}
          </div>
          <div className="absolute right-2 top-8 z-20 flex items-center gap-1 opacity-0 transition-opacity group-hover/media:opacity-100">
            {url && (
              <button
                type="button"
                title="Bookmark this video"
                onClick={addBookmark}
                className="flex h-6 items-center gap-1 border border-line/60 tone-panel-90 px-1.5 font-label text-[9.5px] caps-5 text-dim hover:border-accent hover:text-accent cursor-pointer"
              >
                <Bookmark className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              title="Change video or URL"
              onClick={() => {
                setDraftUrl(url)
                setEditing(true)
              }}
              className="flex h-6 items-center gap-1 border border-line/60 tone-panel-90 px-2 font-label text-[9.5px] caps-5 text-dim hover:border-accent hover:text-ink cursor-pointer"
            >
              <Link2 className="h-3 w-3" />
              <span>Change</span>
            </button>
          </div>
        </>
      ) : (
        <div className="flex h-full flex-col justify-center gap-2.5 p-3.5">
          <div className="flex items-center gap-2 font-label text-[10px] font-bold caps-14 text-accent-soft">
            <Film className="h-3.5 w-3.5" />
            <span>YouTube, video URL, or local video</span>
            {hasMedia && (
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="ml-auto text-faint hover:text-ink cursor-pointer"
                title="Back to player"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <Input
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadUrl(draftUrl)}
              placeholder="Paste YouTube, Vimeo, or video link…"
              className="h-8 flex-1 text-[12px]"
            />
            <Button size="sm" variant="primary" icon={<Play />} disabled={!draftUrl.trim()} onClick={() => loadUrl(draftUrl)}>
              Play
            </Button>
          </div>
          {videos.length > 0 && (
            <BrowsePick
              value={assetId}
              options={videos.map((v) => ({ value: v.id, label: v.name, group: 'Library videos' }))}
              placeholder="Or pick a video from your library…"
              clearable
              onChange={(id) => {
                save({ assetId: id, url: id ? '' : url })
                if (id) setEditing(false)
              }}
              className="h-8 text-[12px]"
              popoverClassName="w-72 p-2"
            />
          )}
          {bookmarks.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {bookmarks.map((b, idx) => (
                <span
                  key={`${b.url}:${idx}`}
                  className="inline-flex items-center gap-1 border border-line/50 tone-well-40 px-2 py-0.5 font-ui text-[10.5px] text-dim"
                >
                  <button type="button" onClick={() => loadUrl(b.url)} className="hover:text-accent cursor-pointer">
                    {b.label}
                  </button>
                  <button
                    type="button"
                    onClick={() => save({ bookmarks: bookmarks.filter((_, i) => i !== idx) })}
                    className="text-faint hover:text-alert cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
