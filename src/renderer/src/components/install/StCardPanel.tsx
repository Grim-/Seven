import { useState } from 'react'
import { ArrowRight, BookOpen, Download, Maximize2, Minimize2, ImageIcon, ListTree, UserRound, X } from 'lucide-react'
import type { WorldMeta } from '@shared/world'
import { toId } from '@shared/ids'
import type { StMapping } from '@shared/sillytavern'
import { ST_CARD_TEXTS, stCardBox, stCardBoxName, stCardText, stPartFrom, type StCard, type StCardPart, type StCardText } from '@shared/stCard'
import { SHEET_DEFAULT_FIELDS } from '@shared/worldNpcs'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { errorText } from '../../lib/format'
import type { StCardDrop } from '../../store/stImport'
import { Button, Field, Input, Panel, Select, ShellTabs, Toggle, type ShellTab } from '../ui'
import { StFieldsTab } from './StSectionCard'

type Tab = 'sheet' | 'lore' | 'fields'

/** A character card in the importer's list. */
export function StCardRow({ drop, active, onLook, onInclude }: { drop: StCardDrop; active: boolean; onLook: () => void; onInclude: (on: boolean) => void }) {
  return (
    <div
      className={cn(
        'flex items-start gap-2 border-l-2 px-2 py-1.5 transition-colors',
        active ? 'border-l-accent tone-well-70' : 'border-l-transparent hover:tone-well-50',
        !drop.include && 'opacity-55'
      )}
    >
      <span className="pt-0.5">
        <Toggle checked={drop.include} onChange={onInclude} />
      </span>
      <button type="button" onClick={onLook} className="flex min-w-0 flex-1 items-start gap-2 text-left cursor-pointer">
        {drop.image ? (
          <img src={drop.image.url} alt="" className="h-9 w-9 shrink-0 border border-line/50 object-cover" />
        ) : (
          <UserRound className="h-9 w-9 shrink-0 p-2 text-faint" />
        )}
        <span className="flex min-w-0 flex-col">
          <span className="type-eyebrow text-accent">Character card</span>
          <span className="w-full truncate font-ui text-[12px] font-semibold text-ink">{drop.card?.name}</span>
          <span className="w-full truncate font-data text-[10px] text-dim">
            {drop.card ? `a character sheet${drop.card.book.length ? ` · ${drop.card.book.length} lorebook entries` : ''}${drop.image ? ' · portrait' : ''}` : drop.error}
          </span>
        </span>
      </button>
    </div>
  )
}

/** One part of the card as it will be shown, read-only (lorebook entries). */
function Lands({ label, to, text }: { label: string; to: string; text: string }) {
  if (!text.trim()) return null
  return (
    <Panel title={label} meta={to} collapsible defaultOpen={false} className="tone-panel-40" bodyClassName="p-3 tone-well-40">
      <p className="max-h-80 overflow-y-auto whitespace-pre-wrap font-ui text-[12px] leading-relaxed text-ink">{text}</p>
    </Panel>
  )
}

const LEFT_OUT = 'Left out in the importer.'

/**
 * Points the Fields tab's lines for one card text at its new box, or marks them left out. A left-out
 * line keeps its box, so switching it back on finds it again.
 */
function retarget(card: StCard, from: string, to: string | null): StMapping[] {
  return card.mappings.map((m) => {
    if (m.to !== from || m.from.includes(' → ')) return m
    if (to === null) return { ...m, skipped: LEFT_OUT }
    return { ...m, to, skipped: m.skipped === LEFT_OUT ? undefined : m.skipped }
  })
}

/** The Import switch and box name every part of the card gets, so the user decides what goes where. */
function ImportChoice({ on, onOn, box, onBox, list, what }: { on: boolean; onOn: (on: boolean) => void; box?: string; onBox?: (box: string) => void; list: string; what: string }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <Toggle checked={on} onChange={onOn} aria-label={`Import ${what}`} />
      <span className={cn('font-label text-[10px] caps-10', on ? 'text-ok' : 'text-faint')}>{on ? 'Import' : 'Left out'}</span>
      {onBox && on && (
        <>
          <ArrowRight className="h-3 w-3 shrink-0 text-faint" />
          <Input
            value={box ?? ''}
            list={list}
            onChange={(e) => onBox(e.target.value)}
            placeholder="Box name"
            aria-label={`Sheet box for ${what}`}
            title={`The sheet box ${what} goes into`}
            data-roomy="off"
            size={Math.max(8, Math.min(28, (box ?? '').length + 1))}
            className="h-6 w-auto px-1.5 font-label text-[11px] caps-5 text-accent"
          />
        </>
      )}
    </span>
  )
}

/** One of the card's own texts: import it or not, into the box the user names, readable on demand. */
function CardText({ card, k, list, onCard }: { card: StCard; k: StCardText; list: string; onCard: (card: StCard) => void }) {
  const text = stCardText(card, k)
  if (!text.trim()) return null
  const on = stCardBox(card, k) !== null
  const name = stCardBoxName(card, k)
  const story = k === 'scenario'
  const line = (b: string) => (story ? ST_CARD_TEXTS[k].box : `Sheet · ${b}`)
  const off = card.textsOff ?? []
  const setOn = (next: boolean) =>
    onCard({ ...card, textsOff: next ? off.filter((x) => x !== k) : [...off, k], mappings: retarget(card, line(name), next ? line(name) : null) })
  const rename = (next: string) => {
    const after = next.trim() || ST_CARD_TEXTS[k].box
    onCard({ ...card, boxes: { ...card.boxes, [k]: next }, mappings: retarget(card, line(name), line(after)) })
  }
  return (
    <Panel
      title={ST_CARD_TEXTS[k].label}
      meta={`${text.length} chars`}
      actions={
        <ImportChoice
          on={on}
          onOn={setOn}
          box={story ? undefined : (card.boxes?.[k] ?? name)}
          onBox={story ? undefined : rename}
          list={list}
          what={ST_CARD_TEXTS[k].label}
        />
      }
      collapsible
      defaultOpen={false}
      className={cn('tone-panel-40', !on && 'opacity-55')}
      bodyClassName="p-3 tone-well-40"
    >
      <p className="max-h-80 overflow-y-auto whitespace-pre-wrap font-ui text-[12px] leading-relaxed text-ink">{text}</p>
    </Panel>
  )
}

const hostOf = (url: string): string => {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

/**
 * The card's picture when it came as JSON: the links the card names, each fetched only when the user
 * presses Fetch, and a box for an address of their own. The engine checks the address and the bytes.
 */
function CardPicture({ drop, onPatch }: { drop: StCardDrop; onPatch: (patch: Partial<StCardDrop>) => void }) {
  const card = drop.card
  const [own, setOwn] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (!card) return null

  const fetchFrom = async (url: string) => {
    setBusy(url)
    setError(null)
    try {
      const got = await engine('st.fetchCardImage', { url })
      onPatch({ image: { name: got.name, base64: got.base64, url: `data:${got.mime};base64,${got.base64}` }, imageFrom: got.url })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(null)
    }
  }

  if (drop.image) {
    if (!drop.imageFrom) return null
    return (
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-y border-line/50 tone-panel-70 px-3 py-1.5 mt-2 font-ui text-[11px] text-dim">
        <ImageIcon className="h-3.5 w-3.5 text-accent" />
        <span className="min-w-0 flex-1 truncate" title={drop.imageFrom}>
          Picture fetched from <span className="text-ink">{hostOf(drop.imageFrom)}</span>
        </span>
        <Button size="sm" variant="ghost" icon={<X />} onClick={() => onPatch({ image: null, imageFrom: null })}>
          Remove
        </Button>
      </div>
    )
  }

  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-y border-line/50 tone-panel-70 px-3 py-2 mt-2">
      <span className="flex items-baseline gap-2">
        <span className="type-eyebrow text-accent">Picture</span>
        <span className="font-ui text-[11px] text-dim">
          This card came without one. Fetch it from a link only if you trust where it points; nothing is fetched until you press Fetch.
        </span>
      </span>
      {card.imageLinks.map((link) => (
        <div key={link.url} className="flex items-center gap-2 font-ui text-[11px]">
          <span className="w-44 shrink-0 truncate font-data text-[10.5px] text-faint" title={link.from}>
            {link.from}
          </span>
          <span className="min-w-0 flex-1 truncate text-ink" title={link.url}>
            <span className="font-semibold">{hostOf(link.url)}</span>
            <span className="text-dim"> · {link.url}</span>
          </span>
          {!link.stated && <span className="shrink-0 text-warn" title="The card does not state this address; Seven worked it out from the card's Chub path.">guessed</span>}
          <Button size="sm" icon={<Download />} disabled={busy !== null} onClick={() => void fetchFrom(link.url)}>
            {busy === link.url ? 'Fetching…' : 'Fetch'}
          </Button>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Input
          value={own}
          onChange={(e) => setOwn(e.target.value)}
          placeholder={card.imageLinks.length ? 'Or paste a picture address (https://…)' : 'The card names no picture. Paste a picture address (https://…)'}
          className="h-7 min-w-0 flex-1 text-[12px]"
          data-roomy="off"
        />
        <Button size="sm" icon={<Download />} disabled={busy !== null || !own.trim()} onClick={() => void fetchFrom(own.trim())}>
          {busy === own.trim() ? 'Fetching…' : 'Fetch'}
        </Button>
      </div>
      {error && <span className="font-ui text-[11px] leading-snug text-warn">{error}</span>}
    </div>
  )
}

/**
 * Card text that was JSON, split into its sections. Each goes to its own sheet box, named after the
 * section to start with: rename a box, give two sections the same name to share one, or clear a name to
 * leave that section out.
 */
function CardParts({ card, list, onCard }: { card: StCard; list: string; onCard: (card: StCard) => void }) {
  const [opened, setOpened] = useState<number[]>([])
  if (!card.parts.length) return null
  /** Changes one part, and its line in the Fields tab: where it goes, or that it is left out. */
  const change = (index: number, next: Partial<Pick<StCardPart, 'field' | 'off'>>) => {
    const part = { ...card.parts[index], ...next }
    const from = stPartFrom(part)
    const out = part.off || !part.field.trim()
    onCard({
      ...card,
      parts: card.parts.map((p, i) => (i === index ? part : p)),
      mappings: card.mappings.map((m) =>
        m.from === from ? (out ? { ...m, to: null, skipped: LEFT_OUT } : { ...m, to: `Sheet · ${part.field.trim()}`, skipped: undefined }) : m
      )
    })
  }
  const shared = (field: string) => field.trim() && card.parts.filter((p) => !p.off && p.field.trim() === field.trim()).length > 1
  const leftOut = (part: StCardPart) => part.off || !part.field.trim()
  const setAll = (off: boolean) => {
    const parts = card.parts.map((p) => ({ ...p, off }))
    onCard({
      ...card,
      parts,
      mappings: card.mappings.map((m) => {
        const part = parts.find((p) => stPartFrom(p) === m.from)
        if (!part) return m
        return leftOut(part) ? { ...m, to: null, skipped: LEFT_OUT } : { ...m, to: `Sheet · ${part.field.trim()}`, skipped: undefined }
      })
    })
  }
  /** One-line values ("Mira", "Innocent Catalyst") sit inline; prose gets a card with room to read it. */
  const isShort = (text: string) => text.length <= 60 && !text.includes('\n')
  const short = card.parts.flatMap((p, i) => (isShort(p.text) ? [i] : []))
  const long = card.parts.flatMap((p, i) => (isShort(p.text) ? [] : [i]))
  const nameInput = (i: number) => {
    const part = card.parts[i]
    return (
      <span className="flex shrink-0 items-center gap-1">
        <ImportChoice
          on={!part.off}
          onOn={(on) => change(i, { off: !on })}
          box={part.field}
          onBox={(field) => change(i, { field })}
          list={list}
          what={part.key}
        />
        {!part.off && shared(part.field) && <span title="Shares a box with another section" className="h-1.5 w-1.5 shrink-0 bg-tint-cyan" />}
      </span>
    )
  }

  return (
    <Panel
      title="Split into boxes"
      meta={`${card.parts.filter((p) => !leftOut(p)).length} of ${card.parts.length} imported · ${new Set(card.parts.filter((p) => !leftOut(p)).map((p) => p.field.trim())).size} boxes`}
      actions={
        <span className="flex items-center gap-1">
          <Button size="sm" variant="ghost" title="Import every section" onClick={() => setAll(false)}>
            All
          </Button>
          <Button size="sm" variant="ghost" title="Leave every section out" onClick={() => setAll(true)}>
            None
          </Button>
        </span>
      }
      className="tone-panel-40"
      bodyClassName="flex flex-col gap-2 p-2.5 tone-well-40"
    >
      <span className="font-ui text-[11px] leading-snug text-dim">
        The card's text was JSON, so each section becomes its own box. Switch off what you don't want; rename a box, or give two the same name to merge them.
      </span>
      {short.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {short.map((i) => {
            const part = card.parts[i]
            return (
              <div
                key={`${part.from}:${part.key}:${i}`}
                title={stPartFrom(part)}
                className={cn('flex max-w-full items-center gap-1.5 border border-line/40 tone-well-50 py-0.5 pl-1.5 pr-2', leftOut(part) && 'border-dashed opacity-55')}
              >
                {nameInput(i)}
                <span className="min-w-0 truncate font-ui text-[12.5px] text-ink">{part.text}</span>
              </div>
            )
          })}
        </div>
      )}
      {long.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(22rem,1fr))] gap-2">
          {long.map((i) => {
            const part = card.parts[i]
            const shown = opened.includes(i)
            return (
              <div
                key={`${part.from}:${part.key}:${i}`}
                className={cn('flex min-w-0 flex-col border border-line/40 tone-well-50', shown && 'col-span-full', leftOut(part) && 'border-dashed opacity-55')}
              >
                <div className="flex items-center gap-1.5 border-b border-line/25 p-1">
                  {nameInput(i)}
                  <span className="ml-auto shrink-0 font-data text-[9.5px] text-faint">{part.text.length} chars</span>
                  <button
                    type="button"
                    title={shown ? 'Back to its usual height' : 'Open out to read all of it'}
                    aria-label={shown ? 'Back to its usual height' : 'Open out to read all of it'}
                    onClick={() => setOpened(shown ? opened.filter((x) => x !== i) : [...opened, i])}
                    className="flex h-6 w-6 shrink-0 items-center justify-center text-dim hover:text-accent cursor-pointer"
                  >
                    {shown ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <p className={cn('whitespace-pre-wrap px-2.5 py-2 font-ui text-[12.5px] leading-relaxed text-ink/90', !shown && 'max-h-44 overflow-y-auto')}>
                  {part.text}
                </p>
              </div>
            )
          })}
        </div>
      )}
    </Panel>
  )
}

/**
 * A character card, open to look over before it becomes a character sheet: what lands on which tab,
 * where its lorebook goes, and what was left behind. The text is shown as the sheet will keep it,
 * already cleaned of ST's tags and macros.
 */
export function StCardPanel({ drop, worlds, onPatch }: { drop: StCardDrop; worlds: WorldMeta[]; onPatch: (patch: Partial<StCardDrop>) => void }) {
  const card = drop.card
  const [tab, setTab] = useState<Tab>('sheet')
  if (!card) return null
  const tabs: ShellTab<Tab>[] = [
    { value: 'sheet', label: 'Sheet', icon: <UserRound /> },
    ...(card.book.length ? [{ value: 'lore' as Tab, label: 'Lorebook', icon: <BookOpen />, count: card.book.length }] : []),
    { value: 'fields', label: 'Fields', icon: <ListTree />, count: card.mappings.length }
  ]
  const open = tabs.some((t) => t.value === tab) ? tab : 'sheet'
  const listId = `st-boxes-${toId(card.name) || 'card'}`
  const boxNames = [
    ...new Set([
      ...SHEET_DEFAULT_FIELDS,
      ...(Object.keys(ST_CARD_TEXTS) as StCardText[]).filter((k) => k !== 'scenario').map((k) => stCardBoxName(card, k)),
      ...card.parts.map((p) => p.field.trim()).filter(Boolean)
    ])
  ]

  return (
    <div className="flex h-full min-h-0 flex-col tone-bg-95">
      <header className="flex shrink-0 items-start gap-3 px-3 pt-2">
        {drop.image && <img src={drop.image.url} alt="" className="h-20 w-20 shrink-0 border border-line/50 object-cover" />}
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="flex flex-wrap items-baseline gap-2">
            <h2 className="type-title truncate text-ink">{card.name}</h2>
            <span className="type-eyebrow text-accent">Character card</span>
          </span>
          <span className="font-ui text-[11px] leading-snug text-dim">
            Becomes a character sheet{drop.image ? ' with this picture as its portrait' : ''}. Its text is the card author's, kept as data on the sheet.
          </span>
          {card.tags.length > 0 && <span className="truncate font-data text-[10.5px] text-faint">{card.tags.join(' · ')}</span>}
        </span>
      </header>
      <CardPicture drop={drop} onPatch={onPatch} />
      {card.book.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-end gap-3 border-y border-line/50 tone-panel-70 px-3 py-2 mt-2">
          <Field label="Lorebook" className="w-64" tip="In a world, each entry becomes that world's knowledge, held by this character. Without one, each becomes the character's own backstory memory.">
            <Select
              value={drop.worldId ?? ''}
              options={[{ value: '', label: "The character's own memories" }, ...worlds.map((w) => ({ value: w.id, label: `Knowledge in ${w.name}` }))]}
              onChange={(id) => onPatch({ worldId: id || null })}
              className="h-7 text-[12px]"
            />
          </Field>
        </div>
      )}
      <ShellTabs value={open} options={tabs} onChange={setTab} className="shrink-0 px-3" />
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3 [&>*]:shrink-0">
        {open === 'sheet' && (
          <>
            <datalist id={listId}>
              {boxNames.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
            <CardParts card={card} list={listId} onCard={(next) => onPatch({ card: next })} />
            {(Object.keys(ST_CARD_TEXTS) as StCardText[]).map((k) => (
              <CardText key={k} card={card} k={k} list={listId} onCard={(next) => onPatch({ card: next })} />
            ))}
          </>
        )}
        {open === 'lore' &&
          card.book.map((entry) => (
            <Lands key={entry.name} label={entry.name} to={[entry.constant ? 'always on' : '', entry.keys.join(', ')].filter(Boolean).join(' · ')} text={entry.text} />
          ))}
        {open === 'fields' && <StFieldsTab mappings={card.mappings} />}
      </div>
    </div>
  )
}
