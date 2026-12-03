import { useEffect, useMemo, useState } from 'react'
import { showName } from '@shared/ids'
import { BrowsePick, type BrowseOption } from '../../ui'
import { CharacterAvatar } from '../../chat/CharacterAvatar'
import { engine } from '../../../lib/ipc'
import { noteFailure } from '../../../store/problems'

export function SheetSelect({
  value,
  onChange,
  className,
  noneLabel = 'None'
}: {
  value: string | null
  onChange: (id: string | null, title: string | null) => void
  className?: string
  noneLabel?: string
}) {
  const [list, setList] = useState<{ id: string; title: string; summary?: string }[]>([])
  useEffect(() => {
    void engine('library.find', { query: '', kind: 'sheet' })
      .then((hits) => setList(hits.map((h) => ({ id: h.id, title: h.title, summary: h.summary }))))
      .catch(noteFailure('sheets', 'Could not list the sheets', () => setList([])))
  }, [])

  const options = useMemo<BrowseOption[]>(
    () =>
      list.map((s) => ({
        value: s.id,
        label: showName(s.title),
        group: 'Characters',
        note: s.summary?.trim() || undefined,
        leading: <CharacterAvatar sheetId={s.id} size={20} />
      })),
    [list]
  )

  return (
    <BrowsePick
      value={value || null}
      options={options}
      placeholder={noneLabel}
      clearable={Boolean(value)}
      onChange={(v) => onChange(v || null, list.find((s) => s.id === v)?.title ?? null)}
      className={className}
      popoverClassName="w-[min(26rem,92vw)] p-2.5"
    />
  )
}
