import { useEffect, useRef, useState } from 'react'
import { Bell, Check, ChevronDown, ChevronRight, ExternalLink, HelpCircle, KeyRound, ListChecks, ShieldAlert, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react'
import type { ApprovalAnswer, ApprovalProps, PendingRequest, UiRequestKind, UiRequestState } from '@shared/types'
import { engine, on } from '../../lib/ipc'
import { openChat } from '../../lib/library'
import { formatRelative } from '../../lib/format'
import { useNow } from '../../lib/useNow'
import { useSessions } from '../../store/sessions'
import { useHasForm } from '../../lib/form'
import { useSheet } from '../../lib/sheet'
import { Button, Sheet, openMenu, type MenuItem } from '../ui'
import { NavButton } from './NavButton'
import { ProblemList, clearProblemsItem } from './ProblemList'
import { NOTIFICATIONS_SHEET, noteFailure, useProblems } from '../../store/problems'
import { UiRequestCard, respondApproval } from '../../registries/ui-requests'

const KIND_ICON: Partial<Record<UiRequestKind, React.ReactNode>> = {
  approval: <ShieldAlert />,
  unlock: <KeyRound />,
  form: <ListChecks />
}

function usePending(): PendingRequest[] {
  const [list, setList] = useState<PendingRequest[]>([])
  useEffect(() => {
    void engine('ui.pending')
      .then(setList)
      .catch(noteFailure('notifications', 'Could not load what is waiting for you'))
    return on('ui.pending', setList)
  }, [])
  return list
}

function Heading({ children, count, aside, onContextMenu }: { children: React.ReactNode; count?: number; aside?: React.ReactNode; onContextMenu?: (e: React.MouseEvent) => void }) {
  return (
    <div onContextMenu={onContextMenu} className="flex items-center gap-2 px-3 pb-1 pt-2.5 font-label text-[10px] font-semibold caps-16 text-accent-soft">
      {children}
      {count !== undefined && count > 0 && <span className="font-normal text-faint">{count}</span>}
      {aside && <span className="ml-auto flex items-center normal-case tracking-normal">{aside}</span>}
    </div>
  )
}

function ProblemsSection({ onGo }: { onGo: (fn: () => void) => void }) {
  const problems = useProblems((s) => s.list)
  const clear = problems.length ? (
    <button onClick={clearProblemsItem.onSelect} title={clearProblemsItem.label} className="flex h-4 w-4 items-center justify-center text-dim hover:text-alert [&>svg]:h-3 [&>svg]:w-3">
      <Trash2 />
    </button>
  ) : null
  return (
    <>
      <Heading count={problems.length} aside={clear} onContextMenu={problems.length ? (e) => openMenu(e, 'Problems', [clearProblemsItem]) : undefined}>
        Problems
      </Heading>
      <ProblemList problems={problems} go={onGo} />
    </>
  )
}

function PendingItem({
  item,
  chatName,
  onGo
}: {
  item: PendingRequest
  chatName: string
  onGo: (fn: () => void) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [sending, setSending] = useState(false)
  const isApproval = item.kind === 'approval'
  const approval = isApproval ? (item.props as ApprovalProps | undefined) : undefined
  const canInline = Boolean(item.props)
  const uiState: UiRequestState | null = item.props
    ? { id: item.id, kind: item.kind, props: item.props, status: 'pending' }
    : null

  const decide = async (decision: ApprovalAnswer['decision']) => {
    if (sending) return
    setSending(true)
    await respondApproval(item.id, decision)
    setSending(false)
  }

  const openThisChat = () => onGo(() => openChat(item.sessionId))

  const menuItems = (): MenuItem[] => {
    const actions: MenuItem[] = []
    if (isApproval) {
      actions.push({ label: 'Allow once', icon: <Check />, onSelect: () => void decide('once') })
      if (approval?.sessionLabel) {
        actions.push({ label: approval.sessionLabel, icon: <ShieldCheck />, onSelect: () => void decide('session') })
      }
      actions.push({ label: 'Deny', icon: <ShieldOff />, danger: true, onSelect: () => void decide('deny') })
    }
    actions.push({ label: `Open ${chatName}`, icon: <ExternalLink />, onSelect: openThisChat })
    return actions
  }

  return (
    <div
      onContextMenu={(e) => openMenu(e, item.label || item.tool || item.kind, menuItems())}
      className="border-b border-line/25 border-l-2 border-l-accent px-3 py-2 transition-colors hover:bg-accent/[0.04]"
    >
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex h-3.5 w-3.5 shrink-0 text-accent [&>svg]:h-3.5 [&>svg]:w-3.5">
          {KIND_ICON[item.kind] ?? <HelpCircle />}
        </span>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => (canInline ? setExpanded((v) => !v) : openThisChat())}
            className="block w-full text-left cursor-pointer"
          >
            <span className="block truncate text-[12.5px] font-medium text-ink phone:text-[14px]">
              {item.label || item.tool || item.kind}
            </span>
            <span className="block truncate text-[11px] text-dim phone:text-[12px]">
              {chatName} · {formatRelative(item.at)}
            </span>
          </button>
          {isApproval && !expanded && approval?.reason && (
            <div className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-dim">{approval.reason}</div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {canInline && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              title={expanded ? 'Hide details' : 'Show details / answer inline'}
              className="flex h-5 w-5 items-center justify-center text-dim hover:text-ink cursor-pointer"
            >
              {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={openThisChat}
            title={`Open ${chatName}`}
            className="flex h-5 w-5 items-center justify-center text-dim hover:text-accent cursor-pointer"
          >
            <ExternalLink className="h-3 w-3" />
          </button>
        </div>
      </div>

      {isApproval && !expanded && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-5.5">
          <Button size="sm" variant="primary" disabled={sending} onClick={() => void decide('once')}>
            Allow once
          </Button>
          {approval?.sessionLabel && (
            <Button size="sm" variant="badge" disabled={sending} onClick={() => void decide('session')}>
              {approval.sessionLabel}
            </Button>
          )}
          <Button size="sm" variant="danger" disabled={sending} onClick={() => void decide('deny')}>
            Deny
          </Button>
        </div>
      )}

      {expanded && uiState && (
        <div className="mt-2 border-t border-line/35 pt-2">
          <UiRequestCard ui={uiState} place="panel" />
        </div>
      )}
    </div>
  )
}

function NotificationList({ pending, onGo }: { pending: PendingRequest[]; onGo: (fn: () => void) => void }) {
  useNow(60_000)
  const sessions = useSessions((s) => s.list)
  const chatTitle = (id: string) => sessions.find((s) => s.id === id)?.title ?? 'a chat'
  return (
    <>
      <ProblemsSection onGo={onGo} />
      <Heading count={pending.length}>Waiting for you</Heading>
      {!pending.length ? (
        <div className="px-3 pb-1 text-[12px] text-faint">Nothing waiting.</div>
      ) : (
        pending.map((p) => <PendingItem key={p.id} item={p} chatName={chatTitle(p.sessionId)} onGo={onGo} />)
      )}
    </>
  )
}

function BellButton({ open, count, onClick }: { open: boolean; count: number; onClick: () => void }) {
  const errors = useProblems((s) => s.list.filter((p) => p.severity === 'error').length)
  const title = [count ? `${count} waiting for you` : '', errors ? `${errors} problem${errors > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ') || 'Notifications'
  return (
    <NavButton label="Notifications" title={title} active={open} lit={count > 0 || errors > 0} onClick={onClick}>
      <Bell />
      {count > 0 && (
        <span className="absolute right-1.5 top-2 flex h-3.5 min-w-3.5 items-center justify-center bg-accent px-0.5 font-data text-[9px] font-bold text-on-accent">{count}</span>
      )}
      {errors > 0 && (
        <span className="absolute left-1.5 top-2 flex h-3.5 min-w-3.5 items-center justify-center bg-alert px-0.5 font-data text-[9px] font-bold text-ink shadow-[0_0_6px_color-mix(in_srgb,var(--color-alert)_calc(100%*var(--glow)),transparent)]">{errors}</span>
      )}
    </NavButton>
  )
}

function DesktopNotifications() {
  const sheet = useSheet(NOTIFICATIONS_SHEET)
  const { open } = sheet
  const setOpen = (on: boolean) => (on ? sheet.show() : sheet.close())
  const box = useRef<HTMLDivElement>(null)
  const pending = usePending()

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node) && !(e.target as HTMLElement | null)?.closest('[data-seven-menu]')) setOpen(false)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', key)
    }
  }, [open])

  const go = (fn: () => void) => {
    setOpen(false)
    fn()
  }

  return (
    <div ref={box} className="relative flex items-stretch">
      <BellButton open={open} count={pending.length} onClick={() => setOpen(!open)} />
      {open && (
        <div className="absolute right-0 bottom-full z-50 mb-2 flex max-h-[70vh] w-[26rem] flex-col border border-line tone-bg-95 shadow-[0_0_24px_color-mix(in_srgb,var(--color-shade)_60%,transparent)] backdrop-blur-[var(--panel-blur)]">
          <div className="min-h-0 flex-1 overflow-y-auto pb-1.5">
            <NotificationList pending={pending} onGo={go} />
          </div>
        </div>
      )}
    </div>
  )
}

function SheetNotifications() {
  const sheet = useSheet(NOTIFICATIONS_SHEET)
  const pending = usePending()
  const go = (fn: () => void) => {
    sheet.close()
    fn()
  }
  return (
    <div className="relative flex items-stretch">
      <BellButton open={sheet.open} count={pending.length} onClick={sheet.toggle} />
      <Sheet open={sheet.open} onClose={sheet.close} title="Notifications" bodyClassName="overflow-y-auto pb-2">
        <NotificationList pending={pending} onGo={go} />
      </Sheet>
    </div>
  )
}

export function NotificationButton() {
  return useHasForm() ? <SheetNotifications /> : <DesktopNotifications />
}
