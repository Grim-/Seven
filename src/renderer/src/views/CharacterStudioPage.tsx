import { useEffect, useMemo, useState } from 'react'
import { showName } from '@shared/ids'
import type { CharacterSheet } from '@shared/types'
import { CharacterAvatar } from '../components/chat/CharacterAvatar'
import { CharacterStudioView } from '../components/data/sheet/CharacterStudioView'
import { ListPane, ListRow, ListToggle, MainPane, SearchBox, Split } from '../components/ui'
import { LockedState, useLocked } from '../components/vault/Vault'
import { useCompactLayout } from '../lib/form'
import { useListPrefs } from '../lib/listPrefs'
import { useCharacterStudioTarget } from '../lib/openCharacterStudio'
import { entryMenuAt } from './data/entryMenu'

export function CharacterStudioPage() {
  const locked = useLocked()
  const [sheets, setSheets] = useState<CharacterSheet[]>([])
  const target = useCharacterStudioTarget((s) => s.id)
  const [sheetId, setSheetId] = useState<string | null>(target)
  useEffect(() => {
    if (!target) return
    setSheetId(target)
    useCharacterStudioTarget.setState({ id: null })
  }, [target])
  const [query, setQuery] = useState('')
  const [prefs, save] = useListPrefs('dataList', { open: true, width: 248 })
  const compact = useCompactLayout()

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? sheets.filter((s) => showName(s.title).toLowerCase().includes(q)) : sheets
  }, [sheets, query])

  if (locked) {
    return (
      <div className="h-full p-3">
        <LockedState what="Character Studio" />
      </div>
    )
  }

  return (
    <div className="h-full min-h-0 p-3 tablet:p-0">
      <Split>
        <ListPane
          id="character-studio"
          open={prefs.open}
          width={prefs.width}
          min={200}
          max={420}
          reset={248}
          onWidth={(width) => save({ width })}
          onClose={() => save({ open: false })}
        >
          <aside className="panel-box flex h-full w-full flex-col">
            <div className="border-b border-line/40 p-2">
              <SearchBox value={query} onChange={setQuery} placeholder="Search characters" />
            </div>
            <nav className="flex min-h-0 flex-1 flex-col overflow-y-auto py-1.5">
              {shown.map((s) => (
                <ListRow
                  key={s.id}
                  active={s.id === sheetId}
                  onClick={() => {
                    setSheetId(s.id)
                    if (compact) save({ open: false })
                  }}
                  onMenu={(e) => entryMenuAt(e, 'sheet', s.id, s.title)}
                  icon={<CharacterAvatar sheetId={s.id} size={20} />}
                  title={showName(s.title)}
                />
              ))}
              {shown.length === 0 && (
                <span className="px-2.5 py-2 font-ui text-[11px] text-dim">
                  {sheets.length ? 'No character by that name.' : 'No characters yet.'}
                </span>
              )}
            </nav>
          </aside>
        </ListPane>
        <MainPane id="character-studio-main">
          <CharacterStudioView
            sheetId={sheetId}
            onPickSheet={setSheetId}
            onSheets={setSheets}
            lead={
              <ListToggle open={prefs.open} onToggle={() => save({ open: !prefs.open })} what="the list of characters" />
            }
          />
        </MainPane>
      </Split>
    </div>
  )
}
