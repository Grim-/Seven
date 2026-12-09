import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, FileJson, FolderOpen, Sparkles, Upload, X } from 'lucide-react'
import { readStFile, stSectionSummary } from '@shared/sillytavern'
import type { WorldMeta } from '@shared/world'
import { cn } from '../lib/cn'
import { engine } from '../lib/ipc'
import { failed } from '../lib/notify'
import { useFileDrop } from '../lib/useFileDrop'
import { useAgents } from '../store/agents'
import { useModels } from '../store/models'
import { cardKey, peekStCard, sectionKey, targetOf, useStImport, type StCardDrop } from '../store/stImport'
import { useData } from '../store/data'
import { toast } from '../store/toasts'
import { StSectionCard, StSectionRow } from '../components/install/StSectionCard'
import { StCardPanel, StCardRow } from '../components/install/StCardPanel'
import { Button, EmptyState, Field, ListPane, ListToggle, MainPane, Split, Textarea } from '../components/ui'
import { useListPrefs } from '../lib/listPrefs'

/**
 * Importing SillyTavern presets. A preset file holds several separate things — samplers, a context
 * template, an instruct template, a system prompt, a lorebook — and each one has its own home in
 * Seven, so each is listed on the left and opened on the right to edit before anything is written.
 */
export function StImportView() {
  const files = useStImport((s) => s.files)
  const cards = useStImport((s) => s.cards)
  const targets = useStImport((s) => s.targets)
  const at = useStImport((s) => s.at)
  const [pasted, setPasted] = useState('')
  const [busy, setBusy] = useState(false)
  const [worlds, setWorlds] = useState<WorldMeta[]>([])
  const [prefs, save] = useListPrefs('dataList', { open: true, width: 268 })
  const models = useModels((s) => s.list)
  const params = useModels((s) => s.params)
  const agents = useAgents((s) => s.list)

  useEffect(() => {
    void engine('worlds.list')
      .then(setWorlds)
      .catch(() => setWorlds([]))
  }, [])

  /** Each file is a character card or a preset; a card is checked first so it never reads as a preset. */
  const readFiles = useCallback(async (list: File[]) => {
    const found: StCardDrop[] = []
    const read = await Promise.all(
      list.map(async (f) => {
        const card = await peekStCard(f.name, f)
        if (card) {
          found.push(card)
          return null
        }
        try {
          return readStFile(f.name, await f.text())
        } catch (err) {
          return { source: f.name, sections: [], error: err instanceof Error ? err.message : 'Could not read that file.' }
        }
      })
    )
    const presets = read.filter((r): r is NonNullable<typeof r> => r !== null)
    if (presets.length) useStImport.getState().add(presets)
    if (found.length) useStImport.getState().addCards(found)
  }, [])

  const drop = useFileDrop((_paths, _e, dropped) => void readFiles(dropped.map((d) => d.file)))

  const openCard = useMemo(() => {
    if (!at?.startsWith('card:')) return null
    const index = Number(at.slice(5))
    const drop = cards[index]
    return drop?.card ? { index, drop } : null
  }, [at, cards])

  const open = useMemo(() => {
    if (!at || at.startsWith('card:')) return null
    const [file, section] = at.split(':').map(Number)
    const found = files[file]?.sections[section]
    return found ? { file, section, at: found } : null
  }, [at, files])

  const chosen = useMemo(
    () =>
      files.flatMap((f, file) =>
        f.sections
          .map((section, index) => ({ section, target: targetOf(targets, sectionKey(file, index)) }))
          .filter((x) => x.target.include)
      ),
    [files, targets]
  )

  const pickFiles = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,.png,application/json,image/png'
    input.multiple = true
    input.onchange = () => void readFiles(Array.from(input.files ?? []))
    input.click()
  }

  const usePasted = () => {
    const text = pasted.trim()
    if (!text) return
    void readFiles([new File([text], 'pasted.json', { type: 'application/json' })])
    setPasted('')
  }

  const chosenCards = useMemo(() => cards.filter((c) => c.include && c.card), [cards])
  const count = chosen.length + chosenCards.length

  /**
   * Each section writes only where its own card says, so one import can set up a model, an agent and a
   * world at once. The engine makes each section's pages and changes whole, or not at all.
   */
  const apply = async () => {
    setBusy(true)
    const done: string[] = []
    try {
      for (const { section, target } of chosen) {
        const made = await engine('st.importPreset', {
          name: section.name,
          prompts: section.prompts,
          config: section.config,
          sampling: section.sampling,
          template: section.template,
          knowledge: section.knowledge.filter((k) => !section.knowledgeOff?.includes(k.id)),
          target: {
            modelId: target.modelId,
            agentId: target.agentId,
            newName: target.newName,
            worldId: target.worldId,
            template: target.template,
            prompt: target.prompt
          }
        })
        done.push(...made.done)
      }
      for (const drop of chosenCards) {
        if (!drop.card) continue
        const sheet = await engine('st.importCard', {
          card: drop.card,
          image: drop.image ? { name: drop.image.name, base64: drop.image.base64 } : null,
          worldId: drop.worldId
        })
        done.push(`character sheet "${sheet.title}"`)
      }
      if (!done.length) {
        toast.info('Nothing to import', 'Pick a model, an agent or a world on the sections you want.')
      } else {
        await Promise.all([useAgents.getState().refresh(), useData.getState().refresh()])
        toast.success('SillyTavern import done', done.join(' · '))
        useStImport.getState().clear()
      }
    } catch (err) {
      failed('Could not finish the import')(err)
    } finally {
      setBusy(false)
    }
  }

  const header = (
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/55 tone-panel-90 px-3 py-1.5">
      <div className="flex min-w-0 items-center gap-2">
        {(files.length > 0 || cards.length > 0) && (
          <ListToggle open={prefs.open} onToggle={() => save({ open: !prefs.open })} what="the list of sections" />
        )}
        <Sparkles className="h-4 w-4 shrink-0 text-accent" />
        <span className="font-display text-[13px] font-bold text-ink">SillyTavern Import</span>
        <span className="truncate font-ui text-[11px] text-dim">
          Presets, lorebooks and character cards — each to its own place
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        {(files.length > 0 || cards.length > 0) && (
          <Button size="sm" variant="ghost" icon={<X />} onClick={() => useStImport.getState().clear()}>
            Clear
          </Button>
        )}
        <Button size="sm" variant="secondary" icon={<FolderOpen />} onClick={pickFiles}>
          Choose files
        </Button>
        <Button size="sm" variant="primary" icon={<Check />} disabled={busy || !count} onClick={() => void apply()}>
          {busy ? 'Importing…' : `Import ${count || ''}`.trim()}
        </Button>
      </div>
    </header>
  )

  if (!files.length && !cards.length) {
    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        {header}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3" {...drop.props}>
          <div
            className={cn(
              'flex flex-1 flex-col items-center justify-center gap-2 border border-dashed p-8 text-center transition-colors',
              drop.over ? 'border-accent bg-accent/10' : 'border-line/60 tone-well-50'
            )}
          >
            <Upload className={cn('h-7 w-7', drop.over ? 'text-accent' : 'text-faint')} />
            <span className="font-display text-[14px] font-bold text-ink">Drop SillyTavern presets or character cards here</span>
            <span className="max-w-xl font-ui text-[11.5px] leading-relaxed text-dim">
              Text and chat completion presets, context and instruct templates, system prompts, lorebooks, a master
              export holding all of them, and character cards as PNG or JSON. Tag-only fragments, empty entries and
              ST's own slots are left out, macros are translated, and nothing is written until you say so.
            </span>
          </div>
          <Field label="Or paste one" hint="Straight from ST's export box." roomy="grow" roomyHeight="8rem" roomyGrownHeight="60vh">
            <Textarea
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              placeholder='{ "temp": 0.9, "min_p": 0.05, … }'
              mono
              roomy="grow"
            />
          </Field>
          {pasted.trim() && (
            <div>
              <Button size="sm" variant="secondary" icon={<FileJson />} onClick={usePasted}>
                Read that preset
              </Button>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden" {...drop.props}>
      {header}
      <div className="min-h-0 flex-1 p-3 tablet:p-0">
        <Split>
          <ListPane
            id="st-import"
            open={prefs.open}
            width={prefs.width}
            min={220}
            max={440}
            reset={268}
            onWidth={(width) => save({ width })}
            onClose={() => save({ open: false })}
          >
            <aside className="panel-box flex h-full w-full min-h-0 flex-col overflow-y-auto">
              {files.map((file, index) => (
                <section key={`${file.source}:${index}`} className="flex flex-col">
                  <div className="flex items-center justify-between gap-2 border-y border-line/40 tone-panel-80 px-2 py-1">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <FileJson className="h-3.5 w-3.5 shrink-0 text-accent" />
                      <span className="truncate font-ui text-[11.5px] font-semibold text-ink">{file.source}</span>
                    </span>
                    <button
                      type="button"
                      title="Remove this file"
                      onClick={() => useStImport.getState().drop(index)}
                      className="shrink-0 text-dim hover:text-ink cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {file.error && <span className="px-2 py-1.5 font-ui text-[11px] text-warn">{file.error}</span>}
                  {file.sections.map((section, sectionIndex) => {
                    const key = sectionKey(index, sectionIndex)
                    return (
                      <StSectionRow
                        key={key}
                        section={section}
                        summary={stSectionSummary(section)}
                        target={targetOf(targets, key)}
                        active={at === key}
                        onLook={() => useStImport.getState().look(key)}
                        onTarget={(patch) => useStImport.getState().aim(key, patch)}
                      />
                    )
                  })}
                </section>
              ))}
              {cards.map((drop, index) => (
                <StCardRow
                  key={`${drop.source}:${index}`}
                  drop={drop}
                  active={at === cardKey(index)}
                  onLook={() => useStImport.getState().look(cardKey(index))}
                  onInclude={(on) => useStImport.getState().patchCard(index, { include: on })}
                />
              ))}
            </aside>
          </ListPane>
          <MainPane id="st-import-main">
            {openCard ? (
              <StCardPanel
                key={at ?? 'none'}
                drop={openCard.drop}
                worlds={worlds}
                onPatch={(patch) => useStImport.getState().patchCard(openCard.index, patch)}
              />
            ) : open ? (
              <StSectionCard
                key={at ?? 'none'}
                section={open.at}
                target={targetOf(targets, at ?? '')}
                models={models}
                agents={agents}
                worlds={worlds}
                params={params}
                onTarget={(patch) => useStImport.getState().aim(at ?? '', patch)}
                onPatch={(patch) => useStImport.getState().patch(open.file, open.section, patch)}
              />
            ) : (
              <EmptyState title="Nothing open">Pick a section on the left to see what it will change.</EmptyState>
            )}
          </MainPane>
        </Split>
      </div>
    </div>
  )
}
