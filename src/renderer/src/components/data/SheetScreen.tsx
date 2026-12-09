import { Plus, UserRound } from 'lucide-react'
import { showName } from '@shared/ids'
import { KindShell, askText } from '../ui'
import { engine } from '../../lib/ipc'
import { errorText } from '../../lib/format'
import { toast } from '../../store/toasts'
import type { DataSelection } from '../../store/data'
import type { KindScreenProps } from '../../registries/kinds'
import { AssetMedia } from '../pictures/AssetMedia'
import { CharacterStudioView } from './sheet/CharacterStudioView'
import { useSheets } from './sheet/useSheets'
import { KindSelectionBar, entryMenuAt, multiEntryMenuAt } from '../../views/data/entryMenu'

export function askNewSheet(select: (s: DataSelection | null) => void): void {
  askText('New character', 'Name', '', async (title) => {
    try {
      const sheet = await engine('sheets.save', { id: null, title, fields: [], values: {} })
      select({ kind: 'sheet', id: sheet.id })
    } catch (err) {
      toast.error('Could not make the sheet', errorText(err))
    }
  })
}

function SheetList({ select }: { select: KindScreenProps['select'] }) {
  const sheets = useSheets() ?? []
  return (
    <KindShell
      id="sheets"
      pickable
      layouts={['cards', 'tiles', 'deck', 'list']}
      items={sheets.map((s) => ({
        key: s.id,
        title: showName(s.title),
        subtitle: s.dnd ? [s.dnd.race, s.dnd.cls ? `${s.dnd.cls} ${s.dnd.level}` : `level ${s.dnd.level}`].filter(Boolean).join(' ') : s.fields.filter((f) => s.values[f]?.trim()).join(', ') || 'empty',
        icon: <UserRound className="h-4 w-4" />,
        thumb: s.image ? <AssetMedia id={s.image} className="h-full w-full object-cover" /> : undefined,
        updatedAt: s.updatedAt
      }))}
      selectionBar={(picked, { selectAll, clear }) => (
        <KindSelectionBar kind="sheet" picked={picked} total={sheets.length} onSelectAll={selectAll} onClear={clear} />
      )}
      onOpen={(item) => select({ kind: 'sheet', id: item.key })}
      onMenu={(e, item, picked) =>
        picked.length > 1 ? multiEntryMenuAt(e, 'sheet', picked) : entryMenuAt(e, 'sheet', item.key, item.title)
      }
      adds={[{ label: 'New character', icon: <Plus />, onClick: () => askNewSheet(select) }]}
      empty="No characters yet."
    />
  )
}

export function SheetScreen({ id, select }: KindScreenProps) {
  if (id) return <CharacterStudioView sheetId={id} onPickSheet={(next) => select(next ? { kind: 'sheet', id: next } : null)} />
  return <SheetList select={select} />
}
