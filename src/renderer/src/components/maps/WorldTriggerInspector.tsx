import { Trash2, Zap } from 'lucide-react'
import { triggerBadgeLabel, type TriggerDef } from '@shared/game/triggers'
import type { ObjectLayerData } from '@shared/maps'
import { confirmDelete, type MenuItem } from '../ui'
import { InspectorShell, type InspectorTab } from './InspectorShell'
import { triggerTabs } from './triggerTabs'

interface Props {
  trigger: TriggerDef
  world?: string
  mapObjects?: ObjectLayerData[]
  isExpanded?: boolean
  onToggleExpand?: () => void
  onChange: (next: TriggerDef) => void
  onFlush?: () => void
  onDelete: () => void
  onClose: () => void
  extraTabs?: InspectorTab[]
}

export function WorldTriggerInspector({
  trigger,
  world = '',
  mapObjects = [],
  isExpanded,
  onToggleExpand,
  onChange,
  onFlush,
  onDelete,
  onClose,
  extraTabs = []
}: Props) {
  const actions: MenuItem[] = [
    {
      label: 'Delete',
      icon: <Trash2 />,
      danger: true,
      onSelect: () =>
        confirmDelete(`Delete ${trigger.name}?`, 'This removes it from this map.', async () => onDelete())
    }
  ]

  return (
    <InspectorShell
      icon={<Zap className="text-accent" />}
      title={trigger.name}
      onRename={(name) => onChange({ ...trigger, name })}
      badge={
        <span className="shrink-0 border border-accent/40 px-1 text-[9px] font-bold caps text-accent">
          {triggerBadgeLabel(trigger)}
        </span>
      }
      place="worldTrigger"
      tabs={[...triggerTabs(trigger, world, onChange, onFlush, mapObjects), ...extraTabs]}
      actions={actions}
      isExpanded={isExpanded}
      onToggleExpand={onToggleExpand}
      onClose={onClose}
    />
  )
}
