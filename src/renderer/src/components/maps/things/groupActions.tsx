import { Trash2, X } from 'lucide-react'
import type { MenuItem } from '../../ui'
import { removableThings } from './registry'

/** The actions for a group of picked things, the same in the right-click menu and anywhere else the group is offered. */
export function groupActions(keys: readonly string[], ops: { onDelete: (keys: string[]) => void; onClear: () => void }): MenuItem[] {
  const removable = removableThings(keys)
  return [
    ...(removable.length ? [{ label: `Delete ${removable.length}`, icon: <Trash2 className="text-alert" />, hint: 'Del', danger: true, onSelect: () => ops.onDelete(removable) }] : []),
    { label: 'Clear selection', icon: <X />, hint: 'Esc', onSelect: ops.onClear }
  ]
}
