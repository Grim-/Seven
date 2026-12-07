import { LockedState, useLocked } from '../components/vault/Vault'
import { VfxStudioView } from '../components/vfx/VfxStudioView'

export function VfxView() {
  const locked = useLocked()
  if (locked) {
    return (
      <div className="h-full p-3">
        <LockedState what="VFX Studio" />
      </div>
    )
  }
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <VfxStudioView />
    </div>
  )
}
