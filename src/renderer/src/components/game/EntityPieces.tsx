import { useState } from 'react'
import { Maximize2 } from 'lucide-react'
import { ENTITY_HOST, type ComponentDef } from '@shared/game/core'
import { Button, Modal } from '../ui'
import { Pieces } from './parts/Pieces'
import '../worlds/placeScenePartUi'

export function EntityPieces({
  value,
  onChange,
  title = 'Pieces',
  studioButton = true
}: {
  value: ComponentDef[]
  onChange: (next: ComponentDef[]) => void
  title?: string
  studioButton?: boolean
}) {
  const [studioOpen, setStudioOpen] = useState(false)

  return (
    <div className="flex flex-col gap-2">
      {studioButton && (
        <div className="flex items-center justify-between gap-2">
          <span className="font-label text-[10px] font-bold caps-10 text-dim">
            {value.length} {value.length === 1 ? 'piece' : 'pieces'}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setStudioOpen(true)}
            title="Open Pieces in a wide studio modal"
          >
            <Maximize2 className="h-3 w-3" />
            Pieces Studio
          </Button>
        </div>
      )}
      <Pieces host={ENTITY_HOST} value={value} onChange={onChange} />
      {studioOpen && (
        <Modal
          open
          wide
          title={`${title} — Pieces Studio`}
          onClose={() => setStudioOpen(false)}
          bodyClassName="flex min-h-0 flex-1 flex-col overflow-y-auto p-4"
        >
          <Pieces host={ENTITY_HOST} value={value} onChange={onChange} />
        </Modal>
      )}
    </div>
  )
}
