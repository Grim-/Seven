import type { InstallHelperState, InstallProgress } from '@shared/types'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'

/** A helper's install state, and its install's stage and what it came to (`job`); how far along it is, is its work (`INSTALL_WORK_AREA`). */
export function useInstallHelper(id: string): { state: InstallHelperState | null; progress: InstallProgress | null } {
  const state = useLive(() => engine('install.state', { helper: id }), 'install.changed', [id])
  return { state, progress: state?.job ?? null }
}
