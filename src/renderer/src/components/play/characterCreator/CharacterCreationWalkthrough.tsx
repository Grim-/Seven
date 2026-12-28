import { useMemo, useState } from 'react'
import { LinkTextarea } from '../../data/LinkTextarea'
import { ArrowLeft, ArrowRight, Check, Dices, ImagePlus, Sparkles, UserRound, X } from 'lucide-react'
import { ABILITY_TEMPLATES, CLASS_TEMPLATES, ITEM_TEMPLATES, TRAIT_TEMPLATES } from '@shared/game/defs'
import type { Catalog } from '@shared/game/core'
import { GameArtTile } from '../../../game/ui/GameArtTile'
import { cn } from '../../../lib/cn'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { useGameCatalog } from '../../game/useGameCatalog'
import { AssetMedia } from '../../pictures/AssetMedia'
import { openArtMenu } from '../stageVisuals'

export type CreatorStepId = 'identity' | 'calling' | 'stats' | 'gear'

export interface CreatedCharacterResult {
  id: string
  title: string
  image: string | null
}

const DEFAULT_STAT_KEYS: readonly { key: string; label: string; default: number; min: number; max: number }[] = [
  { key: 'str', label: 'Strength', default: 10, min: 1, max: 30 },
  { key: 'dex', label: 'Dexterity', default: 10, min: 1, max: 30 },
  { key: 'con', label: 'Constitution', default: 10, min: 1, max: 30 },
  { key: 'int', label: 'Intelligence', default: 10, min: 1, max: 30 },
  { key: 'wis', label: 'Wisdom', default: 10, min: 1, max: 30 },
  { key: 'cha', label: 'Charisma', default: 10, min: 1, max: 30 }
]

const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8]

function roll4d6DropLowest(): number {
  const rolls = [0, 0, 0, 0].map(() => 1 + Math.floor(Math.random() * 6))
  rolls.sort((a, b) => b - a)
  return rolls[0] + rolls[1] + rolls[2]
}

/**
 * Interactive step-by-step Character Sheet Creation Walkthrough.
 * Uses Seven's real `GameCatalog` (Classes, Traits, Stats, Items, Abilities),
 * 1-click `openArtMenu` Portrait Studio, and saves a genuine `CharacterSheet` via `sheets.save`.
 */
interface ResolvedTemplateEntry {
  id: string
  name: string
  description: string
  image: string | null
}

function listTemplates(catalog: Catalog | null, kind: string): ResolvedTemplateEntry[] {
  if (!catalog?.templates) return []
  const rawMap = catalog.templates(kind)
  return Object.entries(rawMap).map(([id, raw]) => {
    const tpl = catalog.entity(kind, id)
    const imgComp = tpl?.components.find((c) => typeof c.image === 'string' && c.image.trim())
    const image =
      (typeof raw.image === 'string' && raw.image.trim()) ||
      (typeof imgComp?.image === 'string' && imgComp.image.trim()) ||
      null
    return {
      id,
      name: tpl?.name || (typeof raw.name === 'string' && raw.name.trim()) || id,
      description: tpl?.description || (typeof raw.description === 'string' ? raw.description : '') || '',
      image
    }
  })
}

export function CharacterCreationWalkthrough({
  heading = 'Forge Character Sheet',
  confirmLabel = 'Create Character →',
  enabledSteps = ['identity', 'calling', 'stats', 'gear'],
  onComplete,
  onCancel
}: {
  heading?: string
  confirmLabel?: string
  enabledSteps?: readonly CreatorStepId[]
  onComplete: (created: CreatedCharacterResult) => void | Promise<void>
  onCancel?: () => void
}) {
  const catalog = useGameCatalog()
  const classes = useMemo(() => listTemplates(catalog, CLASS_TEMPLATES), [catalog])
  const traits = useMemo(() => listTemplates(catalog, TRAIT_TEMPLATES), [catalog])
  const items = useMemo(() => listTemplates(catalog, ITEM_TEMPLATES), [catalog])
  const abilities = useMemo(() => listTemplates(catalog, ABILITY_TEMPLATES), [catalog])
  const statDefs = useMemo(() => {
    const fromCat = catalog?.stats('attribute') ?? []
    if (fromCat.length) {
      return fromCat.map((s) => ({
        key: s.id,
        label: s.label,
        default: s.default,
        min: s.min,
        max: s.max
      }))
    }
    return [...DEFAULT_STAT_KEYS]
  }, [catalog])

  const activeSteps = useMemo<CreatorStepId[]>(() => {
    const out: CreatorStepId[] = []
    const requested = enabledSteps.length ? enabledSteps : (['identity', 'calling', 'stats', 'gear'] as const)
    if (requested.includes('identity')) out.push('identity')
    if (requested.includes('calling')) out.push('calling')
    if (requested.includes('stats')) out.push('stats')
    if (requested.includes('gear') && (items.length > 0 || abilities.length > 0)) out.push('gear')
    return out.length ? out : ['identity']
  }, [enabledSteps, items.length, abilities.length])

  const [stepIdx, setStepIdx] = useState(0)
  const [name, setName] = useState('')
  const [epithet, setEpithet] = useState('')
  const [origin, setOrigin] = useState('')
  const [bio, setBio] = useState('')
  const [portrait, setPortrait] = useState<string | null>(null)
  const [pickedClassId, setPickedClassId] = useState<string>('')
  const [pickedTraitIds, setPickedTraitIds] = useState<string[]>([])
  const [stats, setStats] = useState<Record<string, number>>(() =>
    Object.fromEntries(DEFAULT_STAT_KEYS.map((s, idx) => [s.key, STANDARD_ARRAY[idx] ?? 10]))
  )
  const [pickedItemIds, setPickedItemIds] = useState<string[]>([])
  const [pickedAbilityIds, setPickedAbilityIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const safeIdx = Math.max(0, Math.min(stepIdx, activeSteps.length - 1))
  const currentStep = activeSteps[safeIdx]
  const isLastStep = safeIdx === activeSteps.length - 1

  const STEP_LABELS: Record<CreatorStepId, string> = {
    identity: 'Identity & Portrait',
    calling: 'Origin & Calling',
    stats: 'Attributes',
    gear: 'Gear & Abilities'
  }

  const toggleInList = (list: string[], id: string, max?: number): string[] => {
    if (list.includes(id)) return list.filter((x) => x !== id)
    if (max && list.length >= max) return [...list.slice(1), id]
    return [...list, id]
  }

  const handleSave = async () => {
    if (saving) return
    const cleanName = name.trim() || 'Unnamed Hero'
    setSaving(true)
    try {
      const pickedClass = classes.find((c) => c.id === pickedClassId)
      const pickedTraitNames = pickedTraitIds
        .map((id) => traits.find((t) => t.id === id)?.name)
        .filter((x): x is string => Boolean(x))
      const pickedItemNames = pickedItemIds
        .map((id) => items.find((i) => i.id === id)?.name)
        .filter((x): x is string => Boolean(x))
      const pickedAbilityNames = pickedAbilityIds
        .map((id) => abilities.find((a) => a.id === id)?.name)
        .filter((x): x is string => Boolean(x))

      const fields: string[] = []
      const values: Record<string, string> = {}
      const addField = (k: string, v: string) => {
        if (!v.trim()) return
        fields.push(k)
        values[k] = v.trim()
      }
      addField('Epithet', epithet)
      addField('Origin', origin)
      addField('Calling', pickedClass?.name || '')
      addField('Traits', pickedTraitNames.join(', '))
      addField('Background', bio)
      addField('Starting Gear', pickedItemNames.join(', '))
      addField('Starting Abilities', pickedAbilityNames.join(', '))

      const statSummary = statDefs.map((s) => `${s.label} ${stats[s.key] ?? s.default}`).join(' · ')
      addField('Attributes', statSummary)

      const saved = await engine('sheets.save', {
        id: null,
        title: cleanName,
        fields,
        values
      })
      if (portrait) {
        await engine('sheets.setImage', { id: saved.id, image: portrait }).catch(failed('Could not set the portrait'))
      }
      toast.success('Character Sheet Created', `Saved "${saved.title}" to Characters`)
      await onComplete({ id: saved.id, title: saved.title, image: portrait })
    } catch (err) {
      failed('Could not create character sheet')(err)
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col justify-between gap-4 py-2">
      {/* Step Header & Progress Rail */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="font-label text-[10px] font-bold caps-12 text-accent">
            Step {safeIdx + 1} of {activeSteps.length} · {STEP_LABELS[currentStep]}
          </span>
          <h1 className="font-display text-[22px] font-bold tracking-tight text-ink">{heading}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {activeSteps.map((st, idx) => (
            <button
              key={st}
              type="button"
              onClick={() => setStepIdx(idx)}
              className={cn(
                'inline-flex items-center gap-1 border px-2.5 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
                idx === safeIdx
                  ? 'border-accent bg-accent/18 text-accent'
                  : idx < safeIdx
                    ? 'border-ok/45 tone-panel-75 text-ink hover:border-accent'
                    : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              <span>{idx + 1}.</span>
              <span>{STEP_LABELS[st]}</span>
            </button>
          ))}
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="ml-2 px-2 py-1 font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>
      </div>

      {/* Center Step Plaque */}
      <div className="shell-slate flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto border-t-2 border-t-accent p-5 shadow-2xl">
        {/* STEP 1: IDENTITY & PORTRAIT */}
        {currentStep === 'identity' && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-[200px_1fr]">
            <div className="flex flex-col items-center gap-2">
              <div className="relative h-[260px] w-[184px] overflow-hidden border border-line/60 bg-bg">
                <button
                  type="button"
                  title={portrait ? 'Change character portrait' : 'Pick or AI-generate portrait'}
                  onClick={(e) =>
                    openArtMenu(e, {
                      title: `Portrait — ${name || 'New Character'}`,
                      prompt: `${name || 'RPG hero'} ${epithet} ${origin} ${bio}`.trim(),
                      currentImage: portrait,
                      onPicked: (assetId) => setPortrait(assetId || null)
                    })
                  }
                  className="group flex h-full w-full flex-col items-center justify-center gap-2 cursor-pointer"
                >
                  {portrait ? (
                    <AssetMedia id={portrait} className="h-full w-full object-cover object-top" />
                  ) : (
                    <>
                      <UserRound className="h-10 w-10 text-dim/40" />
                      <span className="inline-flex items-center gap-1 border border-accent/45 bg-accent/12 px-2.5 py-1 font-ui text-[11px] font-semibold text-accent group-hover:bg-accent group-hover:text-on-accent">
                        <ImagePlus className="h-3.5 w-3.5" />
                        Pick / Generate Art
                      </span>
                    </>
                  )}
                </button>
                {portrait && (
                  <button
                    type="button"
                    title="Clear portrait"
                    onClick={() => setPortrait(null)}
                    className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center border border-line/60 tone-panel-90 text-dim hover:border-alert hover:text-alert cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <span className="font-ui text-[10px] text-faint">Click frame for AI Generate or Vault Art</span>
            </div>

            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Character Name</span>
                  <input
                    type="text"
                    autoFocus
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Lyra Vesper…"
                    className="h-9 border border-line/60 tone-well-80 px-3 font-display text-[15px] font-bold text-ink placeholder:text-faint focus:border-accent focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Epithet / Role</span>
                  <input
                    type="text"
                    value={epithet}
                    onChange={(e) => setEpithet(e.target.value)}
                    placeholder="Discount Summoner for Hire"
                    className="h-9 border border-line/60 tone-well-80 px-3 font-ui text-[12.5px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Origin / Ancestry / Background</span>
                <input
                  type="text"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="Half-Elf · Former Guild Clerk"
                  className="h-8 max-w-md border border-line/60 tone-well-80 px-3 font-ui text-[12px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
                />
              </label>
              <label className="flex flex-1 flex-col gap-1">
                <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Concept &amp; Story</span>
                <LinkTextarea
                  rows={4}
                  value={bio}
                  onValue={setBio}
                  placeholder="Personality, quirks, goals, or past ties…"
                  roomyLabel="Concept & Story"
                  className="flex-1 resize-none p-3 font-serif text-[13.5px] leading-relaxed"
                />
              </label>
            </div>
          </div>
        )}

        {/* STEP 2: ORIGIN & CALLING (CLASSES + TRAITS) */}
        {currentStep === 'calling' && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">
                Calling / Class {classes.length ? `(${classes.length} available)` : ''}
              </span>
              {classes.length > 0 ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {classes.map((cls) => {
                    const picked = pickedClassId === cls.id
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => setPickedClassId(picked ? '' : cls.id)}
                        className={cn(
                          'relative flex flex-col items-center gap-1.5 border p-2.5 text-center transition-colors cursor-pointer',
                          picked ? 'border-accent bg-accent/15' : 'border-line/45 tone-well-60 hover:border-accent'
                        )}
                      >
                        {picked && (
                          <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center bg-accent text-on-accent">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                        )}
                        <GameArtTile image={cls.image} label={cls.name} category="class" size="md" />
                        <span className="font-display text-[12px] font-bold text-ink">{cls.name}</span>
                        {cls.description && (
                          <span className="line-clamp-2 font-serif text-[10.5px] text-dim">{cls.description}</span>
                        )}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <p className="font-ui text-[11.5px] text-dim">
                  No catalog Classes defined yet — set Calling / Origin freely in the Identity step or proceed directly.
                </p>
              )}
            </div>

            {traits.length > 0 && (
              <div className="flex flex-col gap-1.5 border-t border-line/35 pt-3">
                <span className="font-label text-[9.5px] font-bold caps-8 text-tint-cyan">
                  Traits ({pickedTraitIds.length} picked)
                </span>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {traits.map((tr) => {
                    const picked = pickedTraitIds.includes(tr.id)
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => setPickedTraitIds((prev) => toggleInList(prev, tr.id, 4))}
                        className={cn(
                          'flex items-center gap-2 border p-1.5 text-left transition-colors cursor-pointer',
                          picked ? 'border-tint-cyan bg-tint-cyan/15' : 'border-line/45 tone-well-60 hover:border-tint-cyan'
                        )}
                      >
                        <GameArtTile image={tr.image} label={tr.name} category="trait" size="xs" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-ui text-[11px] font-semibold text-ink">{tr.name}</div>
                          {tr.description && <div className="line-clamp-1 text-[9.5px] text-dim">{tr.description}</div>}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 3: COMPACT ATTRIBUTES GRID */}
        {currentStep === 'stats' && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Core Attributes</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setStats(Object.fromEntries(statDefs.map((s) => [s.key, roll4d6DropLowest()])))
                  }
                  className="inline-flex h-7 items-center gap-1.5 border border-accent/55 bg-accent/12 px-2.5 font-ui text-[11px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
                >
                  <Dices className="h-3.5 w-3.5" />
                  Roll 4d6
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setStats(Object.fromEntries(statDefs.map((s, idx) => [s.key, STANDARD_ARRAY[idx] ?? 10])))
                  }
                  className="inline-flex h-7 items-center gap-1.5 border border-line/55 tone-panel-80 px-2.5 font-ui text-[11px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
                >
                  Standard Array
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
              {statDefs.map((s) => {
                const val = stats[s.key] ?? s.default
                const mod = Math.floor((val - 10) / 2)
                return (
                  <div
                    key={s.key}
                    className="flex flex-col items-center gap-1.5 border border-line/50 tone-well-70 p-2.5"
                  >
                    <span className="truncate max-w-full font-label text-[9.5px] font-bold caps-8 text-accent" title={s.label}>
                      {s.label}
                    </span>
                    <span className="font-display text-[22px] font-bold leading-none text-ink">{val}</span>
                    <span className="font-data text-[10.5px] text-dim">
                      {mod >= 0 ? `+${mod}` : String(mod)}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setStats((prev) => ({ ...prev, [s.key]: Math.max(s.min, (prev[s.key] ?? s.default) - 1) }))}
                        className="flex h-6 w-6 items-center justify-center border border-line/55 tone-panel-80 text-dim hover:text-ink cursor-pointer"
                      >
                        −
                      </button>
                      <button
                        type="button"
                        onClick={() => setStats((prev) => ({ ...prev, [s.key]: Math.min(s.max, (prev[s.key] ?? s.default) + 1) }))}
                        className="flex h-6 w-6 items-center justify-center border border-line/55 tone-panel-80 text-dim hover:text-accent cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* STEP 4: STARTING GEAR & ABILITIES */}
        {currentStep === 'gear' && (
          <div className="flex flex-col gap-4">
            {items.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">
                  Starting Gear ({pickedItemIds.length} picked)
                </span>
                <div className="grid max-h-44 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-5">
                  {items.map((item) => {
                    const picked = pickedItemIds.includes(item.id)
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={item.description || item.name}
                        onClick={() => setPickedItemIds((prev) => toggleInList(prev, item.id))}
                        className={cn(
                          'relative flex flex-col items-center gap-1 border p-1.5 text-center cursor-pointer',
                          picked ? 'border-accent bg-accent/15' : 'border-line/45 tone-well-60 hover:border-accent'
                        )}
                      >
                        {picked && (
                          <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center bg-accent text-on-accent">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                        )}
                        <GameArtTile image={item.image} label={item.name} category="item" size="sm" />
                        <span className="line-clamp-1 w-full font-ui text-[10px] font-semibold text-ink">{item.name}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {abilities.length > 0 && (
              <div className="flex flex-col gap-1.5 border-t border-line/35 pt-3">
                <span className="font-label text-[9.5px] font-bold caps-8 text-tint-cyan">
                  Starting Abilities ({pickedAbilityIds.length} picked)
                </span>
                <div className="grid max-h-44 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-5">
                  {abilities.map((ab) => {
                    const picked = pickedAbilityIds.includes(ab.id)
                    return (
                      <button
                        key={ab.id}
                        type="button"
                        title={ab.description || ab.name}
                        onClick={() => setPickedAbilityIds((prev) => toggleInList(prev, ab.id))}
                        className={cn(
                          'relative flex flex-col items-center gap-1 border p-1.5 text-center cursor-pointer',
                          picked ? 'border-tint-cyan bg-tint-cyan/15' : 'border-line/45 tone-well-60 hover:border-tint-cyan'
                        )}
                      >
                        {picked && (
                          <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center bg-tint-cyan text-on-accent">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                        )}
                        <GameArtTile image={ab.image} label={ab.name} category="ability" size="sm" />
                        <span className="line-clamp-1 w-full font-ui text-[10px] font-semibold text-ink">{ab.name}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Navigation */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={safeIdx === 0}
          onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
          className="shell-slate inline-flex h-9 items-center gap-1.5 px-4 font-ui text-[12px] font-semibold text-dim hover:text-ink disabled:opacity-30 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>

        {isLastStep ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="shell-slate inline-flex h-10 items-center gap-2 border-l-2 border-l-accent bg-accent/18 px-6 font-display text-[13px] font-bold text-accent hover:bg-accent hover:text-on-accent disabled:opacity-40 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            <span>{saving ? 'Saving Sheet…' : confirmLabel}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setStepIdx((i) => Math.min(activeSteps.length - 1, i + 1))}
            className="shell-slate inline-flex h-10 items-center gap-2 border-l-2 border-l-accent bg-accent/15 px-5 font-display text-[13px] font-bold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
          >
            <span>Next: {STEP_LABELS[activeSteps[safeIdx + 1]]}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  )
}
