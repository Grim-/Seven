import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { UserPlus } from 'lucide-react'
import type { CharacterSheet } from '@shared/types'
import { showName } from '@shared/ids'
import { SHEET_DEFAULT_FIELDS } from '@shared/worldNpcs'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { useReportActiveEntry } from '../../../store/activeKindEntry'
import { Button } from '../../ui'
import { SheetSelect } from './SheetSelect'
import { CharacterStudioEditor } from './studio/CharacterStudioEditor'
import { StudioBar } from './studio/StudioBar'
import { useSheets } from './useSheets'

export function CharacterStudioView({
  sheetId,
  onPickSheet,
  onSheets,
  lead
}: {
  sheetId?: string | null
  onPickSheet?: (id: string | null) => void
  onSheets?: (list: CharacterSheet[]) => void
  lead?: ReactNode
}) {
  const sheets = useSheets()
  const [innerId, setInnerId] = useState<string | null>(null)
  const activeId = sheetId === undefined ? innerId : sheetId
  const pick = useCallback(
    (id: string | null) => {
      setInnerId(id)
      onPickSheet?.(id)
    },
    [onPickSheet]
  )
  const [start, setStart] = useState<CharacterSheet | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    onSheets?.(sheets ?? [])
  }, [sheets, onSheets])

  useEffect(() => {
    if (!activeId && sheets?.length) pick(sheets[0].id)
  }, [activeId, sheets, pick])

  useEffect(() => {
    if (!activeId) {
      setStart(null)
      setLoading(sheets === null)
      return
    }
    let live = true
    setLoading(true)
    void engine('sheets.get', { id: activeId })
      .then((s) => live && setStart(s))
      .catch(failed('Could not open character'))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [activeId, sheets === null])

  const createNew = async () => {
    try {
      const created = await engine('sheets.save', { id: null, title: `New Character ${(sheets?.length ?? 0) + 1}`, fields: [...SHEET_DEFAULT_FIELDS], values: {} })
      setStart(created)
      pick(created.id)
      toast.success('Character created', `Opened "${showName(created.title)}" in Character Studio.`)
    } catch (err) {
      failed('Could not create character')(err)
    }
  }

  useReportActiveEntry('sheet', start?.id ?? activeId, start?.title ?? sheets?.find((s) => s.id === activeId)?.title)

  const picker =
    !onPickSheet && sheets?.length ? (
      <div className="w-52">
        <SheetSelect value={activeId} noneLabel="Select character…" onChange={(id) => id && pick(id)} />
      </div>
    ) : undefined

  if (start && start.id === activeId) {
    return <CharacterStudioEditor key={start.id} start={start} lead={lead} picker={picker} onNew={() => void createNew()} />
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-bg">
      <StudioBar lead={lead} picker={picker} onNew={() => void createNew()} />
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="font-display text-[15px] font-bold text-ink">{loading || activeId ? 'Loading character…' : 'No characters yet'}</span>
        {!loading && !activeId && (
          <Button variant="primary" icon={<UserPlus />} onClick={() => void createNew()}>
            Create first character
          </Button>
        )}
      </div>
    </div>
  )
}
