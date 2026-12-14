import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronsUpDown, EyeOff, LayoutGrid, Rows3 } from 'lucide-react'
import { SlateContainer, type SlateResizeEdge } from '../entries/EntrySlate'
import { ErrorBoundary, openMenu, type MenuItem } from '../ui'
import { frontOf, stackOf, useScreenSlates, type ScreenSlate } from '../../store/screenSlates'
import { useDashboards } from '../../store/dashboards'
import { slateBodyUi } from './slates'
import { onScreen, resizeFrame } from '../../lib/slateFrame'
import { computeSnapRect, detectSnapZone, SNAP_ZONES_MENU, type SlateSnapZone } from '../../lib/slateSnap'

/** Where each open slate is on screen, so one dropped on another can join its stack. */
const headers = new Map<string, () => DOMRect | null>()

function stackTargetAt(id: string, x: number, y: number): string | null {
  for (const [other, rect] of headers) {
    if (other === id) continue
    const at = rect()
    if (at && x >= at.left && x <= at.right && y >= at.top && y <= at.bottom) return other
  }
  return null
}

/** The workspace the slates snap inside: everything between the title bar and the taskbar. */
function surface(): DOMRect {
  return document.getElementById('seven-main-workspace')?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight)
}

/** What a drag in progress is about to do, so the zone it would snap to and the stack it would join can show. */
interface DragFeedback {
  id: string
  snap: SlateSnapZone | null
  onto: string | null
}

function SlateWindow({
  slate,
  feedback,
  onFeedback
}: {
  slate: ScreenSlate
  feedback: DragFeedback | null
  onFeedback: (next: DragFeedback | null) => void
}) {
  const place = useScreenSlates((s) => s.place)
  const raise = useScreenSlates((s) => s.raise)
  const toggle = useScreenSlates((s) => s.toggle)
  const close = useScreenSlates((s) => s.close)
  const slates = useScreenSlates((s) => s.slates)
  const members = useMemo(() => stackOf(slates, slate), [slates, slate])
  const dashboards = useDashboards((s) => s.list)
  const isFramelessWidget = useMemo(() => {
    if (slate.body.kind !== 'widget') return false
    const boardId = typeof slate.body.dashboardId === 'string' ? slate.body.dashboardId : ''
    const widgetId = typeof slate.body.widgetId === 'string' ? slate.body.widgetId : ''
    const widget = dashboards.find((d) => d.id === boardId)?.widgets.find((w) => w.id === widgetId)
    return Boolean(widget && widget.source.kind === 'tool' && widget.source.tool === 'speaking_head')
  }, [slate.body, dashboards])
  const header = useRef<HTMLDivElement>(null)
  const ui = slateBodyUi(slate.body)

  useEffect(() => {
    headers.set(slate.id, () => header.current?.getBoundingClientRect() ?? null)
    return () => {
      headers.delete(slate.id)
    }
  }, [slate.id])

  /**
   * The header bar: a click folds the slate down to its bar (or opens it again), a drag moves it.
   * Dropped at a window edge or corner it snaps to that half or quarter (the top edge fills the
   * workspace); dropped on another slate it joins that stack. Hold Alt to place it freely.
   */
  const drag = (e: ReactPointerEvent) => {
    if (e.button !== 0) return
    if ((e.target as HTMLElement).closest('button, [role="button"], input, textarea, select, a')) return
    const start = { x: e.clientX, y: e.clientY }
    const from = onScreen(slate)
    const before = slate.restore ?? { w: slate.w, h: slate.h }
    let base = { x: from.x, y: from.y }
    let moved = false
    let snap: SlateSnapZone | null = null
    let onto: string | null = null

    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x
      const dy = ev.clientY - start.y
      if (!moved) {
        if (Math.abs(dx) <= 4 && Math.abs(dy) <= 4) return
        moved = true
        if (slate.snapped && slate.restore) {
          // Dragging out of a zone gives the slate its old size back, still under the pointer.
          const share = (start.x - from.x) / Math.max(1, from.w)
          base = { x: start.x - slate.restore.w * share, y: from.y }
          place(slate.id, { w: slate.restore.w, h: slate.restore.h, snapped: null, restore: null })
        }
      }
      const room = surface()
      snap = ev.altKey ? null : detectSnapZone(ev.clientX - room.left, ev.clientY - room.top, { w: room.width, h: room.height })
      onto = snap ? null : stackTargetAt(slate.id, ev.clientX, ev.clientY)
      const at = onScreen({ ...from, x: base.x + dx, y: base.y + dy })
      place(slate.id, { maximized: false, x: at.x, y: at.y })
      onFeedback({ id: slate.id, snap, onto })
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      onFeedback(null)
      if (!moved) {
        place(slate.id, { expanded: !slate.expanded })
        return
      }
      if (snap) {
        snapTo(snap, before)
        return
      }
      if (onto) useScreenSlates.getState().stackOnto(slate.id, onto)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const snapTo = (zone: SlateSnapZone, before = slate.restore ?? { w: slate.w, h: slate.h }) => {
    const room = surface()
    const r = computeSnapRect(zone, { w: room.width, h: room.height })
    place(slate.id, { maximized: false, expanded: true, x: room.left + r.x, y: room.top + r.y, w: r.w, h: r.h, snapped: zone, restore: before })
  }

  const resize = (e: ReactPointerEvent, edge: SlateResizeEdge) =>
    resizeFrame(e, edge, slate, (patch) => place(slate.id, { maximized: false, snapped: null, restore: null, ...patch }), { w: 320, h: 220 })

  const own: MenuItem[] = [
    { label: slate.expanded ? 'Fold to its bar' : 'Open it out', icon: <ChevronsUpDown />, onSelect: () => place(slate.id, { expanded: !slate.expanded }) },
    {
      label: 'Snap to…',
      icon: <LayoutGrid />,
      children: [
        ...SNAP_ZONES_MENU.map((z) => ({ label: `${z.label}${slate.snapped === z.zone ? '  ✓' : ''}`, onSelect: () => snapTo(z.zone) })),
        ...(slate.snapped && slate.restore
          ? [{ label: 'Back to its own size', onSelect: () => place(slate.id, { w: slate.restore!.w, h: slate.restore!.h, snapped: null, restore: null }) }]
          : [])
      ]
    },
    { label: 'Put away', icon: <EyeOff />, onSelect: () => toggle(slate.id) },
    ...(slate.stack ? [{ label: 'Take out of this stack', icon: <Rows3 />, onSelect: () => useScreenSlates.getState().unstack(slate.id) }] : []),
    { label: 'Close this slate', danger: true, onSelect: () => close(slate.id) }
  ]

  const menu = (e: React.MouseEvent) => {
    if (ui?.onMenu) return ui.onMenu(e, slate, own)
    openMenu(e, slate.title, own)
  }

  const Body = ui?.Body
  const at = onScreen(slate)

  return (
    <div
      onPointerDownCapture={() => raise(slate.id)}
      style={
        slate.maximized
          ? { left: 0, top: 0, right: 0, bottom: 0, zIndex: slate.z }
          : { left: at.x, top: at.y, zIndex: slate.z }
      }
      className="pointer-events-auto absolute"
    >
      <div ref={header} onContextMenu={menu}>
        <SlateContainer
          title={slate.title}
          tag={ui?.tag ?? 'SLATE'}
          expanded={slate.expanded}
          maximized={slate.maximized}
          chrome={isFramelessWidget ? 'ghost' : 'slate'}
          interacting={feedback?.id === slate.id}
          stackHighlight={feedback?.onto === slate.id}
          fillCell={slate.maximized}
          flush
          width={slate.maximized ? undefined : slate.w}
          height={slate.maximized ? undefined : slate.h}
          stackTabs={
            members.length > 1 ? members.map((m) => ({ id: m.id, title: m.title, active: m.id === slate.id })) : undefined
          }
          onSelectStackTab={(id, shiftKey) =>
            shiftKey ? useScreenSlates.getState().unstack(id) : useScreenSlates.getState().front(id)
          }
          onToggleExpand={() => place(slate.id, { expanded: !slate.expanded })}
          onToggleMaximize={() => place(slate.id, { maximized: !slate.maximized })}
          onHeaderPointerDown={slate.maximized ? undefined : drag}
          onResizePointerDown={slate.maximized ? undefined : resize}
          onMenuClick={menu}
          onShowInPanel={() => toggle(slate.id)}
          onRemove={() => close(slate.id)}
          className={slate.maximized ? 'h-full w-full' : undefined}
        >
          <div className={isFramelessWidget ? 'flex min-h-0 flex-1 flex-col overflow-hidden bg-transparent p-0' : 'flex min-h-0 flex-1 flex-col overflow-hidden bg-bg p-2'}>
            <ErrorBoundary scope="view" label={slate.title} resetKey={slate.id}>
              {Body ? <Body slate={slate} /> : null}
            </ErrorBoundary>
          </div>
        </SlateContainer>
      </div>
    </div>
  )
}

/**
 * The slates kept on top of the workspace: they stay where they are put while the view beneath them
 * changes, stack into one window when dropped on each other, and only go when they are closed.
 */
export function ScreenSlates() {
  const slates = useScreenSlates((s) => s.slates)
  const fronts = useScreenSlates((s) => s.fronts)
  const [feedback, setFeedback] = useState<DragFeedback | null>(null)
  const shown = useMemo(
    () => slates.filter((v) => v.open && frontOf({ slates, fronts }, v).id === v.id),
    [slates, fronts]
  )
  if (!shown.length) return null
  const room = feedback?.snap ? surface() : null
  const zone = feedback?.snap && room ? computeSnapRect(feedback.snap, { w: room.width, h: room.height }) : null
  return (
    // Above the view and the taskbar, below dialogs (z 100+), toasts and menus, so nothing a slate
    // opens can end up hidden behind it. Only the slates themselves take the pointer.
    <div className="pointer-events-none fixed inset-0 z-[90]">
      <AnimatePresence>
        {zone && room && feedback?.snap && (
          <motion.div
            key={feedback.snap}
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.985 }}
            transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
            style={{ left: room.left + zone.x, top: room.top + zone.y, width: zone.w, height: zone.h, zIndex: 1_000_000 }}
            className="pointer-events-none absolute flex items-center justify-center border-2 border-accent bg-accent/12 shadow-[0_0_32px_color-mix(in_srgb,var(--color-accent)_calc(32%*var(--glow)),transparent)] backdrop-blur-[2px]"
          >
            <span className="border border-accent/70 tone-panel-90 px-3 py-1 font-label text-[10.5px] font-bold caps-16 text-accent">SNAP · {zone.label}</span>
          </motion.div>
        )}
      </AnimatePresence>
      {shown.map((slate) => (
        <SlateWindow key={slate.id} slate={slate} feedback={feedback} onFeedback={setFeedback} />
      ))}
    </div>
  )
}
