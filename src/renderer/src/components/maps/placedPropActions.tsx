import { ArrowDownToLine, ArrowUpToLine, Copy, FlipHorizontal2, RotateCw, Shield, Trash2 } from 'lucide-react'
import type { ObjectLayerData } from '@shared/maps'
import type { BrowseOption, MenuItem } from '../ui'

/** What a studio does to a placed prop: the same handlers serve its panel and its right-click menu. */
export interface PlacedPropOps {
  onChange(next: ObjectLayerData): void
  onDuplicate?(): void
  onBringToFront?(): void
  onSendToBack?(): void
  onDelete(): void
  /** Its collision is set somewhere else (a place's entrance), so it isn't offered here. */
  collisionElsewhere?: boolean
}

/** A placed prop's actions, one list for its panel's buttons and its right-click menu, in both studios. */
export function placedPropActions(object: ObjectLayerData, ops: PlacedPropOps, collisionTypes: readonly BrowseOption[]): MenuItem[] {
  const items: (MenuItem | null)[] = [
    { label: 'Rotate 90°', icon: <RotateCw />, onSelect: () => ops.onChange({ ...object, rotation: (object.rotation + 90) % 360 }) },
    { label: 'Flip', icon: <FlipHorizontal2 />, onSelect: () => ops.onChange({ ...object, flip: !object.flip }) },
    ops.onBringToFront ? { label: 'To front', icon: <ArrowUpToLine />, onSelect: ops.onBringToFront } : null,
    ops.onSendToBack ? { label: 'To back', icon: <ArrowDownToLine />, onSelect: ops.onSendToBack } : null,
    ops.collisionElsewhere
      ? null
      : {
          label: 'Collision',
          icon: <Shield />,
          children: collisionTypes.map((c) => ({ label: c.label, hint: c.value === (object.collision ?? '') ? 'On' : undefined, onSelect: () => ops.onChange({ ...object, collision: c.value }) }))
        },
    ops.onDuplicate ? { label: 'Duplicate', icon: <Copy />, onSelect: ops.onDuplicate } : null,
    { label: 'Delete', icon: <Trash2 />, hint: 'Del', danger: true, onSelect: ops.onDelete }
  ]
  return items.filter((i): i is MenuItem => i !== null)
}
