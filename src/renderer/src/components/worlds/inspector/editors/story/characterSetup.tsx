import { useMemo, useState } from 'react'
import { Ban, Check, Pin, Plus, Tag, X } from 'lucide-react'
import { showName } from '@shared/ids'
import { actorLink } from '@shared/worldNpcs'
import { cn } from '../../../../../lib/cn'
import { useData } from '../../../../../store/data'
import { useKindEntries } from '../../../../../views/data/useKindEntries'
import { CharacterAvatar } from '../../../../chat/CharacterAvatar'
import { useEntryPreview } from '../../../../entries/entryPreview'
import { AssetMedia } from '../../../../pictures/AssetMedia'
import { Segmented } from '../../../../ui'
import { VarKeyPicker } from '../../pickers'
import { registerNodeInspector } from '../../registry'
import { Field } from '../../shared'
import { StoryLinkInput } from '../../StoryLinkInput'

function HeroRosterTile({
  id,
  title,
  fallbackImage,
  tags,
  picked,
  pinned,
  excluded,
  included,
  onTogglePick,
  onTogglePin,
  onToggleExclude
}: {
  id: string
  title: string
  fallbackImage?: string | null
  tags: readonly string[]
  picked: boolean
  pinned: boolean
  excluded: boolean
  included: boolean
  onTogglePick: () => void
  onTogglePin: () => void
  onToggleExclude: () => void
}) {
  const preview = useEntryPreview(actorLink(id))
  const img = (preview && !('missing' in preview) ? preview.image : null) ?? fallbackImage ?? null
  return (
    <div
      className={cn(
        'group relative flex flex-col items-center gap-1 border p-1.5 text-center transition-all',
        excluded
          ? 'border-alert/50 bg-alert/8 opacity-55'
          : pinned
            ? 'border-tint-cyan bg-tint-cyan/12'
            : picked
              ? 'border-accent bg-accent/15'
              : included
                ? 'border-line/45 tone-well-60 hover:border-accent'
                : 'border-line/30 tone-well-40 opacity-50 hover:opacity-100'
      )}
    >
      {/* Top-Left Pin + Top-Right Blacklist quick toggles */}
      <button
        type="button"
        title={pinned ? `Unpin ${showName(title)}` : `Pin ${showName(title)} to front of selection`}
        onClick={(e) => {
          e.stopPropagation()
          onTogglePin()
        }}
        className={cn(
          'absolute left-1 top-1 z-10 flex h-4 w-4 items-center justify-center border cursor-pointer transition-opacity',
          pinned
            ? 'border-tint-cyan bg-tint-cyan text-on-accent opacity-100'
            : 'border-line/55 tone-panel-90 text-dim opacity-0 group-hover:opacity-100 hover:border-tint-cyan hover:text-tint-cyan'
        )}
      >
        <Pin className="h-2.5 w-2.5" />
      </button>
      <button
        type="button"
        title={excluded ? `Remove ${showName(title)} from blacklist` : `Blacklist ${showName(title)} (hide from selection)`}
        onClick={(e) => {
          e.stopPropagation()
          onToggleExclude()
        }}
        className={cn(
          'absolute right-1 top-1 z-10 flex h-4 w-4 items-center justify-center border cursor-pointer transition-opacity',
          excluded
            ? 'border-alert bg-alert text-on-accent opacity-100'
            : 'border-line/55 tone-panel-90 text-dim opacity-0 group-hover:opacity-100 hover:border-alert hover:text-alert'
        )}
      >
        <Ban className="h-2.5 w-2.5" />
      </button>

      <button
        type="button"
        title={
          excluded
            ? `${showName(title)} is blacklisted`
            : picked
              ? `Remove ${showName(title)} from curated lineup`
              : `Curate ${showName(title)} into lineup`
        }
        onClick={onTogglePick}
        className="flex w-full flex-col items-center gap-1 cursor-pointer"
      >
        <div className="relative h-14 w-12 overflow-hidden border border-line/40 bg-bg">
          {img ? (
            <AssetMedia id={img} className="h-full w-full object-cover object-top" />
          ) : (
            <CharacterAvatar sheetId={id} size={48} />
          )}
          {picked && !excluded && (
            <span className="absolute bottom-0 right-0 flex h-3.5 w-3.5 items-center justify-center bg-accent text-on-accent">
              <Check className="h-2.5 w-2.5" />
            </span>
          )}
        </div>
        <span className={cn('line-clamp-1 w-full font-display text-[10px] font-bold text-ink', excluded && 'line-through text-dim')}>
          {showName(title)}
        </span>
        {tags.length > 0 && (
          <span className="line-clamp-1 w-full font-ui text-[8.5px] text-faint">
            {tags.slice(0, 2).join(', ')}
          </span>
        )}
      </button>
    </div>
  )
}

registerNodeInspector('character_setup', function CharacterSetupEditor({ node, opts, onPatchData }) {
  const kindSheets = useKindEntries('sheet') ?? []
  const pages = useData((s) => s.pages)
  const d = node.data
  const assignTarget = d.assignTarget ?? 'player'

  const [tagDraft, setTagDraft] = useState('')

  const sheets = useMemo(() => {
    const byId = new Map<string, { id: string; title: string; image?: string | null; tags: string[] }>()
    for (const h of kindSheets) byId.set(h.id, { id: h.id, title: h.title, tags: h.tags ?? [] })
    for (const p of pages) {
      if (p.type !== 'sheet') continue
      const existing = byId.get(p.id)
      if (existing) {
        if (!existing.image && p.image) existing.image = p.image
      } else {
        byId.set(p.id, { id: p.id, title: p.title, image: p.image, tags: [] })
      }
    }
    return [...byId.values()]
  }, [kindSheets, pages])

  const allSheetTags = useMemo(() => {
    const set = new Set<string>()
    for (const s of sheets) {
      for (const t of s.tags) if (t.trim()) set.add(t.trim().toLowerCase())
    }
    for (const t of d.includeTags ?? []) if (t.trim()) set.add(t.trim().toLowerCase())
    return [...set].sort()
  }, [sheets, d.includeTags])

  const selectedIds = d.presetSheets ?? []
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const includeTags = d.includeTags ?? []
  const includeTagSet = useMemo(() => new Set(includeTags.map((t) => t.toLowerCase())), [includeTags])
  const excludeIds = d.excludeSheets ?? []
  const excludeSet = useMemo(() => new Set(excludeIds), [excludeIds])
  const pinnedIds = d.pinnedSheets ?? []
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds])

  const toggleHero = (id: string) => {
    const next = selectedSet.has(id)
      ? selectedIds.filter((x) => x !== id)
      : [...selectedIds, id]
    onPatchData({ presetSheets: next.length ? next : undefined })
  }

  const togglePin = (id: string) => {
    const next = pinnedSet.has(id) ? pinnedIds.filter((x) => x !== id) : [...pinnedIds, id]
    onPatchData({
      pinnedSheets: next.length ? next : undefined,
      ...(excludeSet.has(id) ? { excludeSheets: excludeIds.filter((x) => x !== id) } : {})
    })
  }

  const toggleExclude = (id: string) => {
    const next = excludeSet.has(id) ? excludeIds.filter((x) => x !== id) : [...excludeIds, id]
    onPatchData({
      excludeSheets: next.length ? next : undefined,
      ...(pinnedSet.has(id) ? { pinnedSheets: pinnedIds.filter((x) => x !== id) } : {})
    })
  }

  const toggleTag = (tag: string) => {
    const clean = tag.trim().toLowerCase()
    if (!clean) return
    const next = includeTagSet.has(clean)
      ? includeTags.filter((t) => t.toLowerCase() !== clean)
      : [...includeTags, clean]
    onPatchData({ includeTags: next.length ? next : undefined })
  }

  const isSheetIncluded = (s: { id: string; tags: string[] }): boolean => {
    if (excludeSet.has(s.id)) return false
    if (pinnedSet.has(s.id)) return true
    if (selectedIds.length > 0) return selectedSet.has(s.id)
    if (includeTagSet.size > 0) return s.tags.some((t) => includeTagSet.has(t.toLowerCase()))
    return true
  }

  const includedCount = useMemo(() => sheets.filter(isSheetIncluded).length, [sheets, excludeSet, pinnedSet, selectedIds, selectedSet, includeTagSet])

  return (
    <div className="flex flex-col gap-3">
      {/* Decoupled Target Binding: Player, Variable {{var}}, or Party Member */}
      <Field label="Assign Selected Character To">
        <Segmented
          value={assignTarget}
          options={[
            { value: 'player', label: 'Player' },
            { value: 'variable', label: 'Variable {{var}}' },
            { value: 'party_member', label: 'Party Member' }
          ]}
          onChange={(next) =>
            onPatchData({
              assignTarget: next,
              ...(next === 'variable' && !d.targetVarName ? { targetVarName: 'chosen_character' } : {})
            })
          }
        />
      </Field>

      {assignTarget === 'variable' && (
        <div className="flex flex-col gap-2 border-l-2 border-l-tint-cyan/60 tone-well-50 p-2">
          <Field label="Save Into {{var}}" hint="also sets {{var}}.name & {{var}}.sheet">
            <VarKeyPicker
              value={d.targetVarName || 'chosen_character'}
              options={opts.flags}
              placeholder="rival / starter / companion"
              onChange={(targetVarName) => onPatchData({ targetVarName })}
            />
          </Field>
          <button
            type="button"
            onClick={() => onPatchData({ alsoAddToParty: !d.alsoAddToParty })}
            className={cn(
              'inline-flex items-center gap-1.5 self-start border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
              d.alsoAddToParty
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-line/45 tone-panel-80 text-dim hover:text-ink'
            )}
          >
            {d.alsoAddToParty && <Check className="h-3 w-3" />}
            Also recruit selected character into Party
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Stage Eyebrow" hint="optional">
          <StoryLinkInput
            value={d.pickerHeading ?? ''}
            onValue={(pickerHeading) => onPatchData({ pickerHeading: pickerHeading || undefined })}
            placeholder={assignTarget === 'player' ? 'Choose Your Hero' : 'Select Character'}
          />
        </Field>
        <Field label="Confirm Button" hint="supports {{name}}">
          <StoryLinkInput
            value={d.pickerActionLabel ?? ''}
            onValue={(pickerActionLabel) => onPatchData({ pickerActionLabel: pickerActionLabel || undefined })}
            placeholder={assignTarget === 'player' ? 'Play as {{name}}' : 'Choose {{name}}'}
          />
        </Field>
      </div>

      {/* Mode Toggle Pills */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onPatchData({ allowPresets: d.allowPresets === false })}
          className={cn(
            'inline-flex items-center gap-1.5 border px-2.5 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
            d.allowPresets !== false
              ? 'border-accent bg-accent/15 text-accent'
              : 'border-line/45 tone-well-60 text-dim hover:text-ink'
          )}
        >
          {d.allowPresets !== false && <Check className="h-3 w-3" />}
          Character Cards
        </button>
        <button
          type="button"
          onClick={() => onPatchData({ allowSheetWalkthrough: !d.allowSheetWalkthrough })}
          className={cn(
            'inline-flex items-center gap-1.5 border px-2.5 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
            d.allowSheetWalkthrough
              ? 'border-tint-cyan bg-tint-cyan/15 text-tint-cyan'
              : 'border-line/45 tone-well-60 text-dim hover:text-ink'
          )}
        >
          {d.allowSheetWalkthrough && <Check className="h-3 w-3" />}
          Guided Sheet Walkthrough
        </button>
        <button
          type="button"
          onClick={() => onPatchData({ allowAgentSynthesis: d.allowAgentSynthesis === false })}
          className={cn(
            'inline-flex items-center gap-1.5 border px-2.5 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
            d.allowAgentSynthesis !== false
              ? 'border-accent bg-accent/15 text-accent'
              : 'border-line/45 tone-well-60 text-dim hover:text-ink'
          )}
        >
          {d.allowAgentSynthesis !== false && <Check className="h-3 w-3" />}
          AI Persona Prompt
        </button>
      </div>

      {d.allowPresets !== false && (
        <div className="flex flex-col gap-2 border-t border-line/35 pt-2">
          {/* Filter by Sheet Tags */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 font-label text-[9px] font-bold caps-8 text-accent-soft">
                <Tag className="h-2.5 w-2.5" /> Filter by Sheet Tags
              </span>
              {includeTags.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPatchData({ includeTags: undefined })}
                  className="font-ui text-[9.5px] font-semibold text-dim hover:text-accent cursor-pointer"
                >
                  Clear tags
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {allSheetTags.map((tag) => {
                const active = includeTagSet.has(tag)
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={cn(
                      'inline-flex h-5 items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                      active
                        ? 'border-accent bg-accent/18 text-accent'
                        : 'border-line/45 tone-well-60 text-dim hover:border-accent hover:text-ink'
                    )}
                  >
                    <span>#{tag}</span>
                    {active && <X className="h-2.5 w-2.5" />}
                  </button>
                )
              })}
              <form
                className="inline-flex items-center"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!tagDraft.trim()) return
                  if (!includeTagSet.has(tagDraft.trim().toLowerCase())) toggleTag(tagDraft)
                  setTagDraft('')
                }}
              >
                <input
                  type="text"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  placeholder="+ tag…"
                  className="h-5 w-20 border border-line/45 tone-well-80 px-1.5 font-ui text-[9.5px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
                />
                {tagDraft.trim() && (
                  <button
                    type="submit"
                    className="flex h-5 w-5 items-center justify-center border border-l-0 border-accent bg-accent/15 text-accent cursor-pointer"
                  >
                    <Plus className="h-2.5 w-2.5" />
                  </button>
                )}
              </form>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">
              Character Lineup ({includedCount} shown
              {pinnedIds.length ? ` · ${pinnedIds.length} pinned` : ''}
              {excludeIds.length ? ` · ${excludeIds.length} blacklisted` : ''})
            </span>
            {(selectedIds.length > 0 || pinnedIds.length > 0 || excludeIds.length > 0) && (
              <button
                type="button"
                title="Reset curated list, pins, and blacklist"
                onClick={() =>
                  onPatchData({
                    presetSheets: undefined,
                    pinnedSheets: undefined,
                    excludeSheets: undefined
                  })
                }
                className="font-ui text-[10px] font-semibold text-dim hover:text-accent cursor-pointer"
              >
                Reset Lineup
              </button>
            )}
          </div>
          <p className="font-ui text-[9.5px] text-faint">
            Click card to curate · Hover corner icons to Pin to front or Blacklist.
          </p>
          {sheets.length === 0 ? (
            <p className="text-[10.5px] text-faint">Create Character Sheets in Data to populate the lineup.</p>
          ) : (
            <div className="grid max-h-56 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-4">
              {sheets.map((s) => (
                <HeroRosterTile
                  key={s.id}
                  id={s.id}
                  title={s.title}
                  fallbackImage={s.image}
                  tags={s.tags}
                  picked={selectedSet.has(s.id)}
                  pinned={pinnedSet.has(s.id)}
                  excluded={excludeSet.has(s.id)}
                  included={isSheetIncluded(s)}
                  onTogglePick={() => toggleHero(s.id)}
                  onTogglePin={() => togglePin(s.id)}
                  onToggleExclude={() => toggleExclude(s.id)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {d.allowAgentSynthesis !== false && (
        <Field label="Custom Persona Prompt Placeholder">
          <StoryLinkInput
            value={d.promptPlaceholder ?? ''}
            onValue={(next) => onPatchData({ promptPlaceholder: next })}
            placeholder="Describe who you are, your calling, and your past…"
          />
        </Field>
      )}
    </div>
  )
})

const WALKTHROUGH_STEPS: readonly { id: 'identity' | 'calling' | 'stats' | 'gear'; label: string }[] = [
  { id: 'identity', label: 'Identity & Portrait' },
  { id: 'calling', label: 'Origin & Calling' },
  { id: 'stats', label: 'Attributes' },
  { id: 'gear', label: 'Gear & Abilities' }
]

registerNodeInspector('character_creator', function CharacterCreatorEditor({ node, opts, onPatchData }) {
  const d = node.data
  const assignTarget = d.assignTarget ?? 'player'
  const steps = d.creatorSteps ?? ['identity', 'calling', 'stats', 'gear']

  const toggleStep = (id: 'identity' | 'calling' | 'stats' | 'gear') => {
    const next = steps.includes(id) ? steps.filter((s) => s !== id) : [...steps, id]
    onPatchData({ creatorSteps: next.length ? next : ['identity'] })
  }

  return (
    <div className="flex flex-col gap-3">
      <Field label="Assign Created Character To">
        <Segmented
          value={assignTarget}
          options={[
            { value: 'player', label: 'Player' },
            { value: 'variable', label: 'Variable {{var}}' },
            { value: 'party_member', label: 'Party Member' }
          ]}
          onChange={(next) =>
            onPatchData({
              assignTarget: next,
              ...(next === 'variable' && !d.targetVarName ? { targetVarName: 'created_character' } : {})
            })
          }
        />
      </Field>

      {assignTarget === 'variable' && (
        <div className="flex flex-col gap-2 border-l-2 border-l-tint-cyan/60 tone-well-50 p-2">
          <Field label="Save Into {{var}}">
            <VarKeyPicker
              value={d.targetVarName || 'created_character'}
              options={opts.flags}
              placeholder="rival / companion / custom_hero"
              onChange={(targetVarName) => onPatchData({ targetVarName })}
            />
          </Field>
          <button
            type="button"
            onClick={() => onPatchData({ alsoAddToParty: !d.alsoAddToParty })}
            className={cn(
              'inline-flex items-center gap-1.5 self-start border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
              d.alsoAddToParty
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-line/45 tone-panel-80 text-dim hover:text-ink'
            )}
          >
            {d.alsoAddToParty && <Check className="h-3 w-3" />}
            Also recruit into Party
          </button>
        </div>
      )}

      <Field label="Walkthrough Steps">
        <div className="flex flex-wrap gap-1.5">
          {WALKTHROUGH_STEPS.map((st) => {
            const active = steps.includes(st.id)
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => toggleStep(st.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 border px-2.5 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
                  active
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                )}
              >
                {active && <Check className="h-3 w-3" />}
                {st.label}
              </button>
            )
          })}
        </div>
      </Field>

      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Heading" hint="optional">
          <StoryLinkInput
            value={d.pickerHeading ?? ''}
            onValue={(pickerHeading) => onPatchData({ pickerHeading: pickerHeading || undefined })}
            placeholder="Forge Your Character"
          />
        </Field>
        <Field label="Confirm Button" hint="optional">
          <StoryLinkInput
            value={d.pickerActionLabel ?? ''}
            onValue={(pickerActionLabel) => onPatchData({ pickerActionLabel: pickerActionLabel || undefined })}
            placeholder="Create Character →"
          />
        </Field>
      </div>
    </div>
  )
})
