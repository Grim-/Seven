import type { MouseEvent } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2 } from 'lucide-react'
import type { ObjectStateMatch, ObjectStateRule, PropCollision } from '@shared/maps'
import { Button, EmptyState, IconActions, InlineEdit, ScrubNumber, Segmented, openMenu, type MenuItem } from '../ui'
import { FlagSelect } from '../game/FlagSelect'
import { MapPicture } from '../pictures/MapPicture'
import { pickMapPicture } from './addImageLayer'
import { COLLISION_CHOICES } from './collisionChoices'

const MATCHES: { value: ObjectStateMatch; label: string; hint: string }[] = [
  { value: 'is_set', label: 'Set', hint: 'When the flag is set' },
  { value: 'is_not_set', label: 'Not set', hint: 'When the flag is not set' },
  { value: 'equals', label: 'Equals', hint: 'When the flag has this value' }
]

/** Reorders states and renumbers their priority so the top one wins. */
export const reordered = (states: ObjectStateRule[]): ObjectStateRule[] => states.map((s, i) => ({ ...s, priority: (states.length - i) * 10 }))

export function newObjectState(states: readonly ObjectStateRule[], collision: PropCollision): ObjectStateRule {
  return { id: crypto.randomUUID(), name: `State ${states.length + 1}`, priority: (states.length + 1) * 10, flag: '', match: 'is_set', collision }
}

/** One state's condition and fade: its flag, how the flag must match, and its opacity. */
export function ObjectStateFields({ state, world = '', onChange }: { state: ObjectStateRule; world?: string; onChange: (patch: Partial<ObjectStateRule>) => void }) {
  return (
    <div className="flex flex-col gap-1.5 font-ui text-[11px]">
      <FlagSelect world={world} value={state.flag} onChange={(flag) => onChange({ flag: flag ?? '' })} placeholder="Flag…" />
      <div className="flex flex-wrap items-center gap-1.5">
        <Segmented value={state.match ?? 'is_set'} options={MATCHES} onChange={(match) => onChange({ match })} />
        {state.match === 'equals' && <InlineEdit value={String(state.value ?? '')} placeholder="value" onSave={(value) => onChange({ value })} className="w-20 font-data" />}
      </div>
      <ScrubNumber label="Opacity" value={state.opacity ?? 1} min={0} max={1} step={0.05} defaultValue={1} onChange={(opacity) => onChange({ opacity })} />
    </div>
  )
}

/**
 * The states of an object: each one, when its flag matches, swaps the picture, collision or opacity.
 * The top state that matches wins.
 */
export function ObjectStatesEditor({
  states,
  baseCollision,
  world = '',
  onChange
}: {
  states: readonly ObjectStateRule[]
  baseCollision: PropCollision
  world?: string
  onChange: (states: ObjectStateRule[]) => void
}) {
  const update = (id: string, patch: Partial<ObjectStateRule>) => onChange(states.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  const move = (index: number, by: number) => {
    const next = [...states]
    const [rule] = next.splice(index, 1)
    next.splice(index + by, 0, rule)
    onChange(reordered(next))
  }
  const add = () => onChange(reordered([newObjectState(states, baseCollision), ...states]))
  const pickPicture = async (id: string) => {
    const picked = await pickMapPicture('the picture for this state')
    if (picked) update(id, { image: picked.ref })
  }
  const itemsFor = (rule: ObjectStateRule, index: number): MenuItem[] => [
    { label: 'Move up', icon: <ArrowUp className="h-3.5 w-3.5" />, disabled: index === 0, onSelect: () => move(index, -1) },
    { label: 'Move down', icon: <ArrowDown className="h-3.5 w-3.5" />, disabled: index === states.length - 1, onSelect: () => move(index, 1) },
    { label: 'Delete', icon: <Trash2 className="h-3.5 w-3.5" />, danger: true, onSelect: () => onChange(states.filter((s) => s.id !== rule.id)) }
  ]
  const menu = (e: MouseEvent, rule: ObjectStateRule, index: number) => openMenu(e, rule.name || 'State', itemsFor(rule, index))

  return (
    <div className="flex flex-col gap-2 font-ui text-[11px]">
      {states.length === 0 ? (
        <EmptyState title="No states">A state swaps the picture or collision while a flag holds, like an open door.</EmptyState>
      ) : (
        states.map((rule, index) => (
          <div key={rule.id} onContextMenu={(e) => menu(e, rule, index)} className="flex gap-2 border border-line/60 tone-well-60 p-2">
            <button
              type="button"
              title="Pick its picture (right-click to clear)"
              onClick={() => void pickPicture(rule.id)}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                if (rule.image) update(rule.id, { image: undefined })
              }}
              className="flex h-12 w-12 shrink-0 items-center justify-center border border-line/70 tone-panel-60 p-0.5 hover:border-accent"
            >
              {rule.image ? <MapPicture image={rule.image} className="h-full w-full" /> : <ImagePlus className="h-4 w-4 text-faint" />}
            </button>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-center gap-1">
                <span className="font-data text-[10px] text-secondary-ink">#{index + 1}</span>
                <InlineEdit value={rule.name ?? ''} placeholder={`State ${index + 1}`} onSave={(name) => update(rule.id, { name })} className="min-w-0 flex-1 truncate font-bold text-ink" />
                <IconActions items={itemsFor(rule, index)} />
              </div>
              <ObjectStateFields state={rule} world={world} onChange={(patch) => update(rule.id, patch)} />
              <Segmented value={rule.collision ?? baseCollision} options={COLLISION_CHOICES} onChange={(collision) => update(rule.id, { collision })} />
            </div>
          </div>
        ))
      )}
      <div className="flex gap-1.5">
        <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={add} title="New state, checked first">
          Add state
        </Button>
      </div>
    </div>
  )
}
