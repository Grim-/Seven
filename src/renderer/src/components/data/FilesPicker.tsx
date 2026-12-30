import { FOLDER_TYPE } from '@shared/ids'
import { pageKindOf } from '@shared/types'
import { useData } from '../../store/data'
import { useViewPlace } from '../../lib/viewPlace'
import type { KindPickerProps } from '../../registries/kinds'
import { PageExplorer } from './PageExplorer'

export function FilesPicker({ onPick }: KindPickerProps) {
  const byId = useData((s) => s.pageById)
  const [saved, setFolder] = useViewPlace<string | null>('pick.folder', null)

  return (
    <PageExplorer
      folder={saved && byId.has(saved) ? saved : null}
      onOpen={(id) => {
        const p = id ? byId.get(id) : undefined
        if (!p || p.type === FOLDER_TYPE) return setFolder(id)
        onPick(pageKindOf(p.type), p.id)
      }}
      onOpenFile={(id) => onPick('file', id)}
    />
  )
}
