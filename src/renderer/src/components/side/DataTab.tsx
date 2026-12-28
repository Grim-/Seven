import { useSide } from '../../store/panel'
import { DataBrowser } from '../../views/DataView'
import { LockedState, useLocked } from '../vault/Vault'

/** The Data browser in the side panel. */
export function DataTab() {
  const locked = useLocked()
  const selected = useSide((s) => s.files)
  const select = useSide((s) => s.setFiles)
  if (locked) return <div className="p-2.5"><LockedState what="Data" /></div>
  return <DataBrowser mode="panel" selected={selected} select={select} />
}
