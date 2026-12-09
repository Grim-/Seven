import { useMemo, useState } from 'react'
import { ChevronsDownUp, ChevronsUpDown, FileCode2, Globe2, Link2, Link2Off, ListTree, NotebookPen, Pin, PinOff, SlidersHorizontal } from 'lucide-react'
import { ST_SECTION_LABEL, ST_SECTION_NOTE, type StMapping, type StPrompt, type StSection } from '@shared/sillytavern'
import { toId } from '@shared/ids'
import { linkFor } from '@shared/text'
import type { AgentProfile, ModelEntry, ParamDef } from '@shared/types'
import type { WorldMeta } from '@shared/world'
import type { WorldKnowledge } from '@shared/worldKnowledge'
import { cn } from '../../lib/cn'
import { isRunnable } from '../../store/models'
import { pagePath, useData } from '../../store/data'
import { NEW_AGENT, type StTarget } from '../../store/stImport'
import { MarkdownEditor } from '../data/MarkdownEditor'
import { FolderInput } from '../files/FolderInput'
import { ParamInput } from '../models/settings/ParamInput'
import { Button, Field, FieldGrid, InlineEdit, Input, Panel, SearchBox, Select, SettingCard, SettingRow, ShellTabs, TagInput, Textarea, Toggle, type ShellTab } from '../ui'

type Tab = 'settings' | 'prompts' | 'lore' | 'template' | 'fields'

const PROMPT_USES: { value: StPrompt['use']; label: string }[] = [
  { value: 'page', label: 'Its own page' },
  { value: 'skip', label: 'Leave it out' }
]

/** Where a prompt's page would land, and its link, worked out the same way Seven works out any page's. */
export function pagePathOf(prompt: StPrompt): string {
  return toId(`${prompt.folder}/${prompt.name}`)
}

export function pageLinkOf(prompt: StPrompt): string {
  return linkFor('page', pagePathOf(prompt))
}

/** The page paths already in use, so an import never lands on top of a page that is already there. */
export function useTakenPagePaths(): Set<string> {
  const pages = useData((s) => s.pages)
  return useMemo(() => new Set(pages.map((p) => pagePath(pages, p.id))), [pages])
}

/** Which of a section's pages cannot be made: a name already taken, or two prompts wanting one name. */
export function pageClashes(section: StSection, taken: Set<string>): Map<string, string> {
  const out = new Map<string, string>()
  const seen = new Set<string>()
  for (const prompt of section.prompts) {
    if (prompt.use !== 'page') continue
    const path = pagePathOf(prompt)
    if (!path) out.set(prompt.id, 'Give it a name.')
    else if (seen.has(path)) out.set(prompt.id, 'Another prompt here wants that same name.')
    else if (taken.has(path)) out.set(prompt.id, 'A page of that name is already there, so this one gets the next free name.')
    seen.add(path)
  }
  return out
}

export function StSectionRow({
  section,
  summary,
  target,
  active,
  onLook,
  onTarget
}: {
  section: StSection
  summary: string
  target: StTarget
  active: boolean
  onLook: () => void
  onTarget: (patch: Partial<StTarget>) => void
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-2 border-l-2 px-2 py-1.5 transition-colors',
        active ? 'border-l-accent tone-well-70' : 'border-l-transparent hover:tone-well-50',
        !target.include && 'opacity-55'
      )}
    >
      <span className="pt-0.5">
        <Toggle checked={target.include} onChange={(on) => onTarget({ include: on })} />
      </span>
      <button type="button" onClick={onLook} className="flex min-w-0 flex-1 flex-col items-start text-left cursor-pointer">
        <span className="type-eyebrow text-accent">{ST_SECTION_LABEL[section.kind]}</span>
        <span className="w-full truncate font-ui text-[12px] font-semibold text-ink">{section.name}</span>
        <span className="w-full truncate font-data text-[10px] text-dim">{summary}</span>
      </button>
    </div>
  )
}

function TargetBar({
  section,
  target,
  models,
  agents,
  worlds,
  onTarget
}: {
  section: StSection
  target: StTarget
  models: ModelEntry[]
  agents: AgentProfile[]
  worlds: WorldMeta[]
  onTarget: (patch: Partial<StTarget>) => void
}) {
  const runnable = useMemo(() => models.filter(isRunnable), [models])
  const takesModel = Object.keys(section.config).length > 0 || Boolean(section.template)
  const takesAgent = Object.keys(section.sampling).length > 0 || section.prompts.some((p) => p.use === 'page' && p.link)

  return (
    <div className="flex shrink-0 flex-wrap items-end gap-3 border-y border-line/50 tone-panel-70 px-3 py-2">
      {takesModel && (
        <Field label="Model" className="w-56" tip="Only this model's settings change.">
          <Select
            value={target.modelId ?? ''}
            options={[{ value: '', label: 'No model' }, ...runnable.map((m) => ({ value: m.id, label: m.name }))]}
            onChange={(id) => onTarget({ modelId: id || null })}
            className="h-7 text-[12px]"
          />
        </Field>
      )}
      {takesAgent && (
        <Field label="Agent" className="w-56" tip="Only this agent changes.">
          <Select
            value={target.agentId ?? ''}
            options={[
              { value: '', label: 'No agent' },
              { value: NEW_AGENT, label: 'Make a new agent' },
              ...agents.map((a) => ({ value: a.id, label: a.name }))
            ]}
            onChange={(id) => onTarget({ agentId: id || null })}
            className="h-7 text-[12px]"
          />
        </Field>
      )}
      {takesAgent && target.agentId === NEW_AGENT && (
        <Field label="Called" className="w-52">
          <Input
            value={target.newName}
            onChange={(e) => onTarget({ newName: e.target.value })}
            placeholder={section.name}
            className="h-7 font-ui text-[12px]"
          />
        </Field>
      )}
      {takesAgent && target.agentId && target.agentId !== NEW_AGENT && (
        <Field label="Its system prompt" className="w-52">
          <Select
            value={target.prompt}
            options={[
              { value: 'append', label: 'Add the page links to it' },
              { value: 'replace', label: 'Replace it with the links' },
              { value: 'keep', label: 'Leave it alone' }
            ]}
            onChange={(v) => onTarget({ prompt: v as StTarget['prompt'] })}
            className="h-7 text-[12px]"
          />
        </Field>
      )}
      {section.knowledge.length > 0 && (
        <Field label="World" className="w-56" tip="Lorebook entries become that world's knowledge.">
          <Select
            value={target.worldId ?? ''}
            options={[{ value: '', label: 'No world' }, ...worlds.map((w) => ({ value: w.id, label: w.name }))]}
            onChange={(id) => onTarget({ worldId: id || null })}
            className="h-7 text-[12px]"
          />
        </Field>
      )}
      {Boolean(section.template) && (
        <Field label="Chat template" className="w-auto" group>
          <Toggle
            checked={target.template}
            onChange={(on) => onTarget({ template: on })}
            disabled={!target.modelId}
            label={target.modelId ? "Use it as that model's" : 'Pick a model first'}
          />
        </Field>
      )}
    </div>
  )
}

function SettingsTab({ section, defs, onPatch }: { section: StSection; defs: ParamDef[]; onPatch: (patch: Partial<StSection>) => void }) {
  const byKey = useMemo(() => new Map(defs.map((d) => [d.key, d])), [defs])
  const set = (key: string, value: number | boolean | string) => {
    const own = { ...section.sampling }
    if (key in own && typeof value === 'number') own[key as keyof typeof own] = value
    onPatch({ config: { ...section.config, [key]: value }, sampling: own })
  }
  const drop = (key: string) => {
    const { [key]: _gone, ...config } = section.config
    const { [key as keyof typeof section.sampling]: _own, ...sampling } = section.sampling
    onPatch({ config, sampling })
  }
  return (
    <SettingCard title="Settings it sets" count={Object.keys(section.config).length}>
      {Object.entries(section.config).map(([key, value]) => {
        const def = byKey.get(key)
        return (
          <SettingRow
            key={key}
            label={def?.label ?? key}
            hint={def?.hint}
            aside={
              <button
                type="button"
                title="Leave this setting out"
                onClick={() => drop(key)}
                className="font-ui text-[10.5px] text-faint hover:text-alert cursor-pointer"
              >
                leave out
              </button>
            }
          >
            {def ? (
              <ParamInput def={def} value={value} onChange={(v) => set(key, v)} />
            ) : (
              <Input value={String(value)} onChange={(e) => set(key, e.target.value)} className="h-7 w-48 font-ui text-[12px]" />
            )}
          </SettingRow>
        )
      })}
    </SettingCard>
  )
}

function PromptsTab({
  section,
  shut,
  onShut,
  onPatch
}: {
  section: StSection
  shut: Set<string>
  onShut: (id: string, open: boolean) => void
  onPatch: (patch: Partial<StSection>) => void
}) {
  const taken = useTakenPagePaths()
  const clashes = pageClashes(section, taken)
  const change = (id: string, patch: Partial<StPrompt>) =>
    onPatch({ prompts: section.prompts.map((p) => (p.id === id ? { ...p, ...patch } : p)) })

  return (
    <div className="flex flex-col gap-2 [&>*]:shrink-0">
      {section.prompts.map((prompt) => {
        const clash = clashes.get(prompt.id)
        return (
          <Panel
            key={prompt.id}
            collapsible
            open={!shut.has(prompt.id)}
            onOpen={(on) => onShut(prompt.id, on)}
            className={cn('tone-panel-40', prompt.use === 'skip' && 'opacity-70', clash && 'border-l-alert')}
            bodyClassName="flex flex-col gap-2.5 p-3 tone-well-40"
            title={
              <span onClick={(e) => e.stopPropagation()} className="min-w-0">
                <InlineEdit
                  value={prompt.name}
                  onSave={(name) => change(prompt.id, { name })}
                  required
                  title="What its page is called"
                  className="min-w-0 font-ui text-[12.5px] font-semibold text-ink"
                />
              </span>
            }
            meta={
              prompt.use === 'page' ? (
                <span className={cn('font-mono text-[10.5px]', clash ? 'text-alert' : 'text-faint')}>
                  {clash ?? pageLinkOf(prompt)}
                </span>
              ) : undefined
            }
            actions={
              <>
                {prompt.use === 'page' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={prompt.link ? <Link2 /> : <Link2Off />}
                    active={prompt.link}
                    title={prompt.link ? "Its link goes in the agent's prompt" : "Its link stays out of the agent's prompt"}
                    onClick={() => change(prompt.id, { link: !prompt.link })}
                  >
                    Link
                  </Button>
                )}
                <Select
                  value={prompt.use}
                  options={PROMPT_USES}
                  onChange={(v) => change(prompt.id, { use: v as StPrompt['use'] })}
                  className="h-7 w-52 text-[12px]"
                />
              </>
            }
          >
            {prompt.use === 'page' && (
              <Field label="Folder">
                <FolderInput value={prompt.folder} onChange={(folder) => change(prompt.id, { folder })} />
              </Field>
            )}
            <div className="max-h-80 overflow-y-auto">
              <MarkdownEditor value={prompt.text} onValue={(text) => change(prompt.id, { text })} compact placeholder="Nothing in it" />
            </div>
          </Panel>
        )
      })}
    </div>
  )
}

function LoreTab({
  section,
  shut,
  onShut,
  onPatch
}: {
  section: StSection
  shut: Set<string>
  onShut: (id: string, open: boolean) => void
  onPatch: (patch: Partial<StSection>) => void
}) {
  const change = (id: string, patch: Partial<WorldKnowledge>) =>
    onPatch({ knowledge: section.knowledge.map((k) => (k.id === id ? { ...k, ...patch } : k)) })
  const off = new Set(section.knowledgeOff ?? [])
  const setOn = (id: string, on: boolean) => onPatch({ knowledgeOff: on ? [...off].filter((x) => x !== id) : [...off, id] })
  return (
    <div className="flex flex-col gap-2 [&>*]:shrink-0">
      {section.knowledge.map((entry) => (
        <Panel
          key={entry.id}
          collapsible
          open={!shut.has(entry.id)}
          onOpen={(on) => onShut(entry.id, on)}
          lead={
            <span onClick={(e) => e.stopPropagation()} className="flex items-center gap-1.5 pl-3" title={off.has(entry.id) ? 'Left out of the import' : 'Imported'}>
              <Toggle checked={!off.has(entry.id)} onChange={(on) => setOn(entry.id, on)} aria-label={`Import ${entry.name}`} />
            </span>
          }
          className={cn('tone-panel-40', off.has(entry.id) && 'opacity-55')}
          bodyClassName="flex flex-col gap-2.5 p-3 tone-well-40"
          title={
            <span onClick={(e) => e.stopPropagation()} className="min-w-0">
              <InlineEdit
                value={entry.name}
                onSave={(name) => change(entry.id, { name })}
                required
                title="What this piece of knowledge is called"
                className="min-w-0 font-ui text-[12.5px] font-semibold text-ink"
              />
            </span>
          }
          meta={<span className="font-data text-[10.5px] text-faint">{entry.tags.length} keys</span>}
          actions={
            <Button
              size="sm"
              variant="ghost"
              icon={entry.pinned ? <Pin /> : <PinOff />}
              active={entry.pinned === true}
              title={entry.pinned ? 'Always in reach' : 'Only when its keys come up'}
              onClick={() => change(entry.id, { pinned: !entry.pinned })}
            >
              {entry.pinned ? 'Always on' : 'On its keys'}
            </Button>
          }
        >
          <div className="max-h-80 overflow-y-auto">
            <MarkdownEditor value={entry.text} onValue={(text) => change(entry.id, { text })} compact placeholder="Nothing in it" />
          </div>
          <TagInput value={entry.tags} onChange={(tags) => change(entry.id, { tags })} placeholder="Add a key" />
        </Panel>
      ))}
    </div>
  )
}

/** Every field a file held: where each one landed, and each one left behind, with why. */
export function StFieldsTab({ mappings }: { mappings: StMapping[] }) {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const match = (m: StMapping) =>
    !q || m.from.toLowerCase().includes(q) || (m.to ?? '').toLowerCase().includes(q) || m.value.toLowerCase().includes(q)
  const landed = mappings.filter((m) => !m.skipped && match(m))
  const skipped = mappings.filter((m) => m.skipped && match(m))

  const card = (m: StMapping) => (
    <div key={`${m.from}:${m.to ?? 'none'}`} className="flex flex-col gap-1 border border-line/45 tone-well-50 p-2">
      <span className="truncate font-data text-[11px] text-ink" title={m.from}>
        {m.from}
      </span>
      <span className={cn('truncate font-ui text-[11.5px]', m.to ? 'text-tint-cyan' : 'text-warn')} title={m.to ?? undefined}>
        {m.to ?? 'not imported'}
      </span>
      <span className="line-clamp-2 break-words font-data text-[10.5px] text-dim" title={m.value}>{m.value}</span>
      {m.preview && (
        <span className="line-clamp-4 whitespace-pre-wrap break-words font-ui text-[11px] leading-snug text-ink/80" title={m.preview}>
          {m.preview}
        </span>
      )}
      {m.skipped && <span className="font-ui text-[10.5px] leading-snug text-faint">{m.skipped}</span>}
    </div>
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="max-w-sm">
        <SearchBox value={query} onChange={setQuery} placeholder="Filter fields" />
      </div>
      <Panel title="Read" meta={`${landed.length}`} className="tone-panel-40" bodyClassName="p-3 tone-well-40">
        <FieldGrid dense>{landed.map(card)}</FieldGrid>
      </Panel>
      {skipped.length > 0 && (
        <Panel title="Left behind" meta={`${skipped.length}`} collapsible defaultOpen={false} className="tone-panel-40" bodyClassName="p-3 tone-well-40">
          <FieldGrid dense>{skipped.map(card)}</FieldGrid>
        </Panel>
      )}
    </div>
  )
}

/**
 * One part of a SillyTavern preset, open for editing: where it lands, every setting it writes, each
 * prompt it holds, the lore it brings, and the fields Seven has no home for, named rather than dropped.
 */
export function StSectionCard({
  section,
  target,
  models,
  agents,
  worlds,
  params,
  onTarget,
  onPatch
}: {
  section: StSection
  target: StTarget
  models: ModelEntry[]
  agents: AgentProfile[]
  worlds: WorldMeta[]
  params: ParamDef[]
  onTarget: (patch: Partial<StTarget>) => void
  onPatch: (patch: Partial<StSection>) => void
}) {
  const tabs: ShellTab<Tab>[] = [
    ...(section.prompts.length ? [{ value: 'prompts' as Tab, label: 'Prompts', icon: <NotebookPen />, count: section.prompts.length }] : []),
    ...(section.knowledge.length ? [{ value: 'lore' as Tab, label: 'Lore', icon: <Globe2 />, count: section.knowledge.length }] : []),
    ...(Object.keys(section.config).length ? [{ value: 'settings' as Tab, label: 'Settings', icon: <SlidersHorizontal />, count: Object.keys(section.config).length }] : []),
    ...(section.template ? [{ value: 'template' as Tab, label: 'Chat template', icon: <FileCode2 /> }] : []),
    { value: 'fields', label: 'Fields', icon: <ListTree />, count: section.mappings.length }
  ]
  const [tab, setTab] = useState<Tab>(tabs[0].value)
  // Folded to start with, so the whole list is in view and each one opens to be read or changed.
  const [shut, setShut] = useState<Set<string>>(() => new Set([...section.prompts.map((p) => p.id), ...section.knowledge.map((k) => k.id)]))
  const open = tabs.some((t) => t.value === tab) ? tab : tabs[0].value
  const folds = open === 'prompts' ? section.prompts.map((p) => p.id) : open === 'lore' ? section.knowledge.map((k) => k.id) : []
  const onShut = (id: string, isOpen: boolean) =>
    setShut((all) => {
      const next = new Set(all)
      if (isOpen) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <div className="flex h-full min-h-0 flex-col tone-bg-95">
      <header className="flex shrink-0 flex-col gap-0.5 px-3 pt-2">
        <span className="flex flex-wrap items-baseline gap-2">
          <h2 className="type-title truncate text-ink">{section.name}</h2>
          <span className="type-eyebrow text-accent">{ST_SECTION_LABEL[section.kind]}</span>
        </span>
        <span className="font-ui text-[11px] leading-snug text-dim">{ST_SECTION_NOTE[section.kind]}</span>
      </header>
      <TargetBar section={section} target={target} models={models} agents={agents} worlds={worlds} onTarget={onTarget} />
      <ShellTabs value={open} options={tabs} onChange={setTab} className="shrink-0 px-3">
        {folds.length > 1 && (
          <>
            <Button size="sm" variant="ghost" icon={<ChevronsUpDown />} onClick={() => setShut(new Set())}>
              Expand all
            </Button>
            <Button size="sm" variant="ghost" icon={<ChevronsDownUp />} onClick={() => setShut(new Set(folds))}>
              Collapse all
            </Button>
          </>
        )}
      </ShellTabs>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {open === 'settings' && <SettingsTab section={section} defs={params} onPatch={onPatch} />}
        {open === 'prompts' && <PromptsTab section={section} shut={shut} onShut={onShut} onPatch={onPatch} />}
        {open === 'lore' && <LoreTab section={section} shut={shut} onShut={onShut} onPatch={onPatch} />}
        {open === 'template' && (
          <Panel title="Chat template" meta="Jinja" className="tone-panel-40" bodyClassName="p-3 tone-well-40">
            <Textarea
              value={section.template ?? ''}
              onChange={(e) => onPatch({ template: e.target.value })}
              mono
              spellCheck={false}
              className="min-h-[50vh]"
            />
          </Panel>
        )}
        {open === 'fields' && <StFieldsTab mappings={section.mappings} />}
      </div>
    </div>
  )
}
