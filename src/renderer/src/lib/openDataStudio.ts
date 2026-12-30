import { useEffect, type ComponentType } from 'react'
import { create } from 'zustand'
import { useApp } from '../store/app'
import { leaveWindow } from '../store/unsaved'

/** The studios the Data view hosts beside its list of kinds. (Character Studio is the character kind's own view.) */
export type DataStudioId = 'vfx' | 'sprites'

/** Which studio the Data view is showing, or null when it shows the kinds. */
export const useDataStudio = create<{ studio: DataStudioId | null; spriteAssetId: string | null }>(() => ({
  studio: null,
  spriteAssetId: null
}))

/** Shows a studio in the Data view, or its kinds (null), once what is open there and not saved is saved or let go. */
export function showDataStudio(studio: DataStudioId | null, target: { spriteAssetId?: string } = {}): void {
  const go = () => useDataStudio.setState({ studio, ...target })
  if (useDataStudio.getState().studio === studio) go()
  else leaveWindow('data', go)
}

/** Opens a studio inside the Data view, with the list of kinds beside it. */
export function openDataStudio(id: DataStudioId): void {
  showDataStudio(id)
  useApp.getState().setView('data')
}

/** Opens the Sprite Editor tab inside Sprite Library with `assetId` loaded. */
export function openSpriteEditor(assetId: string): void {
  showDataStudio('sprites', { spriteAssetId: assetId })
  useApp.getState().setView('data')
}

/**
 * Stands in for a studio's old view of its own, so an older link or a remembered window that still
 * names that view lands on the studio inside the Data view instead.
 */
export function dataStudioRedirect(id: DataStudioId): ComponentType {
  return function DataStudioRedirect() {
    useEffect(() => openDataStudio(id), [])
    return null
  }
}
