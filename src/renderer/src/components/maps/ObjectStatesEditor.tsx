import type { MouseEvent } from 'react'
import { ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { CollisionTypeId, ObjectStateMatch, ObjectStateRule } from '@shared/maps'
import { cn } from '../../lib/cn'
import { failed } from '../../lib/notify'
import { Button, IconActions, InlineEdit, ScrubNumber, Segmented, openMenu, type MenuItem } from '../ui'
import { FlagSelect } from '../game/FlagSelect'
import { MapPicture } from '../pictures/MapPicture'
import { pickMapPicture } from './addImageLayer'
import { CollisionTypeSelect } from '../game/CollisionTypeSelect'

const MATCHES: { value: ObjectStateMatch; label: string; hint: string }[] = [
  { value: 'is_set', label: 'Set', hint: 'When the flag is set' },
  { value: 'is_not_set', label: 'Not set', hint: 'When the flag is not set' },
  { value: 'equals', label: 'Equals', hint: 'When the flag has this value' }
]

/** Reorders states and renumbers their priority so the top one wins. */
export const reordered = (states: ObjectStateRule[]): ObjectStateRule[] => states.map((s, i) => ({ ...s, priority: (states.length - i) * 10 }))

export function newObjectState(states: readonly ObjectStateRule[], collision: CollisionTypeId): ObjectStateRule {
  return { id: crypto.randomUUID(), name: `State ${states.length + 1}`, priority: (states.length + 1) * 10, flag: '', match: 'is_set', collision }
}

/** One state's condition, visibility and fade: its flag, how the flag must match, whether it hides the object, and its opacity. */
export function ObjectStateFields({ state, world = '', onChange }: { state: ObjectStateRule; world?: string; onChange: (patch: Partial<ObjectStateRule>) => void }) {
  const hidden = state.visible === false
  return (
    <div className="flex flex-col gap-1.5 font-ui text-[11px]">
      <FlagSelect world={world} value={state.flag} onChange={(flag) => onChange({ flag: flag ?? '' })} placeholder="Triggering flag…" />
      <div className="flex flex-wrap items-center gap-1">
        <Segmented value={state.match ?? 'is_set'} options={MATCHES} onChange={(match) => onChange({ match })} />
        {state.match === 'equals' && (
          <InlineEdit
            value={String(state.value ?? '')}
            placeholder="value"
            onSave={(value) => onChange({ value })}
            className="h-7 min-w-16 border border-line/50 tone-well-70 px-1.5 font-data"
          />
        )}
        <div className="min-w-[6.5rem] flex-1">
          <ScrubNumber
            label="Alpha"
            value={Math.round((state.opacity ?? 1) * 100)}
            min={0}
            max={100}
            step={5}
            defaultValue={100}
            unit="%"
            onChange={(pct) => onChange({ opacity: Math.max(0, Math.min(1, pct / 100)) })}
          />
        </div>
        <button
          type="button"
          onClick={() => onChange({ visible: hidden ? undefined : false })}
          title={hidden ? 'Object is hidden while this state matches (click to show)' : 'Object is visible while this state matches (click to hide)'}
          className={cn(
            'flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center border transition-colors',
            hidden ? 'border-warn/60 bg-warn/15 text-warn' : 'border-line/50 tone-well-70 text-dim hover:border-line hover:text-ink'
          )}
        >
          {hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  )
}

/**
 * The states of an object: each one, when its flag matches, swaps the picture, collision, visibility or opacity.
 * The top state that matches wins.
 */
export function ObjectStatesEditor({
  states,
  baseCollision,
  world = '',
  activeStateId,
  onSelectState,
  onChange
}: {
  states: readonly ObjectStateRule[]
  baseCollision: CollisionTypeId
  world?: string
  /** Optional stage-preview selection (highlights the previewed state and offers a Base toggle). */
  activeStateId?: string | null
  onSelectState?: (id: string | null) => void
  onChange: (states: ObjectStateRule[]) => void
}) {
  const update = (id: string, patch: Partial<ObjectStateRule>) => onChange(states.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  const move = (index: number, by: number) => {
    const next = [...states]
    const [rule] = next.splice(index, 1)
    next.splice(index + by, 0, rule)
    onChange(reordered(next))
  }
  const add = () => {
    const made = newObjectState(states, baseCollision)
    onChange(reordered([made, ...states]))
    onSelectState?.(made.id)
  }
  const pickPicture = (id: string) =>
    void pickMapPicture('the picture for this state')
      .then((picked) => picked && update(id, { image: picked.ref }))
      .catch(failed('Could not pick state picture'))

  const itemsFor = (rule: ObjectStateRule, index: number): MenuItem[] => [
    ...(onSelectState
      ? [
          {
            label: activeStateId === rule.id ? 'Preview base look' : 'Preview on stage',
            icon: <Eye className="h-3.5 w-3.5" />,
            onSelect: () => onSelectState(activeStateId === rule.id ? null : rule.id)
          }
        ]
      : []),
    {
      label: 'Use base picture',
      icon: <RotateCcw className="h-3.5 w-3.5" />,
      disabled: !rule.image,
      onSelect: () => update(rule.id, { image: undefined })
    },
    { label: 'Checked earlier', icon: <ArrowUp className="h-3.5 w-3.5" />, disabled: index === 0, onSelect: () => move(index, -1) },
    { label: 'Checked later', icon: <ArrowDown className="h-3.5 w-3.5" />, disabled: index === states.length - 1, onSelect: () => move(index, 1) },
    {
      label: 'Delete state',
      icon: <Trash2 className="h-3.5 w-3.5" />,
      danger: true,
      onSelect: () => {
        if (activeStateId === rule.id) onSelectState?.(null)
        onChange(states.filter((s) => s.id !== rule.id))
      }
    }
  ]
  const menu = (e: MouseEvent, rule: ObjectStateRule, index: number) => openMenu(e, rule.name || 'State', itemsFor(rule, index))

  return (
    <div className="flex flex-col gap-1.5 font-ui text-[11px]">
      <div className="flex items-center justify-between gap-1.5">
        {onSelectState ? (
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => onSelectState(null)}
              className={cn(
                'h-6 cursor-pointer border px-2 font-label text-[10px] font-bold caps-8 transition-colors',
                !activeStateId ? 'border-accent bg-accent/15 text-accent' : 'border-line/50 tone-well-60 text-dim hover:text-ink'
              )}
            >
              Base
            </button>
            {states.map((rule, idx) => (
              <button
                key={rule.id}
                type="button"
                onClick={() => onSelectState(rule.id)}
                onContextMenu={(e) => menu(e, rule, idx)}
                className={cn(
                  'h-6 max-w-28 cursor-pointer truncate border px-2 font-label text-[10px] font-bold caps-8 transition-colors',
                  activeStateId === rule.id ? 'border-accent bg-accent/15 text-accent' : 'border-line/50 tone-well-60 text-dim hover:text-ink'
                )}
              >
                {rule.name || `State ${idx + 1}`}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-[10.5px] text-faint">Top matching flag wins.</span>
        )}
        <Button size="sm" variant="secondary" icon={<Plus className="h-3 w-3" />} onClick={add} title="Add a flag-driven visual/collision state">
          State
        </Button>
      </div>

      {states.map((rule, index) => {
        const active = activeStateId === rule.id
        return (
          <div
            key={rule.id}
            onClick={() => onSelectState?.(rule.id)}
            onContextMenu={(e) => menu(e, rule, index)}
            className={cn(
              'flex flex-col gap-1.5 border p-2 transition-colors',
              active ? 'border-accent/70 bg-accent/8' : 'border-line/55 tone-well-50'
            )}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                title={rule.image ? 'Swap state picture (right-click to revert to base picture)' : 'Pick state picture (defaults to base picture)'}
                onClick={(e) => {
                  e.stopPropagation()
                  pickPicture(rule.id)
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  if (rule.image) update(rule.id, { image: undefined })
                }}
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border border-line/70 tone-panel-80 p-0.5 transition-colors hover:border-accent"
              >
                {rule.image ? <MapPicture image={rule.image} className="h-full w-full" /> : <ImagePlus className="h-3.5 w-3.5 text-faint" />}
              </button>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-center gap-1">
                  <span className="font-data text-[10px] text-secondary-ink">#{index + 1}</span>
                  <InlineEdit
                    value={rule.name ?? ''}
                    placeholder={`State ${index + 1}`}
                    onSave={(name) => update(rule.id, { name })}
                    className="min-w-0 flex-1 truncate font-bold text-ink"
                  />
                  <IconActions items={itemsFor(rule, index)} />
                </div>
                <CollisionTypeSelect
                  value={rule.collision ?? baseCollision}
                  onChange={(collision) => update(rule.id, { collision: collision ?? '' })}
                />
              </div>
            </div>
            <ObjectStateFields state={rule} world={world} onChange={(patch) => update(rule.id, patch)} />
          </div>
        )
      })}
    </div>
  )
}
