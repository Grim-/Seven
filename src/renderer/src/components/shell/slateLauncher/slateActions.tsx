import { ChevronsUpDown, Eye, EyeOff, X } from 'lucide-react'
import { useScreenSlates, type ScreenSlate } from '../../../store/screenSlates'
import type { MenuItem } from '../../ui'

/** What can be done to a slate from the launcher: the same list for its buttons and its right-click menu. */
export function slateActions(slate: ScreenSlate): MenuItem[] {
  const { toggle, activate, place, close } = useScreenSlates.getState()
  return [
    slate.open
      ? { label: 'Put away', icon: <EyeOff />, onSelect: () => toggle(slate.id) }
      : { label: 'Bring back', icon: <Eye />, onSelect: () => activate(slate.id) },
    {
      label: slate.expanded ? 'Fold to its bar' : 'Open it out',
      icon: <ChevronsUpDown />,
      disabled: !slate.open,
      onSelect: () => place(slate.id, { expanded: !slate.expanded })
    },
    { label: 'Close this slate', icon: <X />, danger: true, onSelect: () => close(slate.id) }
  ]
}
