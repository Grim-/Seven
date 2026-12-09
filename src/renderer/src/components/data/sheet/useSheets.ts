import { useEffect, useState } from 'react'
import type { CharacterSheet } from '@shared/types'
import { engine, on } from '../../../lib/ipc'
import { onLibraryChange } from '../../../lib/library'
import { noteFailure } from '../../../store/problems'

export function useSheets(): CharacterSheet[] | null {
  const [list, setList] = useState<CharacterSheet[] | null>(null)
  useEffect(() => {
    const load = () =>
      void engine('sheets.list')
        .then(setList)
        .catch(noteFailure('sheets', 'Could not list the sheets', () => setList([])))
    load()
    const off = onLibraryChange(load)
    const offPage = on('page.changed', load)
    return () => {
      off()
      offPage()
    }
  }, [])
  return list
}
