import { useEffect, type ComponentType } from 'react'
import { create } from 'zustand'
import { useApp } from '../store/app'

/** The studios the Data view hosts beside its list of kinds. (Character Studio is the character kind's own view.) */
export type DataStudioId = 'vfx' | 'sprites'

/** Which studio the Data view is showing, or null when it shows the kinds. */
export const useDataStudio = create<{ studio: DataStudioId | null; spriteAssetId: string | null }>(() => ({
  studio: null,
  spriteAssetId: null
}))

/** Opens a studio inside the Data view, with the list of kinds beside it. */
export function openDataStudio(id: DataStudioId): void {
  useDataStudio.setState({ studio: id })
  useApp.getState().setView('data')
}

/** Opens the Sprite Editor tab inside Sprite Library with `assetId` loaded. */
export function openSpriteEditor(assetId: string): void {
  useDataStudio.setState({ studio: 'sprites', spriteAssetId: assetId })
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
