import { useState } from 'react'
import { Plus } from 'lucide-react'
import { newTrigger, type TriggerDef, type TriggerFires } from '@shared/game/triggers'
import type { Point, ShapeForm } from '@shared/shapes'
import { Button, Field, Input, Modal, OptionTile, Segmented } from '../ui'
import { Zap } from 'lucide-react'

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

const FIRES: { value: TriggerFires; label: string }[] = [
  { value: 'enter', label: 'Step in' },
  { value: 'exit', label: 'Step out' },
  { value: 'interact', label: 'Interact' }
]

export function AddTriggerModal({ at, onClose, onPlaced }: Props) {
  const [name, setName] = useState('Trigger Zone')
  const [fires, setFires] = useState<TriggerFires>('enter')
  const [once, setOnce] = useState(false)

  const place = () => {
    onPlaced(newTrigger(boxAt(at), { name: name.trim() || 'Trigger Zone', fires, once }))
    onClose()
  }

  return (
    <Modal
      open={true}
      title={`Place Trigger Zone at ${Math.round(at.x)}, ${Math.round(at.y)}`}
      onClose={onClose}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={place}>
            Place trigger zone
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 font-ui">
        <Field label="Name">
          <Input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') place()
            }}
            placeholder="Trigger Zone"
          />
        </Field>
        <Field label="Fires on">
          <Segmented value={fires} options={FIRES} onChange={setFires} />
        </Field>
        <OptionTile
          icon={<Zap />}
          title="Once per save"
          hint="Deactivates automatically after firing once in a playthrough."
          checked={once}
          onChange={setOnce}
        />
      </div>
    </Modal>
  )
}
