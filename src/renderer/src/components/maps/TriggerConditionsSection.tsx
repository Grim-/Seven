import { useState } from 'react'
import { Maximize2 } from 'lucide-react'
import type { ConditionDef } from '@shared/game/core'
import { ConditionsListEditor } from '../game/params/ConditionsParam'
import { Button, Modal } from '../ui'

interface Props {
  title?: string
  value: ConditionDef[]
  onChange: (next: ConditionDef[]) => void
  studioButton?: boolean
}

/**
 * Pieces-style condition builder for TriggerZones.
 * Renders compact readable condition sentences inline and expands into a wide
 * Pieces Studio modal on click so complex All / Any / Not trees never cramp narrow inspectors.
 */
export function TriggerConditionsSection({
  title = 'Trigger Zone',
  value,
  onChange,
  studioButton = true
}: Props) {
  const [studioOpen, setStudioOpen] = useState(false)

  return (
    <div className="flex flex-col gap-2 font-ui">
      {studioButton && (
        <div className="flex items-center justify-between gap-2">
          <span className="font-label text-[10px] font-bold caps-10 text-dim">
            {value.length === 0
              ? 'Always fires (no conditions)'
              : `${value.length} condition${value.length === 1 ? '' : 's'} (all must pass)`}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setStudioOpen(true)}
            title="Open Trigger Conditions in a wide Pieces Studio modal"
          >
            <Maximize2 className="h-3 w-3" />
            Pieces Studio
          </Button>
        </div>
      )}

      <ConditionsListEditor value={value} onChange={onChange} />

      {studioOpen && (
        <Modal
          open
          wide
          title={`${title} — Conditions Pieces Studio`}
          onClose={() => setStudioOpen(false)}
          bodyClassName="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4"
        >
          <p className="text-[12px] text-dim">
            Every top-level piece must pass for this Trigger Zone to fire. Add <strong className="text-ink">Any of</strong>,{' '}
            <strong className="text-ink">All of</strong>, or <strong className="text-ink">Not</strong> blocks to compose rich rules.
          </p>
          <ConditionsListEditor value={value} onChange={onChange} />
        </Modal>
      )}
    </div>
  )
}
