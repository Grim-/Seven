import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { WORLD_MUTATION_KINDS, type WorldMutation } from '@shared/game/mutations'
import { createDefaultMutation, getMutationEditor } from './mutations/registry'
import type { StoryboardLiveOptions } from './mutations/useStoryboardLiveOptions'

// Auto-discover every self-registering mutation editor module
import.meta.glob('./mutations/editors/*.tsx', { eager: true })

export { useStoryboardLiveOptions, type StoryboardLiveOptions } from './mutations/useStoryboardLiveOptions'

export function defaultWorldMutation(kind: WorldMutation['kind']): WorldMutation {
  return createDefaultMutation(kind)
}

/**
 * Full inline editor for all `WorldMutation` kinds, backed by live World & Catalog pickers.
 */
export function WorldMutationListEditor({
  mutations,
  options,
  onChange
}: {
  mutations: WorldMutation[]
  options: StoryboardLiveOptions
  onChange: (next: WorldMutation[]) => void
}) {
  const [pickerOpen, setPickerOpen] = useState(mutations.length === 0)
  const patchAt = (idx: number, nextMut: WorldMutation) => {
    onChange(mutations.map((m, i) => (i === idx ? nextMut : m)))
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">
          Mutations ({mutations.length})
        </span>
        <button
          type="button"
          onClick={() => setPickerOpen((v) => !v)}
          className="inline-flex h-6 items-center gap-1 border border-accent/50 bg-accent/10 px-2 font-ui text-[10.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
        >
          <Plus className="h-3 w-3" />
          Add Mutation
        </button>
      </div>

      {pickerOpen && (
        <div className="flex flex-wrap gap-1 border border-accent/35 tone-well-70 p-2">
          {WORLD_MUTATION_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                onChange([...mutations, defaultWorldMutation(k)])
                setPickerOpen(false)
              }}
              className="border border-line/45 tone-panel-80 px-2 py-0.5 font-ui text-[10.5px] font-semibold capitalize text-dim hover:border-accent hover:text-ink cursor-pointer"
            >
              + {k.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      )}

      {mutations.length === 0 ? (
        <div className="text-[10.5px] text-faint">
          Pick a mutation above to modify flags, NPCs, places, factions, items, or events.
        </div>
      ) : (
        mutations.map((mut, idx) => {
          const def = getMutationEditor(mut.kind)
          const Editor = def?.Component
          return (
            <div key={idx} className="flex flex-col gap-1.5 border-l-2 border-l-ok/60 tone-well-50 p-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-[9.5px] font-bold caps-8 text-ok">
                  {mut.kind.replace(/_/g, ' ')}
                </span>
                <button
                  type="button"
                  title="Remove mutation"
                  onClick={() => onChange(mutations.filter((_, mi) => mi !== idx))}
                  className="text-dim hover:text-alert cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
              {Editor ? (
                <Editor mut={mut} options={options} onChange={(nextMut) => patchAt(idx, nextMut)} />
              ) : null}
            </div>
          )
        })
      )}
    </div>
  )
}
