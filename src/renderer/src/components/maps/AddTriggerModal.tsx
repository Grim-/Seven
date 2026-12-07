import { useState } from 'react'
import { Link2, Plus, Zap } from 'lucide-react'
import {
  newTrigger,
  TRIGGER_STARTERS,
  type TriggerDef,
  type TriggerStarter,
  type TriggerStarterId
} from '@shared/game/triggers'
import type { Point, ShapeForm } from '@shared/shapes'
import { Button, Input, ListRow, Modal } from '../ui'
import { TabbedBody } from './TabbedBody'
import { triggerTabs } from './triggerTabs'

interface Props {
  world?: string
  at: Point
  onClose: () => void
  onPlaced: (trigger: TriggerDef) => void
}

const SIZE = 64

const boxAt = (at: Point): ShapeForm => ({
  kind: 'box',
  x: Math.round(at.x - SIZE / 2),
  y: Math.round(at.y - SIZE / 2),
  w: SIZE,
  h: SIZE
})

type PickerChoice = 'link' | TriggerStarterId

export function AddTriggerModal({ world = '', at, onClose, onPlaced }: Props) {
  const [choice, setChoice] = useState<PickerChoice>('link')
  const [draft, setDraft] = useState<TriggerDef>(() =>
    newTrigger(boxAt(at), { name: 'Trigger', fires: 'interact' })
  )

  const pickLink = () => {
    setChoice('link')
    setDraft(newTrigger(boxAt(at), { name: 'Trigger', fires: 'interact' }))
  }

  const pickStarter = (starter: TriggerStarter) => {
    setChoice(starter.id)
    setDraft(
      newTrigger(boxAt(at), {
        name: starter.label,
        fires: starter.fires,
        graph: starter.build(world, starter.label)
      })
    )
  }

  const place = () => {
    onPlaced({ ...draft, name: draft.name.trim() || 'Trigger' })
    onClose()
  }

  return (
    <Modal open={true} title={`Place a trigger at ${Math.round(at.x)}, ${Math.round(at.y)}`} onClose={onClose} wide>
      <div className="grid h-[min(70vh,560px)] grid-cols-1 gap-3 font-ui lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex min-h-0 flex-col overflow-y-auto border border-line tone-panel-40">
          <ListRow
            active={choice === 'link'}
            onClick={pickLink}
            icon={<Link2 className="h-3.5 w-3.5 text-secondary-ink" />}
            title="Link Existing Storyboard"
            subtitle="Reuse a World or Global Storyboard (with optional per-instance inputs)."
            meta="shared"
          />
          {TRIGGER_STARTERS.map((s) => (
            <ListRow
              key={s.id}
              active={choice === s.id}
              onClick={() => pickStarter(s)}
              icon={<Zap className="h-3.5 w-3.5 text-accent" />}
              title={s.label}
              subtitle={s.description}
              meta={s.fires === 'enter' ? 'step in' : 'click'}
            />
          ))}
        </div>

        <div className="flex min-h-0 flex-col border border-line tone-panel-60">
          <div className="border-b border-line/60 p-2">
            <Input
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="Trigger name"
            />
          </div>
          <TabbedBody place="addTrigger" tabs={triggerTabs(draft, world, setDraft)} />
          <div className="flex items-center justify-end gap-2 border-t border-line/60 p-2">
            <Button size="sm" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={place}>
              Place trigger
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
