import { useState, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { moved, useReorder } from '../../ui'
import { toast } from '../../../store/toasts'
import { cn } from '../../../lib/cn'
import { useOpenedAt } from '../../../lib/library'
import { useModuleList } from '../../../registries/useModuleList'
import { rollAll } from '../useRolls'
import { AddFieldBar } from './AddFieldBar'
import { FieldCard } from './FieldCard'
import { sheetFacets, type SheetDraft, type SheetFacet } from './facets'
import { StoryTab } from './story/StoryTab'
import { CORE_TAB, type SheetDraftCtl } from './useSheetDraft'

export interface SheetTab {
  value: string
  label: string
  body: ReactNode
}

export interface SheetTabs {
  tabs: SheetTab[]
  tab: string
  setTab: (id: string) => void
  addable: SheetFacet[]
  addSystem: (id: string) => void
  systems: string[]
  startAddField: () => void
}

export function useSheetTabs(
  ctl: SheetDraftCtl,
  { compact, campaign, onPick }: { compact: boolean; campaign: string | null; onPick?: () => void }
): SheetTabs {
  const { draft: sheet, live, change, changedFields } = ctl
  const facets = useModuleList(sheetFacets)
  const [picked, setPicked] = useState<string | null>(null)
  const setTab = (id: string) => {
    setPicked(id)
    onPick?.()
  }
  useOpenedAt('sheet', ctl.id, setTab)
  const [opened, setOpened] = useState<string[]>([])
  const [adding, setAdding] = useState(false)
  const reorder = useReorder((from, to) => change({ ...sheet, fields: moved(sheet.fields, from, to) }))

  const setValue = (field: string, text: string) => change({ ...sheet, values: { ...sheet.values, [field]: text } })
  const rename = (from: string, to: string) => {
    if (!to || to === from) return
    if (sheet.fields.includes(to)) return toast.error('There is already a field called that', to)
    const values = { ...sheet.values, [to]: sheet.values[from] ?? '' }
    delete values[from]
    const offPrompt = (sheet.offPrompt ?? []).map((x) => (x === from ? to : x))
    change({ ...sheet, fields: sheet.fields.map((x) => (x === from ? to : x)), values, offPrompt })
  }
  const off = new Set(sheet.offPrompt ?? [])
  const setInPrompt = (field: string, inPrompt: boolean) =>
    change({ ...sheet, offPrompt: inPrompt ? [...off].filter((x) => x !== field) : [...off, field] })
  const add = (name: string) => {
    if (!sheet.fields.includes(name)) change({ ...sheet, fields: [...sheet.fields, name] })
  }
  const finish = (field: string) => {
    const text = sheet.values[field] ?? ''
    if (/#random/i.test(text)) void rollAll(text).then((rolled) => rolled !== text && setValue(field, rolled))
  }
  const kept = Object.keys(sheet.values).filter((k) => !sheet.fields.includes(k) && sheet.values[k]?.trim())

  const profileCards = (
    <section className="flex flex-col gap-2.5 border border-line/45 tone-panel-40 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/35 pb-2">
        <div className="flex items-center gap-2">
          <span className="font-label text-[11px] font-bold caps-16 text-accent">Character Profile &amp; Persona</span>
          <span className="border border-ok/40 bg-ok/10 px-1.5 py-0.5 font-label text-[9.5px] caps text-ok">
            {off.size ? `In prompt · ${sheet.fields.filter((f) => !off.has(f)).length} of ${sheet.fields.length}` : 'Always in prompt'}
          </span>
        </div>
        <span className="font-ui text-[11px] text-dim">{sheet.fields.length} cards · #random supported</span>
      </div>
      {adding && <AddFieldBar fields={sheet.fields} kept={kept} onAdd={add} onClose={() => setAdding(false)} />}
      <div className={cn('grid gap-2.5', compact ? 'grid-cols-[repeat(auto-fill,minmax(16rem,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(22rem,1fr))]')}>
        {sheet.fields.map((field, i) => (
          <FieldCard
            key={field}
            name={field}
            value={sheet.values[field] ?? ''}
            highlighted={changedFields.includes(field)}
            drag={reorder.props(i)}
            dragOver={reorder.isOver(i)}
            onValue={(t) => setValue(field, t)}
            onRename={(to) => rename(field, to.trim())}
            onRemove={() => change({ ...sheet, fields: sheet.fields.filter((x) => x !== field), offPrompt: [...off].filter((x) => x !== field) })}
            onDone={() => finish(field)}
            inPrompt={!off.has(field)}
            onInPrompt={(on) => setInPrompt(field, on)}
          />
        ))}
        <button
          onClick={() => setAdding(true)}
          className="flex min-h-20 items-center justify-center gap-2 border border-dashed border-line/50 font-label text-[11px] caps-14 text-faint hover:border-accent hover:text-accent cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Add field
        </button>
      </div>
      {kept.length > 0 && !adding && (
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-dim">
          Off the sheet, text kept:
          {kept.map((h) => (
            <button
              key={h}
              onClick={() => add(h)}
              className="border border-secondary/50 px-2 py-0.5 font-ui text-[11px] text-secondary hover:border-secondary hover:text-ink cursor-pointer"
            >
              ↩ {h}
            </button>
          ))}
        </div>
      )}
    </section>
  )

  const sheetTab = (
    <StoryTab
      sheet={live}
      story={sheet.story}
      mind={sheet.mind}
      profile={profileCards}
      compact={compact}
      campaign={campaign}
      onChange={(story) => change({ ...sheet, story })}
      onOpenFacet={setTab}
    />
  )
  const shows = (f: SheetFacet) => !f.has || f.has(live, sheet) || opened.includes(f.id)
  const shown = (facets ?? []).filter(shows)
  const addable = (facets ?? []).filter((f) => f.system && !shows(f))
  const addSystem = (id: string) => {
    const facet = addable.find((f) => f.id === id)
    if (!facet) return
    if (facet.attach) change(facet.attach(sheet as SheetDraft))
    setOpened((list) => [...list, id])
    setTab(id)
  }
  const tabs: SheetTab[] = [
    { value: CORE_TAB, label: 'Sheet', body: sheetTab },
    ...shown.map((f) => ({
      value: f.id,
      label: f.label(sheet),
      body: <f.Tab sheet={live} draft={sheet} change={change} open={setTab} campaign={campaign} />
    }))
  ]
  const systems = shown.filter((f) => f.system).map((f) => f.label(sheet))
  const wanted = picked ?? facets?.find((f) => f.opensFirst?.(sheet))?.id ?? CORE_TAB
  const tab = tabs.some((t) => t.value === wanted) ? wanted : CORE_TAB

  return {
    tabs,
    tab,
    setTab,
    addable,
    addSystem,
    systems,
    startAddField: () => {
      setTab(CORE_TAB)
      setAdding(true)
    }
  }
}
