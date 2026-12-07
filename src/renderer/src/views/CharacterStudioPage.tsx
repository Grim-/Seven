import { CharacterStudioView } from '../components/data/sheet/CharacterStudioView'
import { SheetEditor } from '../components/data/sheet/SheetEditor'
import { LockedState, useLocked } from '../components/vault/Vault'

export function CharacterStudioPage() {
  const locked = useLocked()
  if (locked) {
    return (
      <div className="h-full p-3">
        <LockedState what="Character Studio" />
      </div>
    )
  }
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <CharacterStudioView
        renderSheetPanel={(sheet) => <SheetEditor key={sheet.id} start={sheet} compact />}
      />
    </div>
  )
}
