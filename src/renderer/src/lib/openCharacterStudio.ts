import { create } from 'zustand'
import { showInData } from './library'
import { useDataStudio } from './openDataStudio'

export const useCharacterStudioTarget = create<{ id: string | null }>(() => ({ id: null }))

/**
 * Character Studio is the character kind's own view in Data: opening a character there shows it in the
 * studio, beside the list of kinds. With no id it opens the list of characters.
 */
export function openCharacterStudio(sheetId?: string): void {
  useDataStudio.setState({ studio: null })
  showInData({ kind: 'sheet', id: sheetId ?? 'all' })
}
