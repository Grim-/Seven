import { toolKeyLabel, type ToolFix } from './toolRegistry'
import { ToolNotice } from './ToolNotice'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'
import { STUDIO_BAR_FRAME } from './CanvasStudio'
import { FloatLayer } from '../ui'
import { PictureHeading, PictureTile } from './PictureGrid'
import { ArmedDot, NoticeMark, TOOL_BUTTON, ToolFamilyButton, ToolIcon, noticedTitle, toolButtonLook, toolRailEntries, type ToolRailTool } from './ToolFamilyButton'

export type StudioToolRailItem = ToolRailTool

/**
 * The tool bar of a canvas studio, shared by Map Studio and World Studio: one button per tool, tools of one family
 * sharing one button (`ToolFamilyButton`). The active tool's controls hang from its button in a flyout that opens when
 * the tool is picked, closes when the canvas is used, and reopens from the button's chevron; a family's flyout shows
 * the family's tools first.
 */
export function StudioToolRail<T extends StudioToolRailItem>({
  tools,
  activeToolId,
  onSelectTool,
  onReopenSlate,
  noticeOf,
  fixOf,
  flyoutOf,
  statusOf,
  className
}: {
  tools: readonly T[]
  activeToolId: string | null
  onSelectTool: (tool: T) => void
  /** Reopens the active tool's `ToolOptionsSlate` if the user closed it while staying in the tool. */
  onReopenSlate?: () => void
  /** What a tool needs first, if anything (marked on its button). */
  noticeOf?: (tool: T) => string | null
  /** The action that clears a tool's notice, shown with it on the canvas while the tool is active. */
  fixOf?: (tool: T) => ToolFix | null
  /** The active tool's controls, or null when it has none. */
  flyoutOf?: (tool: T, close: () => void) => ReactNode
  /** A short line saying what the active tool is doing. */
  statusOf?: (tool: T) => ReactNode
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLDivElement>(null)
  const active = tools.find((t) => t.id === activeToolId) ?? null
  const close = () => setOpen(false)
  const controls = active && !active.optionsSlate ? (flyoutOf?.(active, close) ?? null) : null
  const hasControls = controls !== null
  const hasSlate = Boolean(active?.optionsSlate && onReopenSlate)
  const activeNotice = active ? (noticeOf?.(active) ?? null) : null
  useEffect(() => {
    setOpen(hasControls)
    // Opens when a tool with inline flyout controls is picked; tools with optionsSlate open their persistent Slate instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeToolId])
  if (!tools.length) return null
  const entries = toolRailEntries(tools)
  const flyout = (family: readonly T[] | null) =>
    open &&
    active && (
      <FloatLayer anchor={anchor} onClose={close} side="bottom" align="start" className="w-[392px] p-0">
        {family && family.length > 1 && (
          <>
            <PictureHeading>{active.family?.label ?? active.label}</PictureHeading>
            <div className="flex flex-wrap gap-1 p-1.5">
              {family.map((t) => (
                <PictureTile
                  key={t.id}
                  picture={t.picture ?? <ToolIcon icon={t.icon} />}
                  label={t.label}
                  hint={[noticeOf?.(t), t.description].filter(Boolean).join(' — ')}
                  shortcut={toolKeyLabel(t)}
                  active={t.id === active.id}
                  mark={noticeOf?.(t) ? <NoticeMark /> : undefined}
                  onPick={() => {
                    close()
                    onSelectTool(t)
                  }}
                />
              ))}
            </div>
          </>
        )}
        {statusOf && <div className="border-b border-line/40 px-2.5 py-1 font-data text-[10.5px] text-dim">{statusOf(active)}</div>}
        {controls && <div className="max-h-[min(70vh,640px)] overflow-y-auto">{controls}</div>}
      </FloatLayer>
    )
  return (
    <div className={cn(STUDIO_BAR_FRAME, 'relative flex-wrap gap-1', className)}>
      {active && !open && activeNotice && <ToolNotice notice={activeNotice} fix={fixOf?.(active) ?? null} />}
      {entries.map((entry, idx) => {
        const prev = idx > 0 ? entries[idx - 1] : null
        const needsDivider = Boolean(prev && entry.group && prev.group && entry.group !== prev.group)
        const members = 'family' in entry ? entry.tools : [entry.tool]
        const holdsActive = Boolean(active && members.some((m) => m.id === active.id))
        const canOpenFlyout = holdsActive && (hasControls || members.length > 1)
        const canOpen = canOpenFlyout || (holdsActive && hasSlate)
        const handleChevron = () => {
          if (hasSlate) onReopenSlate?.()
          if (canOpenFlyout) setOpen((v) => !v)
        }
        return (
          <Fragment key={'family' in entry ? entry.family.id : entry.tool.id}>
            {needsDivider && <span aria-hidden className="mx-0.5 h-4 w-px bg-line/45" />}
            <div ref={holdsActive ? anchor : undefined} className="relative flex items-center">
              {'family' in entry ? (
                <ToolFamilyButton
                  family={entry.family}
                  tools={entry.tools}
                  activeId={activeToolId}
                  onPick={onSelectTool}
                  noticeOf={noticeOf}
                  onOpen={canOpen ? handleChevron : undefined}
                />
              ) : (
                <>
                  <button
                    type="button"
                    title={noticedTitle(entry.tool, noticeOf?.(entry.tool) ?? null)}
                    onClick={() => onSelectTool(entry.tool)}
                    className={cn(TOOL_BUTTON, 'relative', canOpen && 'pr-1', toolButtonLook(holdsActive))}
                  >
                    <ToolIcon icon={entry.tool.icon} />
                    <span>{entry.tool.label}</span>
                    {holdsActive && entry.tool.mode === 'armed' && <ArmedDot />}
                    {noticeOf?.(entry.tool) && <NoticeMark />}
                  </button>
                  {canOpen && (
                    <button
                      type="button"
                      title={`${entry.tool.label}: its controls`}
                      onClick={handleChevron}
                      className={cn('inline-flex h-6 w-4 shrink-0 cursor-pointer items-center justify-center border-y border-r transition-colors', toolButtonLook(true))}
                    >
                      <ChevronDown className="h-2.5 w-2.5" />
                    </button>
                  )}
                </>
              )}
              {holdsActive && flyout('family' in entry ? entry.tools : null)}
            </div>
          </Fragment>
        )
      })}
    </div>
  )
}
