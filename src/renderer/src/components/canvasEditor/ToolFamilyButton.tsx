import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'
import { useViewPlace } from '../../lib/viewPlace'
import { FloatLayer, NamedIcon } from '../ui'
import { PictureHeading, PictureTile } from './PictureGrid'
import { toolKeyLabel, type ToolFamily } from './toolRegistry'

/** What a toolbar knows about a tool, enough to show it alone or in its family. */
export interface ToolRailTool {
  id: string
  label: string
  icon: string | ReactNode
  shortcut?: string
  description?: string
  mode?: 'modal' | 'stroke' | 'armed' | 'one-shot'
  group?: string
  family?: ToolFamily
  picture?: ReactNode
  /** Its options are in a Slate of their own, not the flyout at its button. */
  optionsSlate?: object | null
}

/** One toolbar slot: a tool on its own, or a family of tools sharing one button. */
export type ToolRailEntry<T extends ToolRailTool> = { tool: T; group?: string } | { family: ToolFamily; tools: T[]; group?: string }

/** A toolbar's slots in order: each family sits where its first tool would. */
export function toolRailEntries<T extends ToolRailTool>(tools: readonly T[]): ToolRailEntry<T>[] {
  const entries: ToolRailEntry<T>[] = []
  const families = new Map<string, { family: ToolFamily; tools: T[]; group?: string }>()
  for (const tool of tools) {
    if (!tool.family) {
      entries.push({ tool, group: tool.group })
      continue
    }
    const known = families.get(tool.family.id)
    if (known) known.tools.push(tool)
    else {
      const entry = { family: tool.family, tools: [tool], group: tool.group }
      families.set(tool.family.id, entry)
      entries.push(entry)
    }
  }
  return entries
}

export const toolTitle = (tool: ToolRailTool): string =>
  [
    toolKeyLabel(tool) ? `${tool.label} (${toolKeyLabel(tool)})` : tool.label,
    tool.description,
    tool.mode === 'armed' ? 'Left-click places · right-click lets go of what it holds, or leaves the tool' : undefined
  ]
    .filter(Boolean)
    .join(' — ')

/** A tool's icon at toolbar size. */
export function ToolIcon({ icon }: { icon: ToolRailTool['icon'] }) {
  return typeof icon === 'string' ? (
    <NamedIcon name={icon} className="h-3 w-3 shrink-0" />
  ) : (
    <span className="flex h-3 w-3 shrink-0 items-center justify-center [&>svg]:h-3 [&>svg]:w-3">{icon}</span>
  )
}

export const TOOL_BUTTON = 'inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold transition-colors'
export const toolButtonLook = (active: boolean) => (active ? 'border-accent bg-accent text-on-accent' : 'border-transparent text-dim hover:text-ink')

/** The mark on a tool button whose tool needs something first (its notice is the button's tooltip). */
export function NoticeMark() {
  return <span aria-hidden className="pointer-events-none absolute -right-0.5 -top-0.5 h-1.5 w-1.5 bg-warn" />
}

/** A tool's tooltip, with its notice first when it has one. */
export const noticedTitle = (tool: ToolRailTool, notice: string | null): string => (notice ? `${notice} — ${toolTitle(tool)}` : toolTitle(tool))

/** The armed mark on an active armed tool's button. */
export function ArmedDot() {
  return <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-on-accent/90" title="Armed — right-click leaves" />
}

/**
 * One toolbar button for a family of tools. It shows the family's active tool, else the last one used, and clicking
 * it picks that tool; its chevron or a right-click opens a picture grid of the whole family.
 */
export function ToolFamilyButton<T extends ToolRailTool>({
  family,
  tools,
  activeId,
  onPick,
  noticeOf,
  onOpen
}: {
  family: ToolFamily
  tools: readonly T[]
  activeId: string | null
  onPick: (tool: T) => void
  /** What a tool needs first, if anything (marked on the button). */
  noticeOf?: (tool: T) => string | null
  /** Opens the active tool's flyout instead of the family's own grid (the tool bar does, while one of the family is active). */
  onOpen?: () => void
}) {
  const [lastId, setLastId] = useViewPlace<string>(`toolFamily.${family.id}`, tools[0]?.id ?? '')
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLDivElement>(null)
  const active = tools.find((t) => t.id === activeId) ?? null
  const shown = active ?? tools.find((t) => t.id === lastId) ?? tools[0]
  useEffect(() => {
    if (active && active.id !== lastId) setLastId(active.id)
  }, [active, lastId, setLastId])
  if (!shown) return null
  const notice = noticeOf?.(shown) ?? tools.map((t) => noticeOf?.(t) ?? null).find(Boolean) ?? null
  const pick = (tool: T) => {
    setOpen(false)
    onPick(tool)
  }
  return (
    <div
      ref={anchor}
      className="relative flex items-center"
      onContextMenu={(e) => {
        e.preventDefault()
        if (onOpen) onOpen()
        else setOpen(true)
      }}
    >
      <button type="button" title={noticedTitle(shown, notice)} onClick={() => onPick(shown)} className={cn(TOOL_BUTTON, 'relative pr-1', toolButtonLook(Boolean(active)))}>
        <ToolIcon icon={shown.icon} />
        <span>{shown.label}</span>
        {active?.mode === 'armed' && <ArmedDot />}
        {notice && <NoticeMark />}
      </button>
      <button
        type="button"
        title={`${family.label}: all ${tools.length} tools (right-click)`}
        onClick={() => (onOpen ? onOpen() : setOpen((v) => !v))}
        className={cn('inline-flex h-6 w-4 shrink-0 cursor-pointer items-center justify-center border-y border-r transition-colors', toolButtonLook(Boolean(active)))}
      >
        <ChevronDown className="h-2.5 w-2.5" />
      </button>
      {open && (
        <FloatLayer anchor={anchor} onClose={() => setOpen(false)} side="bottom" align="start" className="p-0">
          <PictureHeading>{family.label}</PictureHeading>
          <div className="flex max-w-[360px] flex-wrap gap-1 p-1.5">
            {tools.map((t) => (
              <PictureTile
                key={t.id}
                picture={t.picture ?? <ToolIcon icon={t.icon} />}
                label={t.label}
                hint={[noticeOf?.(t), t.description].filter(Boolean).join(' — ')}
                shortcut={toolKeyLabel(t)}
                active={t.id === activeId}
                mark={noticeOf?.(t) ? <NoticeMark /> : undefined}
                onPick={() => pick(t)}
              />
            ))}
          </div>
        </FloatLayer>
      )}
    </div>
  )
}

