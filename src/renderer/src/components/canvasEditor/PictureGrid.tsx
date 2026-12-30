import { useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'
import { FloatLayer, SearchBar, ToggleChips, VirtualList } from '../ui'

/** One choice shown as a picture: what it is called, what it does and its key. */
export interface PictureChoice<V extends string = string> {
  value: V
  label: string
  picture: ReactNode
  hint?: string
  shortcut?: string
  /** A small mark over its picture (what kind of choice it is). */
  mark?: ReactNode
  /** The choice it is a variant of (Brush, for each of Brush's shapes): variants of one sit together under its name, and it is named as both. */
  variantOf?: string
}

/** A choice's full name: with what it is a variant of. */
export const pictureChoiceName = (c: PictureChoice): string => (c.variantOf ? `${c.variantOf} · ${c.label}` : c.label)

/** The heading of a group of pictures (a grid, a flyout section). */
export function PictureHeading({ children }: { children: ReactNode }) {
  return <div className="border-b border-line/50 px-2.5 py-1.5 font-label text-[10px] font-bold caps-10 text-accent">{children}</div>
}

/** A titled part of a flyout or panel: its heading over its contents. */
export function PictureSection({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section>
      <PictureHeading>{title}</PictureHeading>
      <div className="flex flex-col gap-1.5 p-1.5">{children}</div>
    </section>
  )
}

/**
 * One row of settings side by side, wrapping when it runs out of room: picture buttons, switches and scrub numbers.
 * `grid` lays them in two even columns, each control as wide as its column (a lone last one across both), for a panel
 * of its own; a control spanning both says so itself (`col-span-2`). `line` keeps them all on one line, sharing it evenly.
 */
export function PictureStrip({ grid = false, line = false, children }: { grid?: boolean; line?: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        'border-b border-line/50 p-1.5',
        line
          ? 'flex items-center gap-1 [&>*]:min-w-0 [&>*]:flex-1'
          : grid
          ? 'grid grid-cols-2 items-center gap-1 [&>*:last-child:nth-child(odd)]:col-span-2 [&>*]:w-full [&>*]:min-w-0'
          : 'flex flex-wrap items-center gap-1'
      )}
    >
      {children}
    </div>
  )
}

/** A picture tile in a grid: its drawing, name and key, lit when it is the current one. */
export function PictureTile({
  picture,
  label,
  hint,
  shortcut,
  active,
  mark,
  onPick
}: {
  picture: ReactNode
  label: string
  hint?: string
  shortcut?: string
  active: boolean
  /** A small mark over the picture (a notice). */
  mark?: ReactNode
  onPick: (e: MouseEvent) => void
}) {
  return (
    <button
      type="button"
      title={[shortcut ? `${label} (${shortcut})` : label, hint].filter(Boolean).join(' — ')}
      onClick={onPick}
      className={cn(
        'relative flex w-[84px] cursor-pointer flex-col items-stretch gap-1 border p-1 text-left transition-colors',
        active ? 'border-accent bg-accent/12' : 'border-line/40 tone-well-40 hover:border-accent/60'
      )}
    >
      <span className="flex h-12 items-center justify-center tone-well-70 text-dim [&>svg]:h-10 [&>svg]:w-16">
        {picture}
        {mark}
      </span>
      <span className="flex items-baseline justify-between gap-1">
        <span className={cn('truncate font-ui text-[10px] font-semibold', active ? 'text-accent' : 'text-ink')}>{label}</span>
        {shortcut && <span className="font-data text-[9px] text-faint">{shortcut}</span>}
      </span>
    </button>
  )
}

/** A grid of picture tiles under a heading. */
export function PictureGrid<V extends string>({ title, choices, value, onPick }: { title: string; choices: readonly PictureChoice<V>[]; value: V | null; onPick: (value: V) => void }) {
  const variantsOf = [...new Set(choices.flatMap((c) => (c.variantOf ? [c.variantOf] : [])))]
  const plain = choices.filter((c) => !c.variantOf)
  return (
    <>
      <PictureHeading>{title}</PictureHeading>
      {variantsOf.map((of) => (
        <div key={of} className="border-b border-line/40">
          <div className="px-2.5 pt-1.5 font-label text-[9px] caps-10 text-faint">{of}</div>
          <PictureTiles choices={choices.filter((c) => c.variantOf === of)} value={value} onPick={onPick} />
        </div>
      ))}
      {plain.length > 0 && <PictureTiles choices={plain} value={value} onPick={onPick} />}
    </>
  )
}

/** Picture tiles side by side, the current one lit. */
export function PictureTiles<V extends string>({
  choices,
  value,
  values,
  fill = false,
  onPick
}: {
  /** As many across as its panel has room for, instead of a flyout's width. */
  fill?: boolean
  choices: readonly PictureChoice<V>[]
  value: V | null
  /** Several lit at once (a brush's mix); `value` is then unused. */
  values?: readonly V[]
  /** `add`: picked with Ctrl (or ⌘) held, to add it to what is picked rather than replace it. */
  onPick: (value: V, add: boolean) => void
}) {
  return (
    <div className={cn('flex flex-wrap gap-1 p-1.5', !fill && 'max-w-[360px]')}>
      {choices.map((c) => (
        <PictureTile key={c.value} picture={c.picture} label={c.label} hint={c.hint} shortcut={c.shortcut} mark={c.mark} active={values ? values.includes(c.value) : c.value === value} onPick={(e) => onPick(c.value, e.ctrlKey || e.metaKey)} />
      ))}
    </div>
  )
}

/** A choice's tooltip: its name, its key and what it does. */
const pictureTip = (c: PictureChoice): string => [c.shortcut ? `${c.label} (${c.shortcut})` : c.label, c.hint].filter(Boolean).join(' — ')

/** A `PictureRail` row's height in pixels: its picture (`h-9`) and the gap under it. */
const RAIL_ROW_PX = 38

/** Picture choices as a thin, scrolling column of pictures alone, one per line, the picked ones lit; each one's name is its tooltip. Only those in view are made. */
export function PictureRail<V extends string>({
  choices,
  values,
  onPick
}: {
  choices: readonly PictureChoice<V>[]
  /** The ones lit. */
  values: readonly V[]
  /** `add`: picked with Ctrl (or ⌘) held, to add it to what is picked rather than replace it. */
  onPick: (value: V, add: boolean) => void
}) {
  const scroller = useRef<HTMLDivElement>(null)
  return (
    <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto py-1">
      <VirtualList count={choices.length} scroller={scroller} estimate={RAIL_ROW_PX} measure={false} keyOf={(i) => choices[i]?.value ?? i}>
        {(i) => {
          const c = choices[i]
          if (!c) return null
          return (
            <button
              type="button"
              title={pictureTip(c)}
              aria-label={c.label}
              onClick={(e) => onPick(c.value, e.ctrlKey || e.metaKey)}
              className={cn(
                // The picture fills its square whatever size it was made at.
                'relative mx-auto flex h-9 w-9 cursor-pointer items-center justify-center overflow-hidden border-2 tone-well-70 text-dim transition-colors [&>*:first-child]:h-full [&>*:first-child]:w-full [&_img]:h-full [&_img]:w-full',
                values.includes(c.value) ? 'border-accent' : 'border-transparent hover:border-accent/60'
              )}
            >
              {c.picture}
              {c.mark}
            </button>
          )
        }}
      </VirtualList>
    </div>
  )
}

/** Every choice at once as small picture buttons with their keys, each one click away; its name is its tooltip. Takes a whole line of a `PictureStrip`. */
export function PictureIcons<V extends string>({ title, choices, value, onPick }: { title: string; choices: readonly PictureChoice<V>[]; value: V | null; onPick: (value: V) => void }) {
  return (
    <div role="group" aria-label={title} className="col-span-2 flex w-full flex-wrap gap-0.5">
      {choices.map((c) => {
        const active = c.value === value
        return (
          <button
            key={c.value}
            type="button"
            title={pictureTip(c)}
            aria-label={c.label}
            aria-pressed={active}
            onClick={() => onPick(c.value)}
            className={cn(
              'flex h-7 cursor-pointer items-center gap-0.5 border px-1 transition-colors [&>svg]:h-5 [&>svg]:w-8',
              active ? 'border-accent bg-accent/14 text-accent' : 'border-line/40 tone-well-60 text-dim hover:border-accent/60'
            )}
          >
            {c.picture}
            {c.shortcut && <span className={cn('font-data text-[9px]', active ? 'text-accent' : 'text-faint')}>{c.shortcut}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** A choice a {@link PictureLibrary} can find: its group and tags are searched with its name. */
export interface LibraryChoice<V extends string = string> extends PictureChoice<V> {
  group: string
  tags?: readonly string[]
}

/** Finding among many picture choices by name, group and tag, and narrowing by group: the ones `shown`, and the `bar` that sets it. */
export function usePictureSearch<V extends string>(choices: readonly LibraryChoice<V>[]): { shown: LibraryChoice<V>[]; bar: ReactNode } {
  const [query, setQuery] = useState('')
  const [groups, setGroups] = useState<string[]>([])
  const q = query.trim().toLowerCase()
  const shown = choices.filter(
    (c) => (groups.length === 0 || groups.includes(c.group)) && (!q || [c.label, c.group, ...(c.tags ?? [])].some((t) => t.toLowerCase().includes(q)))
  )
  const groupNames = [...new Set(choices.map((c) => c.group))]
  const bar = (
    <div className="flex shrink-0 flex-col gap-1.5 p-1.5">
      <SearchBar value={query} onChange={setQuery} placeholder="Search by name or tag" />
      {groupNames.length > 1 && <ToggleChips options={groupNames.map((g) => ({ value: g }))} value={groups} onChange={setGroups} />}
    </div>
  )
  return { shown, bar }
}

/** A large set of picture choices: searched by name, group and tag, narrowed by group, with the recently used first. */
export function PictureLibrary<V extends string>({
  title,
  choices,
  value,
  values,
  recent = [],
  fill = false,
  onPick
}: {
  /** Heading over the library; left out where the flyout already names it. */
  title?: string
  /** Fills the height it is given (a panel's rail), its pictures scrolling, instead of a short flyout list. */
  fill?: boolean
  choices: readonly LibraryChoice<V>[]
  value: V | null
  /** Several lit at once (a brush's mix); `value` is then unused. */
  values?: readonly V[]
  /** Values used lately, newest first. */
  recent?: readonly V[]
  /** `add`: picked with Ctrl (or ⌘) held, to add it to what is picked rather than replace it. */
  onPick: (value: V, add: boolean) => void
}) {
  const { shown, bar } = usePictureSearch(choices)
  const lately = recent.map((v) => shown.find((c) => c.value === v)).filter((c): c is LibraryChoice<V> => Boolean(c))
  const list = (some: readonly LibraryChoice<V>[]) => <PictureTiles fill={fill} choices={some} value={value} values={values} onPick={onPick} />
  return (
    <div className={cn(fill && 'flex h-full min-h-0 flex-col')}>
      {title && <PictureHeading>{title}</PictureHeading>}
      {bar}
      <div className={cn('overflow-y-auto border-y border-line/40 tone-well-40', fill ? 'min-h-0 flex-1' : 'max-h-72')}>
        {lately.length > 0 && (
          <>
            <div className="px-2.5 pt-1 font-label text-[9px] caps-10 text-faint">Recent</div>
            {list(lately)}
          </>
        )}
        {shown.length > 0 ? list(shown) : <div className="px-2.5 py-3 font-ui text-[11px] text-faint">Nothing matches.</div>}
      </div>
    </div>
  )
}

/**
 * A Slate's body in two sides: its `library` (a `PictureLibrary` with `fill`) always in view down the left, and what is
 * done with the pick filling the rest. The right side says how tall it is where the Slate doesn't; the library scrolls beside it.
 * `thin` is just wide enough for a `PictureRail`.
 */
export function LibrarySplit({ library, thin = false, children }: { library: ReactNode; thin?: boolean; children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 font-ui">
      <div className={cn('relative shrink-0 border-r border-line/45 tone-well-40', thin ? 'w-13' : 'w-[196px]')}>
        <div className="absolute inset-0 flex flex-col">{library}</div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  )
}

/**
 * One toolbar button for a set of choices drawn as pictures: it shows the current one's picture and name (or, with
 * `icon`, is that small square icon button: an add button), and clicking (or right-clicking) it opens the grid of all.
 */
export function PictureGridButton<V extends string>({
  title,
  choices,
  value,
  onChange,
  footer,
  icon
}: {
  title: string
  choices: readonly PictureChoice<V>[]
  value: V | null
  onChange: (value: V) => void
  /** Controls shown under the grid that tune the current choice. */
  footer?: ReactNode
  /** Drawn as this square icon button instead of the current choice (picking adds rather than changes). */
  icon?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLDivElement>(null)
  const current = choices.find((c) => c.value === value) ?? choices[0]
  if (!current) return null
  const openGrid = {
    onClick: () => setOpen((v) => !v),
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault()
      setOpen(true)
    }
  }
  return (
    <div ref={anchor} className="relative flex items-center">
      {icon ? (
        <button type="button" title={title} {...openGrid} className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border border-line/60 tone-well-70 text-dim hover:border-accent hover:text-accent">
          {icon}
        </button>
      ) : (
        <PictureChoiceFace title={`${title}: ${pictureChoiceName(current)}${current.hint ? ` — ${current.hint}` : ''}`} picture={current.picture} label={pictureChoiceName(current)} {...openGrid} />
      )}
      {open && (
        <FloatLayer anchor={anchor} onClose={() => setOpen(false)} side="bottom" align="start" className="p-0">
          <PictureGrid
            title={title}
            choices={choices}
            value={value}
            onPick={(v) => {
              onChange(v)
              if (!footer) setOpen(false)
            }}
          />
          {footer && <div className="flex flex-col gap-2 border-t border-line/50 p-2">{footer}</div>}
        </FloatLayer>
      )}
    </div>
  )
}

/**
 * The face of a button showing a current choice: its picture, its name and an arrow, opening the choices. `large`
 * makes it a whole row of its panel with a bigger picture (what a tool is working with, in its Slate).
 */
function PictureChoiceFace({
  title,
  picture,
  label,
  large = false,
  onClick,
  onContextMenu
}: {
  title: string
  picture: ReactNode
  label: string
  large?: boolean
  onClick: () => void
  onContextMenu: (e: MouseEvent) => void
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      onContextMenu={onContextMenu}
      className={cn(
        'inline-flex min-w-0 flex-1 cursor-pointer items-center border border-line/60 tone-well-70 hover:border-accent',
        large ? 'h-14 gap-2.5 pl-1.5 pr-2.5' : 'h-7 gap-1.5 pl-1 pr-1.5'
      )}
    >
      <span
        className={cn(
          'flex shrink-0 items-center justify-center text-dim',
          large ? 'h-11 w-16 tone-well-70 [&>svg]:h-11 [&>svg]:w-16' : 'h-5 w-8 [&>svg]:h-5 [&>svg]:w-8',
          picture === null && 'border border-dashed border-line/60'
        )}
      >
        {picture}
      </span>
      <span className={cn('min-w-0 flex-1 truncate text-left font-ui font-semibold', picture === null ? 'text-faint' : 'text-ink', large ? 'text-[12.5px]' : 'text-[10.5px]')}>
        {label}
      </span>
      <ChevronDown className={cn('shrink-0 text-faint', large ? 'h-4 w-4' : 'h-3 w-3')} />
    </button>
  )
}

/**
 * One row showing what is picked from a large set of picture choices (its picture and name; with several, the first's
 * picture and all their names). Clicking (or right-clicking) it opens the searchable {@link PictureLibrary} beside it;
 * a pick replaces what is picked and closes it, a Ctrl-pick adds or removes one and leaves it open.
 */
export function PictureLibraryButton<V extends string>({
  title,
  choices,
  values,
  recent,
  empty,
  onPick
}: {
  title: string
  choices: readonly LibraryChoice<V>[]
  /** What is picked now, first shown first. */
  values: readonly V[]
  recent?: readonly V[]
  /** What the row says while nothing is picked. */
  empty: string
  onPick: (value: V, add: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLDivElement>(null)
  const held = values.map((v) => choices.find((c) => c.value === v)).filter((c): c is LibraryChoice<V> => Boolean(c))
  const label = held.length ? held.map((c) => c.label).join(', ') : empty
  return (
    <div ref={anchor} className="flex p-1.5">
      <PictureChoiceFace
        large
        title={`${title}: ${label} — Ctrl-click a picture to add it`}
        picture={held[0]?.picture ?? null}
        label={label}
        onClick={() => setOpen((v) => !v)}
        onContextMenu={(e) => {
          e.preventDefault()
          setOpen(true)
        }}
      />
      {open && (
        <FloatLayer anchor={anchor} onClose={() => setOpen(false)} side="bottom" align="start" className="w-[440px] p-0">
          <PictureLibrary
            title={title}
            choices={choices}
            value={null}
            values={values}
            recent={recent}
            onPick={(value, add) => {
              onPick(value, add)
              if (!add) setOpen(false)
            }}
          />
        </FloatLayer>
      )}
    </div>
  )
}

/** An on/off setting shown as its picture and name; lit while on. */
export function PictureSwitch({ picture, label, hint, on, onChange }: { picture: ReactNode; label: string; hint?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      title={`${label}: ${on ? 'on' : 'off'}${hint ? ` — ${hint}` : ''}`}
      onClick={() => onChange(!on)}
      className={cn(
        'inline-flex h-7 cursor-pointer items-center gap-1.5 border pl-1 pr-1.5 transition-colors',
        on ? 'border-accent bg-accent/12 text-ink' : 'border-line/60 tone-well-70 text-faint hover:border-accent/60'
      )}
    >
      <span className="flex h-5 w-8 shrink-0 items-center justify-center [&>svg]:h-5 [&>svg]:w-8">{picture}</span>
      <span className="font-ui text-[10.5px] font-semibold">{label}</span>
    </button>
  )
}
