import { create } from 'zustand'
import type { ThemeDraft, ThemeInput } from '@shared/theme'
import { useScreenSlates } from './screenSlates'

export type ThemeLookTab = 'palette' | 'type' | 'chrome' | 'scene'
export type ThemeScreenSlateKind = 'theme-element' | 'theme-look'

interface ThemeStudioSessionState {
  draft: ThemeDraft | null
  defaults: ThemeInput | null
  readOnly: boolean
  set: (patch: Partial<ThemeDraft>) => void
  selectedSurface: string
  selectSurface: (id: string) => void
  picking: boolean
  hovered: string | null
  startPick: () => void
  lookTab: ThemeLookTab
  setLookTab: (tab: ThemeLookTab) => void
  sync: (patch: Partial<Pick<ThemeStudioSessionState, 'draft' | 'defaults' | 'readOnly' | 'set' | 'selectedSurface' | 'picking' | 'hovered' | 'startPick'>>) => void
}

const NOOP = () => {}

export const useThemeStudioSession = create<ThemeStudioSessionState>((set) => ({
  draft: null,
  defaults: null,
  readOnly: true,
  set: NOOP,
  selectedSurface: 'panel',
  selectSurface: (id) => set({ selectedSurface: id }),
  picking: false,
  hovered: null,
  startPick: NOOP,
  lookTab: 'palette',
  setLookTab: (lookTab) => set({ lookTab }),
  sync: (patch) => set(patch)
}))

const SLATE_DEFAULTS: Record<ThemeScreenSlateKind, { title: string; w: number; h: number; offsetX: number }> = {
  'theme-element': { title: 'Element Inspector', w: 430, h: 640, offsetX: 24 },
  'theme-look': { title: 'Theme Look', w: 440, h: 620, offsetX: 468 }
}

/** Opens or focuses a native snappable Theme ScreenSlate. */
export function ensureThemeScreenSlate(kind: ThemeScreenSlateKind): void {
  const slates = useScreenSlates.getState()
  const existing = slates.slates.find((s) => s.body.kind === kind && s.open)
  if (existing) {
    slates.raise(existing.id)
    slates.place(existing.id, { expanded: true })
    return
  }
  const spec = SLATE_DEFAULTS[kind]
  const id = slates.add({ kind }, spec.title)
  slates.place(id, {
    w: spec.w,
    h: spec.h,
    x: Math.max(24, window.innerWidth - spec.w - spec.offsetX),
    y: 64
  })
}

/** Toggles a native snappable Theme ScreenSlate open/closed. */
export function toggleThemeScreenSlate(kind: ThemeScreenSlateKind): void {
  const slates = useScreenSlates.getState()
  const existing = slates.slates.find((s) => s.body.kind === kind && s.open)
  if (existing) {
    slates.close(existing.id)
    return
  }
  ensureThemeScreenSlate(kind)
}

/** Closes all Theme Studio ScreenSlates. */
export function closeThemeScreenSlates(): void {
  const slates = useScreenSlates.getState()
  for (const s of slates.slates) {
    if (s.body.kind === 'theme-element' || s.body.kind === 'theme-look' || s.body.kind === 'theme-studio') {
      slates.close(s.id)
    }
  }
}
