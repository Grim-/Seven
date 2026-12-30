import { createContext, memo, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { OutputTray } from '../side/SidePanel'
import { TodoBar } from './TodoBar'
import {
  AssistantRuntimeProvider,
  ComposerPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  type EmptyMessagePartProps,
  type ReasoningMessagePartProps,
  type TextMessagePartProps,
  useAui,
  useAuiState
} from '@assistant-ui/react'
import { ArrowDown, BookmarkCheck, ChevronLeft, ChevronRight, Copy, CornerDownLeft, Dices, Eye, FileIcon, GitFork, Paperclip, Pencil, RefreshCw, RotateCcw, Shuffle, Square, Volume2, X } from 'lucide-react'
import { sessionAgentSheets, sessionPlayerSheet, type AgentProfile, type AssetMeta, type ChatMessage, type PictureArea, type RewindPreview } from '@shared/types'
import { AgentAvatar } from '../agents/look'
import { cn } from '../../lib/cn'
import { LinkTextarea } from '../data/LinkTextarea'
import { Markdown } from './Markdown'
import { speak, stopSpeaking, useSpeech } from '../../lib/speech'
import { firstSpeakerIn, portraitSizeMenuItems, RoleplayText, UserRoleplayText } from './Roleplay'
import { CharacterAvatar } from './CharacterAvatar'
import { PlayerCharacterDock } from './PlayerCharacterDock'
import { useEntryPreview } from '../entries/entryPreview'
import { showName } from '@shared/ids'
import { formatTokens } from '@shared/text'
import { useSevenRuntime } from './runtime'
import { ToolCard } from './ToolCard'
import { AgentRef, useRoleplay } from './agentContext'
import { DraftPart } from './DraftPart'
import { StatusLine } from './StatusLine'
import { StageOverlay } from '../../registries/presentations'
import { SummaryCard } from './ContextMeter'
import { ActiveCommand, CommandOutputCard, ComposerHints, handleComposerCommandTab, InlineCommandComposer, matchActiveCommand, useCommandBar, useComposerHints } from './Commands'
import { useCommands } from '../../store/commands'
import { ANY_STATE, useKeyActions, useKeybindLabel } from '../../store/keybinds'
import { ComposerReferences, withReferences } from './References'
import { referencesIn } from '@shared/text'
import { Pressable } from '../ui/Pressable'
import { AlertBox, Button, EmptyState, ErrorBoundary, Modal, OptionTile, openMenu, DropOverlay } from '../ui'
import { engine, main } from '../../lib/ipc'
import { IN_APP } from '../../lib/mode'
import { useData } from '../../store/data'
import { draftOf, useSessions } from '../../store/sessions'
import { useConversation, type Conversation } from '../../lib/conversation'
import { ChatHand } from '../cards/ChatHand'
import { useTabletopInsets, useTabletopMode } from './tabletopStore'
import { UserBoardBar } from './ChatTabletop'
import { MessageElements, useTextCover } from './MessageElements'
import { DraftElements } from './DraftElements'
import { SendOffer } from './SendOffer'
import { QuickRepliesBar } from './QuickRepliesBar'
import { Fold } from '../ui/Fold'
import { toast } from '../../store/toasts'
import { ChatPictures, useChatPictures } from '../pictures/chatPictures'
import { Picture } from '../pictures/Picture'
import { useApp } from '../../store/app'
import { useActiveTheme } from '../../store/themes'
import { failed } from '../../lib/notify'
import { noteFailure } from '../../store/problems'
import { copyText } from '../../lib/notify'
import { useFileDrop } from '../../lib/useFileDrop'
import { queueComposer, takeQueuedComposer, useQueuedComposer } from '../../lib/composer'
import { MarkdownEditor } from '../data/MarkdownEditor'
import { THREAD_LOOKS, ThreadLookContext, useThreadLook, type ThreadLookId } from './threadLook'
import { Trace } from './Trace'
import { LinkFaces } from '../entries/LinkFaces'
import { DrawPanel } from '../draw/DrawPanel'
import { StoryboardComposerPopover } from '../../views/chat/StoryboardChatLauncher'
import { usePlayRequests } from '../../lib/playRequests'
import { UiRequestCard } from '../../registries/ui-requests'
import { useWorldPlayer } from '../play/useWorldPlayer'
import { useUserPlayer } from './useChatPlayer'
import { useStartedWriting } from './useStartedWriting'
import { ComposerTool } from './ComposerTool'
import { ChatComposer, ChatPad } from '../composer/ChatComposer'
import { AreaAction } from '../pictures/areaAction'
import { errorText, formatClock } from '../../lib/format'
import { skinSurface } from '../skins/skinSurface'
import { useLastAssistantId, useMessageById, useSessionScene } from './selectors'

const BIG_AVATAR: Record<string, number> = { small: 0, medium: 56, large: 96, xl: 144 }

const AgentLabel = createContext('Seven')
const RewindRequest = createContext<((messageId: string) => void) | null>(null)
const EditRequest = createContext<((messageId: string) => void) | null>(null)
const ForkRequest = createContext<((messageId: string) => void) | null>(null)
let composerSetter: ((text: string) => void) | null = null
let pendingComposer: string | null = null

export function fillComposer(text: string): void {
  if (composerSetter) composerSetter(text)
  else pendingComposer = text
  requestAnimationFrame(() => {
    const box = document.querySelector<HTMLTextAreaElement>('textarea[data-seven-composer]')
    if (!box) return
    box.focus()
    box.setSelectionRange(box.value.length, box.value.length)
  })
}

function runFork(conv: Conversation, messageId: string, cacheMode?: 'reuse' | 'copy'): Promise<void> {
  const sessionId = conv.sessionId
  if (!sessionId) return Promise.resolve()
  return engine('sessions.fork', { id: sessionId, messageId, ...(cacheMode ? { cacheMode } : {}) })
    .then(({ session, text, cacheHandled }) => {
      useSessions.setState((s) => ({ list: [session, ...s.list.filter((x) => x.id !== session.id)] }))
      conv.go(session.id)
      if (text) queueComposer(conv.key, text, true)
      const note =
        cacheHandled === 'copied'
          ? `${session.title} · cache copied`
          : cacheHandled === 'reused'
            ? `${session.title} · reusing cache`
            : session.title
      toast.success('Forked', note)
    })
    .catch(failed('Could not fork'))
}

function UserMessageTextPart({ text }: TextMessagePartProps) {
  const agent = useContext(AgentRef)
  if (agent?.roleplay) return <UserRoleplayText text={text} />
  return (
    <div className="whitespace-normal [&_em]:text-secondary-ink/90">
      <Markdown text={text} />
    </div>
  )
}

function AssistantTextPart({ text, status }: TextMessagePartProps) {
  const agent = useContext(AgentRef)
  return (
    <>
      {agent?.roleplay ? <RoleplayText text={text} agent={agent} /> : <Markdown text={text} />}
      {status.type === 'running' && <span className="ml-0.5 inline-block h-4 w-2 translate-y-0.5 animate-blink bg-accent" />}
    </>
  )
}

function ThoughtPart({ text, status }: ReasoningMessagePartProps) {
  const streaming = status.type === 'running'
  const roleplay = useRoleplay()
  const look = useThreadLook()
  const folded = roleplay || look.foldTools
  const [open, setOpen] = useState(!folded)
  useEffect(() => {
    setOpen(!folded)
  }, [folded])
  if (look.foldTools)
    return (
      <>
        <Trace tone="mind" label={streaming ? 'thinking' : 'thought'} aside={`${text.length.toLocaleString()} chars`} open={open} onToggle={() => setOpen(!open)} />
        {open && <div className="mb-2 max-h-72 overflow-y-auto whitespace-pre-wrap border-l border-l-tint-purple/50 pl-3 font-ui text-[12px] leading-relaxed text-dim">{text}</div>}
      </>
    )
  return (
    <div className="mb-3 border border-line/50 border-l-2 border-l-tint-purple/70 bg-tint-purple/5">
      <button
        className="flex w-full items-center gap-2 px-2.5 py-1.5 font-label text-[10.5px] font-semibold caps-14 text-tint-purple hover:text-ink"
        onClick={() => setOpen(!open)}
      >
        <ChevronRight className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-90')} />
        {streaming ? 'Thinking' : 'Thought'}
        <span className="text-faint">// {text.length.toLocaleString()} chars</span>
        {streaming && <span className="ml-1 h-1.5 w-1.5 animate-pulse bg-tint-purple" />}
      </button>
      {open && <div className="max-h-72 overflow-y-auto whitespace-pre-wrap px-3 pb-2.5 font-ui text-[12px] leading-relaxed text-dim">{text}</div>}
    </div>
  )
}

function EmptyPart(_props: EmptyMessagePartProps) {
  return null
}

function HiddenTextPart(_props: TextMessagePartProps) {
  return null
}

// Hoisted module-level component maps keep `@assistant-ui` memo boundaries intact across streaming deltas.
const USER_PART_COMPONENTS = { Text: UserMessageTextPart }
const ASSISTANT_PART_COMPONENTS = { Text: AssistantTextPart, Reasoning: ThoughtPart, Empty: EmptyPart, tools: { Fallback: ToolCard } }
const ASSISTANT_PART_COMPONENTS_HIDDEN_TEXT = { Text: HiddenTextPart, Reasoning: ThoughtPart, Empty: EmptyPart, tools: { Fallback: ToolCard } }

function messageText(sessionId: string | null, messageId: string): string {
  const s = useSessions.getState()
  const m = sessionId ? s.messages[sessionId]?.find((x) => x.id === messageId) : undefined
  return (m?.parts ?? []).map((p) => (p.type === 'text' ? p.text : '')).join('').trim()
}


function SummaryMarker({ messageId }: { messageId: string }) {
  const { sessionId } = useConversation()
  const summary = useSessions((s) => (sessionId ? (s.summaries[sessionId] ?? []).findLast((x) => x.upTo === messageId) : undefined))
  const [open, setOpen] = useState(false)
  if (!summary) return null
  return (
    <div className="mb-5 border border-line/50 border-l-2 border-l-tint-purple/70 bg-tint-purple/5">
      <button
        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left font-label text-[10.5px] font-semibold caps-14 text-tint-purple hover:text-ink"
        onClick={() => setOpen(!open)}
      >
        <ChevronRight className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-90')} />
        Summarised for the model
        <span className="normal-case tracking-normal text-faint">
          // the {summary.turns} turn{summary.turns > 1 ? 's' : ''} above reach the model only as this summary
        </span>
      </button>
      {open && <div className="max-h-80 overflow-y-auto whitespace-pre-wrap px-3 pb-2.5 font-ui text-[12px] leading-relaxed text-dim">{summary.text}</div>}
    </div>
  )
}

function FileChip({ name, kind, onRemove, onOpen }: { name: string; kind: string; onRemove?: () => void; onOpen?: () => void }) {
  return (
    <span className="flex max-w-60 items-center gap-1.5 border border-line/60 tone-panel-50 px-2 py-0.5 font-ui text-[11px] text-ink/85">
      <FileIcon className="h-3 w-3 shrink-0 text-accent" />
      <button onClick={onOpen} disabled={!onOpen} className="min-w-0 truncate text-left hover:text-accent disabled:hover:text-ink/85" title={name}>
        {name}
      </button>
      <span className="shrink-0 text-faint">{kind}</span>
      {onRemove && (
        <button onClick={onRemove} className="shrink-0 text-faint hover:text-alert" title="Remove">
          <X className="h-3 w-3" />
        </button>
      )}
    </span>
  )
}

function MessageFiles({ messageId }: { messageId: string }) {
  const { sessionId } = useConversation()
  const ids = useSessions((s) => (sessionId ? s.messages[sessionId]?.find((m) => m.id === messageId)?.attachments : undefined))
  const assets = useData((s) => s.assets)
  const chat = useChatPictures()
  if (!ids?.length) return null
  const images = ids.map((id) => assets.find((a) => a.id === id)).filter((a): a is AssetMeta => a?.kind === 'image')
  return (
    <>
    {images.length > 0 && (
      <div className="mb-1.5 flex flex-wrap justify-end gap-1.5">
        {images.map((a) => (
          <Picture key={a.id} asset={a} maxHeight={chat?.height} />
        ))}
      </div>
    )}
    {images.length < ids.length && (
    <div className="mb-1.5 flex flex-wrap justify-end gap-1.5">
      {ids.filter((id) => !images.some((a) => a.id === id)).map((id) => {
        const meta = assets.find((a) => a.id === id)
        return (
          <FileChip
            key={id}
            name={meta?.name ?? id}
            kind={meta?.kind ?? 'missing'}
            onOpen={meta ? () => void main('asset.open', { id, reveal: false }).catch(failed('Could not open')) : undefined}
          />
        )
      })}
    </div>
    )}
    </>
  )
}

function DraftFiles() {
  const { key } = useConversation()
  const files = useSessions((s) => draftOf(s, key).files)
  const detach = (id: string) => useSessions.getState().detach(key, id)
  if (!files.length) return null
  return (
    <div className="flex flex-wrap gap-1.5 border-t border-line/60 tone-panel-40 px-3 pt-2">
      {files.map((f) => (
        <FileChip key={f.id} name={f.name} kind={f.kind} onRemove={() => detach(f.id)} />
      ))}
    </div>
  )
}

function attachPaths(key: string, paths: string[]): void {
  useSessions
    .getState()
    .attach(key, paths)
    .catch(failed('Could not attach'))
}

function MessageTime() {
  const look = useThreadLook()
  const at = useAuiState((s) => s.message.createdAt)
  if (!look.times || !at) return null
  return <span className="font-normal text-faint">{formatClock(at)}</span>
}

const MessageRow = memo(function MessageRow() {
  const role = useAuiState((s) => s.message.role)
  const id = useAuiState((s) => s.message.id)
  const statusType = useAuiState((s) => s.message.status?.type)
  const reason = useAuiState((s) => (s.message.status && 'reason' in s.message.status ? s.message.status.reason : undefined))
  const error = useAuiState((s) => (s.message.metadata?.custom?.error as string | null | undefined) ?? null)
  const notice = useAuiState((s) => (s.message.metadata?.custom?.notice as string | null | undefined) ?? null)
  return (
    <ErrorBoundary scope="chat" label="message" resetKey={id}>
      {role === 'user' ? (
        <UserMessage messageId={id} />
      ) : (
        <AssistantMessage messageId={id} statusType={statusType} reason={reason} error={error} notice={notice} />
      )}
    </ErrorBoundary>
  )
})

const MessageSlot = memo(function MessageSlot() {
  const look = useThreadLook()
  return (
    <div className={look.gap}>
      <MessageRow />
    </div>
  )
})

const THREAD_MESSAGE_COMPONENTS = { Message: MessageSlot }

const ThreadMessages = memo(function ThreadMessages() {
  return (
    <div className="[&>*:last-child]:pb-0">
      <ThreadPrimitive.Messages components={THREAD_MESSAGE_COMPONENTS} />
    </div>
  )
})

const UserMessage = memo(function UserMessage({ messageId }: { messageId: string }) {
  const conv = useConversation()
  const agent = useContext(AgentRef)
  const look = useThreadLook()
  const rewind = useContext(RewindRequest)
  const fork = useContext(ForkRequest)
  const canRewind = rewind && !messageId.startsWith('__')
  const cover = useTextCover(messageId)
  const text = useAuiState((s) => s.message.content.map((p) => (p.type === 'text' ? p.text : '')).join(''))
  const sessionScene = useSessionScene(conv.sessionId)
  const sessionWorldId = sessionScene?.worldId ?? null
  const worldPlayer = useWorldPlayer(sessionWorldId)
  const userPlayer = useUserPlayer()
  const player = sessionPlayerSheet(agent, sessionScene, worldPlayer, userPlayer)
  const preview = useEntryPreview(player ? `@sheet:${player}` : '')
  const valid = preview && !('missing' in preview) ? preview : null
  const playerName = valid ? showName(valid.title) : player ? showName(player) : null
  const avatarSize = useApp((s) => s.settings?.avatarSize ?? 'small')
  const big = look.agent.bigAvatars ? (BIG_AVATAR[avatarSize] ?? 0) : 0
  return (
    <>
    <SummaryMarker messageId={messageId} />
    <MessagePrimitive.Root {...skinSurface('message-user')}
      onContextMenu={(e) => {
        const text = messageText(conv.sessionId, messageId)
        openMenu(e, 'Your message', [
          { label: 'Copy text', icon: <Copy />, disabled: !text, onSelect: () => void copyText(text, 'Copied', 'Your message') },
          { label: 'Send again', icon: <CornerDownLeft />, disabled: !text || !canRewind, onSelect: () => void useSessions.getState().send(conv, text).catch(failed('Could not send')) },
          { label: 'Fork from here', icon: <GitFork />, disabled: !fork || messageId.startsWith('__'), onSelect: () => fork?.(messageId) },
          { label: '', separator: true },
          { label: 'Rewind to here', icon: <RotateCcw />, danger: true, disabled: !canRewind, onSelect: () => rewind?.(messageId) }
        ])
      }}
    >
      <div className="group flex justify-end">
      <div className={look.user.width}>
        <div className={cn('mb-1 flex items-center justify-end gap-2', look.user.label)}>
          {canRewind && (
            <button
              title="Rewind the chat (and file changes) to before this message"
              onClick={() => rewind(messageId)}
              className="flex items-center gap-1 text-faint opacity-0 transition-opacity hover:text-accent group-hover:opacity-100"
            >
              <RotateCcw className="h-3 w-3" /> Rewind
            </button>
          )}
          <MessageTime />
          <span className="inline-flex items-center gap-1.5 font-ui">
            {playerName ? (
              <>
                <span className="font-semibold text-ink">{playerName}</span>
                <span className="text-[10px] text-faint">(You)</span>
              </>
            ) : (
              'You'
            )}
            {player && big === 0 && <CharacterAvatar sheetId={player} size={Math.max(18, look.agent.avatar)} openOnClick />}
          </span>
        </div>
        <MessageFiles messageId={messageId} />
        <MessageElements messageId={messageId} />
        {cover === 'hide' ? null : cover === 'fold' ? (
          <Fold label="Sent">
            <div className={look.user.box}>
              <MessagePrimitive.Parts components={USER_PART_COMPONENTS} />
            </div>
          </Fold>
        ) : (
          <>
            <div className={look.user.box}>
              <MessagePrimitive.Parts components={USER_PART_COMPONENTS} />
            </div>
            <LinkFaces text={text} />
          </>
        )}
      </div>
      {player && big > 0 && (
        <div className="ml-3 shrink-0 pt-0.5">
          <CharacterAvatar sheetId={player} size={big} openOnClick />
        </div>
      )}
      </div>
    </MessagePrimitive.Root>
    </>
  )
})

function useReplyVersions(sessionId: string | null, messageId?: string) {
  const message = useMessageById(sessionId, messageId)
  if (!message) return null
  const count = message.versions?.length ?? 1
  return { count, shown: message.shown ?? count - 1 }
}

/**
 * What this reply cost: how much of the prompt the model already had, how much it had to read, and what the
 * cache saved in time. The seconds come from this turn's own reading speed, so nothing here is estimated.
 */
function TurnStatsChip({ messageId }: { messageId: string }) {
  const conv = useConversation()
  const stats = useMessageById(conv.sessionId, messageId)?.stats ?? null
  if (!stats || stats.promptTokens <= 0) return null
  const saved = stats.promptPerSecond ? Math.round((stats.reusedTokens / stats.promptPerSecond) * 10) / 10 : null
  const from = stats.reuseFrom === 'ram' ? 'from RAM' : stats.reuseFrom === 'disk' ? 'restored' : null
  const reusedPct = Math.round((stats.reusedTokens / stats.promptTokens) * 100)
  return (
    <span
      className="font-label text-[10.5px] text-faint tabular-nums"
      title={`${stats.reusedTokens.toLocaleString()} of ${stats.promptTokens.toLocaleString()} prompt tokens were already cached (${reusedPct}%) and ${stats.evaluatedTokens.toLocaleString()} were read${saved !== null ? `, which the cache saved about ${saved}s of at this turn's measured reading speed` : ''}${from ? `. The reused part came ${from === 'from RAM' ? "from llama-server's own RAM cache" : "from this chat's restored cache file"}` : ''}${stats.cacheReason ? `. ${stats.cacheReason}` : ''}.`}
    >
      reused {formatTokens(stats.reusedTokens)} · read {formatTokens(stats.evaluatedTokens)}
      {saved !== null ? ` · ${saved}s` : ''}
      {from ? ` · ${from}` : ''}
    </span>
  )
}

/** Flipping between a reply's versions, and writing the newest one again. */
function ReplyVersions({ messageId, running }: { messageId: string; running: boolean }) {
  const conv = useConversation()
  const versions = useReplyVersions(conv.sessionId, messageId)
  const lastAssistantId = useLastAssistantId(conv.sessionId)
  const isLast = lastAssistantId === messageId
  const anyRunning = useSessions((s) => (conv.sessionId ? Boolean(s.running[conv.sessionId]) : false))
  const busy = running || anyRunning || messageId.startsWith('__')
  const count = versions?.count ?? 1
  const shown = versions?.shown ?? 0
  const pick = (next: number) => {
    if (!conv.sessionId || next === shown || next < 0 || next >= count) return
    void engine('sessions.pickVersion', { id: conv.sessionId, messageId, version: next }).catch(failed('Could not show that version'))
  }
  const again = () => {
    if (!conv.sessionId) return
    void engine('sessions.regenerate', { id: conv.sessionId, messageId }).catch(failed('Could not write that reply again'))
  }
  if (busy || (count < 2 && !isLast)) return null
  return (
    <div
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          pick(shown - 1)
        } else if (e.key === 'ArrowRight') {
          e.preventDefault()
          pick(shown + 1)
        }
      }}
      className="flex items-center gap-1 font-label text-[10.5px] text-faint outline-none"
    >
      {count > 1 && (
        <>
          <button title="Previous version (←)" disabled={shown === 0} onClick={() => pick(shown - 1)} className="disabled:opacity-40 hover:text-accent">
            <ChevronLeft className="h-3 w-3" />
          </button>
          <span className="tabular-nums">
            {shown + 1}/{count}
          </span>
          <button title="Next version (→)" disabled={shown >= count - 1} onClick={() => pick(shown + 1)} className="disabled:opacity-40 hover:text-accent">
            <ChevronRight className="h-3 w-3" />
          </button>
        </>
      )}
      {isLast && (
        <button title="Write this reply again and keep this version" onClick={again} className="ml-1 flex items-center gap-1 hover:text-accent">
          <RefreshCw className="h-3 w-3" /> Write again
        </button>
      )}
    </div>
  )
}

const AssistantMessage = memo(function AssistantMessage({
  messageId,
  statusType,
  reason,
  error,
  notice
}: {
  messageId?: string
  statusType?: string
  reason?: string
  error?: string | null
  notice?: string | null
}) {
  const label = useContext(AgentLabel)
  const agent = useContext(AgentRef)
  const edit = useContext(EditRequest)
  const fork = useContext(ForkRequest)
  const avatarSize = useApp((s) => s.settings?.avatarSize ?? 'small')
  const look = useThreadLook()
  const big = look.agent.bigAvatars ? (BIG_AVATAR[avatarSize] ?? 0) : 0
  const conv = useConversation()
  const lastAssistantId = useLastAssistantId(conv.sessionId)
  const liveSession = conv.sessionId && messageId && lastAssistantId === messageId ? conv.sessionId : null
  const sessionScene = useSessionScene(conv.sessionId)
  const sheets = sessionAgentSheets(agent, sessionScene)
  const rawText = conv.sessionId && messageId ? messageText(conv.sessionId, messageId) : ''

  const speakerSheet = useMemo(() => {
    if (!sheets.length) return null
    if (sheets.length === 1) return sheets[0]
    if (rawText) {
      const firstSpk = firstSpeakerIn(rawText)
      if (firstSpk) {
        const spk = firstSpk.toLowerCase()
        const match = sheets.find((s) => {
          const sLower = s.toLowerCase()
          const sName = showName(s).toLowerCase()
          return sLower === spk || sName === spk || sName.startsWith(spk) || spk.startsWith(sName)
        })
        if (match) return match
      }
    }
    return sheets[0] ?? null
  }, [sheets, rawText])

  const sheetPreview = useEntryPreview(speakerSheet ? `@sheet:${speakerSheet}` : '')
  const validSheet = sheetPreview && !('missing' in sheetPreview) ? sheetPreview : null
  const speakerName = validSheet ? showName(validSheet.title) : speakerSheet ? showName(speakerSheet) : null
  const cover = useTextCover(messageId ?? '')
  const isRoleplayScene = Boolean(agent?.roleplay) || cover === 'hide'

  return (
    <MessagePrimitive.Root {...skinSurface('message-agent')}
      onContextMenu={(e) => {
        if (!messageId) return
        const text = messageText(conv.sessionId, messageId)
        openMenu(e, `${(speakerName ?? label).toLowerCase()} reply`, [
          { label: 'Copy reply', icon: <Copy />, disabled: !text, onSelect: () => void copyText(text, 'Copied', 'The reply, as markdown') },
          { label: 'Copy as plain text', icon: <Copy />, disabled: !text, onSelect: () => void copyText(text.replace(/[*_`#>]/g, ''), 'Copied', 'The reply, as plain text') },
 { label: 'Edit reply…', icon: <Pencil />, disabled: !edit || statusType === 'running', onSelect: () => edit?.(messageId) },
 { label: 'Fork from here', icon: <GitFork />, disabled: !fork || statusType === 'running' || messageId.startsWith('__'), onSelect: () => fork?.(messageId) },
 {
 label: 'Write again',
 icon: <RefreshCw />,
 disabled: statusType === 'running' || messageId.startsWith('__') || !conv.sessionId || !liveSession,
 onSelect: () => {
 const id = conv.sessionId
 if (id) void engine('sessions.regenerate', { id, messageId }).catch(failed('Could not write that reply again'))
 }
 },
 useSpeech.getState().speaking === messageId
 ? { label: 'Stop reading', icon: <Square />, onSelect: stopSpeaking }
 : { label: 'Read aloud', icon: <Volume2 />, disabled: !text, onSelect: () => void speak(text, agent?.voice ?? null, messageId) },
 { label: '', separator: true },
 ...portraitSizeMenuItems(avatarSize)
 ])
 }}
 >
 <div className="group flex">
 {!isRoleplayScene && speakerSheet && big > 0 ? (
 <div className="mr-3 shrink-0 pt-0.5">
 <CharacterAvatar sheetId={speakerSheet} size={big} sessionId={liveSession} openOnClick />
 </div>
 ) : !isRoleplayScene && agent && big > 0 ? (
 <div className="mr-3 shrink-0 pt-0.5">
 <AgentAvatar agent={agent} size={big} sessionId={liveSession} showCharacterOverlay={false} />
 </div>
 ) : null}
 <div className={cn('w-full min-w-0', isRoleplayScene ? 'max-w-full' : look.agent.width)}>
 {!isRoleplayScene && (
 <div className={cn('mb-1 flex items-center gap-1.5', look.agent.label)}>
 {speakerSheet && big === 0 && look.agent.avatar > 0 ? (
 <CharacterAvatar sheetId={speakerSheet} size={look.agent.avatar} sessionId={liveSession} openOnClick />
 ) : agent && big === 0 && look.agent.avatar > 0 ? (
 <AgentAvatar agent={agent} size={look.agent.avatar} sessionId={liveSession} showCharacterOverlay={false} />
 ) : null}
 {speakerSheet && speakerName ? (
 <span className="inline-flex items-center gap-1">
 <span className="font-semibold text-accent">{speakerName}</span>
 <span className="text-[10px] text-faint">({label})</span>
 </span>
 ) : (
 label
 )}
 <MessageTime />
 </div>
 )}
 <div className={isRoleplayScene ? 'w-full' : look.agent.body}>
 <MessagePrimitive.Parts components={cover === 'hide' ? ASSISTANT_PART_COMPONENTS_HIDDEN_TEXT : ASSISTANT_PART_COMPONENTS} />
 {messageId && <MessageElements messageId={messageId} />}
 {messageId && <DraftPart messageId={messageId} />}
 {messageId && statusType === 'running' && <StatusLine messageId={messageId} />}
 {statusType === 'incomplete' && reason === 'cancelled' && (
 <div className="mt-2 font-label text-[10.5px] caps-18 text-faint">[Stopped]</div>
 )}
 {statusType === 'incomplete' && reason === 'error' && (
 <AlertBox className="mt-2">{error ?? 'Generation failed'}</AlertBox>
 )}
 {notice && <div className="mt-2 border border-accent/40 bg-accent/5 px-3 py-2 font-ui text-[12px] text-accent">{notice}</div>}
 {messageId && (
 <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
 <ReplyVersions messageId={messageId} running={statusType === 'running'} />
 <TurnStatsChip messageId={messageId} />
 </div>
 )}
 </div>
 </div>
 </div>
 </MessagePrimitive.Root>
 )
})

function Composer({ running, placeholder }: { running: boolean; placeholder: string }) {
 const [tool, setTool] = useState<'draw' | 'play' | null>(null)
 const aui = useAui()
 const current = useAuiState((s) => s.composer.text)
 const conv = useConversation()
 useStartedWriting(conv.sessionId, current)
 const look = useThreadLook().composer
 const owns = useThreadLook().ownsComposer
 const stopping = useSessions((s) => (conv.sessionId ? s.stopping[conv.sessionId] === true : false))
 const all = useComposerHints()
 const commandList = useCommands((s) => s.list)
 const stopShortcut = useKeybindLabel('chat.stop')
 const composerInputRef = useRef<HTMLTextAreaElement>(null)
 const [editing, setEditing] = useState(true)
 const [rawCmdMode, setRawCmdMode] = useState(false)
 const chips = !editing && referencesIn(current).length > 0
 const typed = useAuiState((s) => (s.composer.isEditing ? s.composer.text : ''))
 useEffect(() => {
 const focusFn = () => {
 const el = composerInputRef.current
 if (!el) return
 el.focus()
 const end = el.value.length
 el.setSelectionRange(end, end)
 }
 useCommandBar.getState().setFocusComposer(focusFn)
 return () => useCommandBar.getState().setFocusComposer(null)
 }, [])
 const keys = all.map((h) => h.key).join('|')
 const [hidden, setHidden] = useState<string | null>(null)
 const [selected, setSelected] = useState(0)
 useEffect(() => {
 setSelected(0)
 if (hidden !== null && hidden !== keys) setHidden(null)
 }, [keys])
 const hints = hidden === keys ? [] : all
 const pick = Math.min(selected, Math.max(0, hints.length - 1))
 const activeCmd = !hints.length ? matchActiveCommand(current, commandList) : null
 const activeCmdName = activeCmd?.info.name ?? null
 useEffect(() => {
 setRawCmdMode(false)
 }, [activeCmdName])
 const showInlineCmd = Boolean(activeCmd && activeCmd.vars.length > 0 && !rawCmdMode)
 const agent = useContext(AgentRef)
 const append = (text: string) => aui.composer.setText(current.trim() ? `${current.trimEnd()} ${text}` : text)
 const request = usePlayRequests((s) => s.byChat[conv.key])
 useKeyActions(
 [{ id: 'chat.stop', state: ANY_STATE, inFields: true, first: true, run: () => void useSessions.getState().abort(conv.sessionId!) }],
 [],
 Boolean(owns && running && conv.sessionId)
 )
 return (
 <ComposerPrimitive.Root {...skinSurface('chat-input')} className={cn('relative z-40 flex items-end gap-2', look.root)}>
 {hints.length ? <ComposerHints hints={hints} selected={pick} onSelect={setSelected} /> : <ActiveCommand text={current} setText={(next) => aui.composer.setText(next)} />}
 {tool === 'draw' && (
 <div {...skinSurface('chat-popover')} className="absolute inset-x-2 bottom-full z-30 mb-2">
 <DrawPanel
 onClose={() => setTool(null)}
 onUse={(picked) => {
 append(picked.map((p) => p.value).join('\n'))
 setTool(null)
 }}
 />
 </div>
 )}
 {request ? (
 <div {...skinSurface('chat-popover')} className="absolute inset-x-2 bottom-full z-30 mb-2 max-h-[75vh] overflow-y-auto border border-accent/60 tone-panel-95 p-4 shadow-[0_-12px_30px_color-mix(in_srgb,var(--color-shade)_60%,transparent)]">
 <UiRequestCard ui={request} place="panel" />
 </div>
 ) : tool === 'play' && (
 <div {...skinSurface('chat-popover')} className="absolute inset-x-2 bottom-full z-30 mb-2">
 <StoryboardComposerPopover hasActiveSession={Boolean(conv.sessionId)} onClose={() => setTool(null)} />
 </div>
 )}
 {look.avatar > 0 && (
 <PlayerCharacterDock agent={agent} size={look.avatar} className="mr-1" />
 )}
 <div className="flex min-w-0 flex-1 flex-col gap-1.5">
 {owns && <UserBoardBar />}
 <div className="flex items-end gap-2">
 <ComposerTool title="Attach files" onClick={() => void main('dialog.openFiles').then((paths) => attachPaths(conv.key, paths), failed('Could not open the file picker'))}>
 <Paperclip />
 </ComposerTool>
 <ComposerTool title="Draw from a repo or deck" active={tool === 'draw'} onClick={() => setTool(tool === 'draw' ? null : 'draw')}>
 <Shuffle />
 </ComposerTool>
 <ChatComposer conv={conv} running={running} />
 <ComposerTool title="Run a Storyboard" active={tool === 'play'} onClick={() => setTool(tool === 'play' ? null : 'play')}>
 <Dices />
 </ComposerTool>
 <div className="relative flex min-w-0 flex-1">
 <ComposerPrimitive.Input
 ref={composerInputRef}
 {...skinSurface('chat-field')}
 data-seven-composer={owns ? '' : undefined}
 autoFocus
 rows={1}
 maxRows={10}
 submitMode="enter"
 placeholder={placeholder}
 onFocus={() => setEditing(true)}
 onBlur={() => setEditing(false)}
 onKeyDown={(e) => {
 if (e.key === 'Escape' && !e.shiftKey) {
 if (hints.length) {
 e.preventDefault()
 setHidden(keys)
 }
 e.stopPropagation()
 return
 }
 if (!hints.length) {
 if (
 e.key === 'Tab' &&
 handleComposerCommandTab(
 e,
 current,
 (next) => {
 aui.composer.setText(next)
 requestAnimationFrame(() => {
 const el = composerInputRef.current
 if (el) el.setSelectionRange(next.length, next.length)
 })
 },
 commandList
 )
 ) {
 return
 }
 return
 }
 if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
 e.preventDefault()
 setSelected((pick + (e.key === 'ArrowDown' ? 1 : hints.length - 1)) % hints.length)
 } else if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey && hints[pick].key !== typed.trim())) {
 e.preventDefault()
 hints[pick].apply()
 }
 }}
 className={cn('min-h-10 w-full flex-1 resize-none', look.field, chips && !showInlineCmd && 'opacity-0', showInlineCmd && 'hidden')}
 />
 {showInlineCmd && (
 <InlineCommandComposer
 text={current}
 setText={(next) => aui.composer.setText(next)}
 onSend={() => aui.composer.send()}
 onRawMode={() => {
 setRawCmdMode(true)
 requestAnimationFrame(() => {
 const el = composerInputRef.current
 if (!el) return
 el.focus()
 el.setSelectionRange(el.value.length, el.value.length)
 })
 }}
 className={look.field}
 />
 )}
 {rawCmdMode && activeCmd && activeCmd.vars.length > 0 && (
 <button
 type="button"
 title="Switch back to editable command chips"
 onClick={() => setRawCmdMode(false)}
 className="absolute right-2 top-1/2 -translate-y-1/2 border border-line/60 tone-panel-80 px-1.5 py-0.5 font-label text-[9.5px] caps-8 text-accent hover:border-accent cursor-pointer"
 >
 Chips
 </button>
 )}
 {chips && !showInlineCmd && (
 <Pressable onClick={() => composerInputRef.current?.focus()} className={cn('absolute inset-0 cursor-text overflow-y-auto whitespace-pre-wrap', look.field)}>
 {withReferences(current)}
 </Pressable>
 )}
 </div>
 {running && stopping ? (
 <div title="Stopping" className={cn('flex h-10 items-center justify-center gap-2 border border-alert/30 font-label text-[11px] font-semibold caps-5 text-alert/70', look.round ? 'w-10' : 'px-3.5')}>
 <Square className="h-3.5 w-3.5 animate-pulse" /> {!look.round && 'Stopping…'}
 </div>
 ) : running ? (
 <ComposerPrimitive.Cancel {...skinSurface('button-danger')} title={`Stop (${stopShortcut})`} className={cn('notch-sm flex h-10 items-center justify-center gap-2 border border-alert/60 bg-alert/5 font-label text-[11px] font-semibold caps tracking-wider text-alert hover:bg-alert/15', look.round ? 'w-10' : 'px-3.5')}>
              <Square className="h-3.5 w-3.5" /> {!look.round && 'Stop'}
            </ComposerPrimitive.Cancel>
          ) : (
            <ComposerPrimitive.Send {...skinSurface('button-primary')} title="Send" className={cn('notch-sm flex h-10 items-center justify-center gap-2 border border-accent bg-gradient-to-b from-accent/20 to-accent/5 font-label text-[11px] font-semibold caps tracking-wider text-accent shadow-[0_0_14px_color-mix(in_srgb,var(--color-accent)_calc(20%*var(--glow)),transparent)] hover:text-ink disabled:opacity-40', look.round ? 'w-10' : 'px-4')}>
              {!look.round && 'Send'} <CornerDownLeft className="h-3.5 w-3.5" />
            </ComposerPrimitive.Send>
          )}
        </div>
      </div>
    </ComposerPrimitive.Root>
  )
}

interface ThreadProps {
  agent?: AgentProfile | null
  agentName: string
  running: boolean
  emptyTitle: string
  emptyBody: string
  placeholder: string
  look?: ThreadLookId
}

function EditReplyModal({ messageId, onClose }: { messageId: string; onClose: () => void }) {
  const { sessionId } = useConversation()
  const message = useSessions((s) => (sessionId ? s.messages[sessionId]?.find((m) => m.id === messageId) : undefined))
  const [texts, setTexts] = useState<Record<number, string>>(() => {
    const out: Record<number, string> = {}
    message?.parts.forEach((p, i) => {
      if (p.type === 'text') out[i] = p.text
      else if (p.type === 'tool' && p.status === 'done') out[i] = p.result ?? ''
    })
    return out
  })
  const [busy, setBusy] = useState(false)
  if (!message || !sessionId) return null
  const save = async () => {
    setBusy(true)
    try {
      const edits = Object.entries(texts).map(([index, text]) => ({ index: Number(index), text }))
      const next: ChatMessage = await engine('sessions.editReply', { id: sessionId, messageId, edits })
      useSessions.setState((s) => ({ messages: { ...s.messages, [sessionId]: (s.messages[sessionId] ?? []).map((m) => (m.id === next.id ? next : m)) } }))
      toast.success('Reply changed', 'The agent sees your version from your next message.')
      onClose()
    } catch (err) {
      toast.error('Could not change the reply', errorText(err))
    }
    setBusy(false)
  }
  return (
    <Modal
      open
      title="Edit reply"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex max-h-[65vh] flex-col gap-3 overflow-y-auto pr-1">
        <p className="text-[12.5px] text-dim">Change what the agent wrote or what its tools returned. Empty text is removed. The agent sees your version from your next message.</p>
        {message.parts.map((p, i) =>
          i in texts ? (
            <div key={i} className="flex flex-col gap-1">
              <span className="font-label text-[10.5px] caps-14 text-accent-soft">{p.type === 'tool' ? `${p.name} result` : 'Text'}</span>
              {p.type === 'tool' ? <LinkTextarea mono rows={Math.min(12, Math.max(3, (texts[i] ?? '').split('\n').length + 1))} value={texts[i]} onValue={(text) => setTexts({ ...texts, [i]: text })} /> : <MarkdownEditor compact rolls value={texts[i]} onValue={(text) => setTexts({ ...texts, [i]: text })} />}
            </div>
          ) : p.type === 'tool' ? (
            <div key={i} className="font-ui text-[11px] text-faint">{p.name} ({p.status}, can't be edited)</div>
          ) : null
        )}
      </div>
    </Modal>
  )
}

function RewindModal({ messageId, onClose, onDone }: { messageId: string; onClose: () => void; onDone: (text: string) => void }) {
  const { sessionId } = useConversation()
  const [preview, setPreview] = useState<RewindPreview | null>(null)
  const [busy, setBusy] = useState(false)

  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!sessionId) return
    let live = true
    engine('sessions.rewindPreview', { id: sessionId, messageId })
      .then((p) => live && setPreview(p))
      .catch((err) => {
        if (!live) return
        toast.error('Cannot rewind', errorText(err))
        closeRef.current()
      })
    return () => {
      live = false
    }
  }, [sessionId, messageId])

  const confirm = async () => {
    if (!sessionId) return
    setBusy(true)
    try {
      const result = await engine('sessions.rewind', { id: sessionId, messageId })
      await useSessions.getState().load(sessionId)
      toast.success('Rewound', result.restored.length ? `${result.restored.length} file(s) restored` : 'No files needed restoring')
 onDone(result.text)
 } catch (err) {
 toast.error('Rewind failed', errorText(err))
 }
 setBusy(false)
 onClose()
 }

 return (
 <Modal
 open
 title="Rewind chat"
 onClose={onClose}
 footer={
 <>
 <Button variant="ghost" onClick={onClose}>
 Cancel
 </Button>
 <Button variant="danger" disabled={!preview || busy} onClick={() => void confirm()}>
 Rewind
 </Button>
 </>
 }
 >
 {!preview ? (
 <span className="text-dim">Checking what would change…</span>
 ) : (
 <div className="flex flex-col gap-3">
 <p>
 Removes this message and the {preview.messagesRemoved - 1} after it, and puts your message back in the box so you can edit it.
 </p>
 {preview.files.length > 0 ? (
 <div>
 <div className="mb-1 font-label text-[11px] caps-14 text-accent-soft">Files restored to how they were</div>
 <ul className="max-h-40 overflow-auto font-ui text-[12px] text-ink/90">
 {preview.files.map((f) => (
 <li key={f}>{f}</li>
 ))}
 </ul>
 </div>
 ) : (
 <p className="text-dim">No files were changed by tools after this point.</p>
 )}
 {preview.commands > 0 && (
 <p className="border border-alert/50 border-l-2 border-l-alert bg-alert/5 px-3 py-2 text-[12.5px] text-alert">
 {preview.commands} command{preview.commands > 1 ? 's' : ''} ran after this point. Whatever they changed (files they wrote, packages they installed,
 anything outside the workspace) is not undone.
 </p>
 )}
 </div>
 )}
 </Modal>
 )
}

function ForkCacheModal({ conv, messageId, onClose }: { conv: Conversation; messageId: string; onClose: () => void }) {
  const [remember, setRemember] = useState(false)
  const [busy, setBusy] = useState(false)

  const choose = async (mode: 'reuse' | 'copy') => {
    setBusy(true)
    try {
      if (remember) {
        await engine('contextPrefs.set', { forkCacheMode: mode })
      }
      await runFork(conv, messageId, mode)
      onClose()
    } catch (err) {
      failed('Could not fork')(err)
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title="Fork with saved cache"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => void choose('copy')}>
            Copy cache for this fork
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void choose('reuse')}>
            Reuse same cache
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 font-ui text-[12.5px] text-dim">
        <p className="leading-relaxed">
          This chat has a saved prompt cache on disk. Reusing it is instant and uses no extra disk space (if the original chat&apos;s cache is deleted later, this fork rebuilds once). Copying gives this fork its own independent cache file.
        </p>
        <OptionTile
          icon={<BookmarkCheck />}
          title="Remember my choice"
          hint="Use this option automatically next time you fork a cached chat (changeable in Context & cache)."
          checked={remember}
          onChange={setRemember}
          disabled={busy}
        />
      </div>
    </Modal>
  )
}

export function Thread({ agent = null, agentName, running, emptyTitle, emptyBody, placeholder, look: lookId = 'panel' }: ThreadProps) {
 const look = THREAD_LOOKS[lookId]
 const [tabletopMode, setTabletopMode] = useTabletopMode()
 const isTabletop = lookId === 'tabletop'
 const [chatHovered, setChatHovered] = useState(false)
 const [chatFocused, setChatFocused] = useState(false)
 const chatForeground =
 !isTabletop ||
 tabletopMode.layoutMode === 'creator' ||
 (!tabletopMode.peekTable && (tabletopMode.pinnedChat || chatFocused || chatHovered))
 const { theme } = useActiveTheme()
 const chatFadeOpacity = theme.chatFadeOpacity ?? 0.55
 const runtime = useSevenRuntime()
 const [rewindTarget, setRewindTarget] = useState<string | null>(null)
 const [editTarget, setEditTarget] = useState<string | null>(null)
 const [forkTarget, setForkTarget] = useState<string | null>(null)
 const conv = useConversation()
 const fileDrop = useFileDrop((paths) => attachPaths(conv.key, paths))
 const activeId = conv.sessionId
 useEffect(() => {
 setRewindTarget(null)
 setEditTarget(null)
 setForkTarget(null)
 }, [activeId])
 const requestFork = (messageId: string) => {
   const sessionId = conv.sessionId
   if (!sessionId) return
   void Promise.all([engine('contextPrefs.get'), engine('sessions.cacheStatus', { id: sessionId })])
     .then(([prefs, status]) => {
       const hasLocalDiskCache = !status.isRemote && Boolean(status.saved)
       const mode = prefs.forkCacheMode ?? 'ask'
       if (hasLocalDiskCache && mode === 'ask') {
         setForkTarget(messageId)
       } else {
         void runFork(conv, messageId, mode === 'copy' ? 'copy' : 'reuse')
       }
     })
     .catch(noteFailure('cache', 'Could not check saved cache before forking', () => void runFork(conv, messageId)))
 }
 const pictureHeight = useApp((s) => s.settings?.chatPictureHeight ?? 480)
 const pictures = useMemo(() => ({ height: pictureHeight }), [pictureHeight])
 const viewport = useRef<HTMLDivElement>(null)
 const bottomBarRef = useRef<HTMLDivElement>(null)
 useEffect(() => {
 if (!isTabletop) {
 useTabletopInsets.getState().setBottom(0)
 return
 }
 const el = bottomBarRef.current
 if (!el) return
 let raf = 0
 const apply = () => {
 raf = 0
 const next = el.offsetHeight
 if (useTabletopInsets.getState().bottom !== next) {
 useTabletopInsets.getState().setBottom(next)
 }
 }
 const schedule = () => {
 if (!raf) raf = requestAnimationFrame(apply)
 }
 apply()
 const observer = new ResizeObserver(schedule)
 observer.observe(el)
 return () => {
 if (raf) cancelAnimationFrame(raf)
 observer.disconnect()
 useTabletopInsets.getState().setBottom(0)
 }
 }, [isTabletop])
 const queued = useQueuedComposer(conv.key)
 const lookAt = useMemo(() => (area: PictureArea) => queueComposer(conv.key, `I look at the ${area.name}`), [conv.key])
  useEffect(() => {
    if (!queued) return
    takeQueuedComposer(conv.key)
    const composer = runtime.thread.composer
    const current = composer.getState().text
    composer.setText(queued.replace || !current.trim() ? queued.text : `${current.trimEnd()} ${queued.text}`)
  }, [queued, runtime])
  useEffect(() => {
    if (!look.ownsComposer) return
    const set = (text: string) => runtime.thread.composer.setText(text)
    composerSetter = set
    if (pendingComposer !== null) {
      set(pendingComposer)
      pendingComposer = null
    }
    return () => {
      if (composerSetter === set) composerSetter = null
    }
  }, [runtime, look.ownsComposer])
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ChatPictures.Provider value={pictures}>
      <RewindRequest.Provider value={running ? null : setRewindTarget}>
      <EditRequest.Provider value={running ? null : setEditTarget}>
      <ForkRequest.Provider value={running ? null : requestFork}>
      {editTarget && <EditReplyModal messageId={editTarget} onClose={() => setEditTarget(null)} />}
      {forkTarget && <ForkCacheModal conv={conv} messageId={forkTarget} onClose={() => setForkTarget(null)} />}
      {rewindTarget && (
        <RewindModal messageId={rewindTarget} onClose={() => setRewindTarget(null)} onDone={(text) => runtime.thread.composer.setText(text)} />
      )}
      <ThreadLookContext.Provider value={look}>
      <AreaAction.Provider value={lookAt}>
      <AgentRef.Provider value={agent}>
      <AgentLabel.Provider value={agentName.toUpperCase()}>
        <ThreadPrimitive.Root
          className="relative flex min-h-0 flex-1 flex-col"
          {...fileDrop.props}
        >
          {!IN_APP && <StageOverlay />}
          <DropOverlay show={fileDrop.over} label="Drop files to attach" />
          {isTabletop && tabletopMode.peekTable && (
            <div className="pointer-events-auto absolute left-1/2 top-3 z-50 -translate-x-1/2">
              <Button
                size="sm"
                variant="secondary"
                icon={<Eye />}
                onClick={() => setTabletopMode({ peekTable: false })}
                title="Restore the chat overlay"
              >
                Chat hidden — Show chat
              </Button>
            </div>
          )}
          <ThreadPrimitive.Viewport
            {...skinSurface('chat-messages')}
            ref={viewport}
            style={
              isTabletop
                ? {
                    opacity: tabletopMode.peekTable ? 0 : chatForeground ? 1 : chatFadeOpacity
                  }
                : undefined
            }
            className={cn(
              'relative min-h-0 flex-1 overflow-y-auto transition-opacity duration-300',
              look.viewport,
              isTabletop && (tabletopMode.peekTable ? 'z-20 pointer-events-none' : 'z-20 pointer-events-auto')
            )}
          >
            <ThreadPrimitive.Empty>
              <EmptyState title={emptyTitle}>{emptyBody}</EmptyState>
            </ThreadPrimitive.Empty>
            <div
              className={cn(look.column, isTabletop && !tabletopMode.peekTable && 'pointer-events-auto')}
              onMouseEnter={isTabletop ? () => setChatHovered(true) : undefined}
              onMouseLeave={isTabletop ? () => setChatHovered(false) : undefined}
            >
              <ThreadMessages />
            </div>
            <ThreadPrimitive.ScrollToBottom className="pointer-events-auto sticky bottom-2 left-full flex h-8 w-8 items-center justify-center border border-line tone-well-80 text-accent hover:border-accent disabled:invisible">
              <ArrowDown className="h-4 w-4" />
            </ThreadPrimitive.ScrollToBottom>
          </ThreadPrimitive.Viewport>
          <div
            ref={bottomBarRef}
            className={cn(
              'relative flex flex-col',
              isTabletop && 'pointer-events-none z-40 [&>*:not(.card-hand)]:pointer-events-auto'
            )}
            onMouseEnter={isTabletop ? () => setChatHovered(true) : undefined}
            onMouseLeave={isTabletop ? () => setChatHovered(false) : undefined}
            onFocusCapture={isTabletop ? () => setChatFocused(true) : undefined}
            onBlurCapture={
              isTabletop
                ? (e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setChatFocused(false)
                  }
                : undefined
            }
          >
            <SummaryCard />
            <CommandOutputCard />
            <TodoBar compact={look.compactBars} />
            {look.divider && <div className="border-t border-line/60" />}
            <DraftFiles />
            <DraftElements />
            <SendOffer agent={agent} onSend={() => runtime.thread.composer.send()} />
            <ComposerReferences />
            <ChatPad conv={conv} running={running} />
            {tabletopMode.showDecks && <ChatHand conv={conv} agent={agent} running={running} />}
            {look.outputs && <OutputTray />}
            <QuickRepliesBar conv={conv} running={running} />
            <Composer running={running} placeholder={placeholder} />
          </div>
        </ThreadPrimitive.Root>
      </AgentLabel.Provider>
      </AgentRef.Provider>
      </AreaAction.Provider>
      </ThreadLookContext.Provider>
      </ForkRequest.Provider>
      </EditRequest.Provider>
      </RewindRequest.Provider>
      </ChatPictures.Provider>
    </AssistantRuntimeProvider>
  )
}
