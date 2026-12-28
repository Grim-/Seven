import { Sparkles, X } from 'lucide-react'
import { Trait, Traits } from '@shared/game/components'
import type { ComponentDef } from '@shared/game/core'
import { TRAIT_TEMPLATES } from '@shared/game/defs'
import { GameArtTile } from '../../game/ui'
import { BrowsePick, type BrowseOption } from '../ui/BrowsePick'
import { useGameCatalog } from './useGameCatalog'
import { useGameDefs } from './useGameDefs'

/**
 * Direct Trait definition picker for Map Objects and Entities (traits are Game Definitions
 * that *use* pieces, never pieces picked from "Add piece").
 */
export function EntityTraitsBar({
  comps,
  onChange
}: {
  comps: ComponentDef[]
  onChange: (next: ComponentDef[]) => void
}) {
  const catalog = useGameCatalog()
  const defs = useGameDefs(TRAIT_TEMPLATES).list ?? []
  const holderIdx = comps.findIndex((c) => c.type === Traits.type)
  const holder = holderIdx >= 0 ? comps[holderIdx] : null
  const assigned: ComponentDef[] = (Array.isArray(holder?.comps) ? (holder.comps as ComponentDef[]) : []).filter((c) => c.type === Trait.type)
  const assignedIds = new Set(assigned.map((t) => String(t.id ?? '').trim()).filter(Boolean))

  const options: BrowseOption[] = defs
    .filter((d) => !assignedIds.has(d.id))
    .map((d) => ({
      value: d.id,
      label: d.name,
      group: d.values.signal ? 'Reactive' : 'Passive',
      note: d.notes || undefined
    }))

  const setAssigned = (nextTraits: ComponentDef[]) => {
    const rest = comps.filter((c) => c.type !== Traits.type)
    if (nextTraits.length === 0) {
      onChange(rest)
      return
    }
    const nextHolder: ComponentDef = { ...(holder ?? { type: Traits.type }), type: Traits.type, comps: nextTraits }
    onChange([...rest, nextHolder])
  }

  const addTrait = (id: string | null) => {
    if (!id) return
    const def = defs.find((d) => d.id === id)
    if (!def) return
    const tpl = catalog?.template(TRAIT_TEMPLATES, id)
    const defImage = typeof def.values.image === 'string' ? def.values.image : undefined
    const entry: ComponentDef = tpl
      ? { ...structuredClone(tpl), type: Trait.type, id: def.id }
      : {
          ...structuredClone(def.values),
          type: Trait.type,
          id: def.id,
          label: def.name,
          ...(defImage ? { image: defImage } : {}),
          ...(def.notes ? { description: def.notes } : {})
        }
    setAssigned([...assigned, entry])
  }

  const removeTrait = (index: number) => {
    setAssigned(assigned.filter((_, i) => i !== index))
  }

  if (defs.length === 0 && assigned.length === 0) return null

  return (
    <div className="flex flex-col gap-1.5 border border-line/40 tone-well-40 p-2 font-ui">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 font-label text-[10px] font-bold caps-10 text-dim">
          <Sparkles className="h-3 w-3 text-tint-purple" />
          Traits {assigned.length > 0 ? `(${assigned.length})` : ''}
        </span>
        {options.length > 0 && (
          <div className="w-40">
            <BrowsePick
              value={null}
              options={options}
              placeholder="+ Add trait"
              searchable={options.length > 6}
              onChange={addTrait}
            />
          </div>
        )}
      </div>

      {assigned.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {assigned.map((t, idx) => {
            const id = String(t.id ?? '')
            const def = defs.find((d) => d.id === id)
            const label = def?.name ?? String(t.label || id || 'Trait')
            const defImage = typeof def?.values.image === 'string' ? def.values.image : undefined
            const image = defImage ?? (typeof t.image === 'string' ? t.image : undefined)
            return (
              <span
                key={`${id || 'trait'}_${idx}`}
                title={def?.notes || String(t.description || label)}
                className="inline-flex items-center gap-1 border border-tint-purple/40 bg-tint-purple/10 px-1.5 py-0.5 text-[11px] text-ink"
              >
                <GameArtTile image={image} label={label} category="trait" size="xs" />
                <span>{label}</span>
                <button
                  type="button"
                  onClick={() => removeTrait(idx)}
                  title={`Remove "${label}"`}
                  className="text-dim hover:text-alert cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}
