import { ExternalLink, AlertTriangle, X } from 'lucide-react'
import type { WorkItem } from '@shared/work'
import { failed } from '../../lib/notify'
import { openEntry } from '../../lib/library'
import { showSheet } from '../../lib/sheet'
import { NOTIFICATIONS_SHEET } from '../../store/problems'
import { cancelWork, dismissWork } from '../../store/work'
import type { MenuItem } from '../ui'

/**
 * What can be done with a piece of work, its buttons and its right-click menu alike: Stop while it runs and can stop,
 * Open on what it made once it ends, Show in Problems once it fails, Dismiss once it is over either way.
 */
export function workActions(item: WorkItem): MenuItem[] {
  const actions: MenuItem[] = []
  if (item.state === 'running' && item.cancellable)
    actions.push({ label: 'Stop', icon: <X />, onSelect: () => void cancelWork(item).catch(failed(`Could not stop ${item.label}`)) })
  const made = item.state === 'failed' ? null : item.made
  if (item.state !== 'running' && made) actions.push({ label: 'Open', icon: <ExternalLink />, onSelect: () => openEntry(made.kind, made.id) })
  if (item.state === 'failed') actions.push({ label: 'Show in Problems', icon: <AlertTriangle />, onSelect: () => showSheet(NOTIFICATIONS_SHEET) })
  if (item.state !== 'running') actions.push({ label: 'Dismiss', icon: <X />, onSelect: () => void dismissWork(item).catch(failed(`Could not dismiss ${item.label}`)) })
  return actions
}
