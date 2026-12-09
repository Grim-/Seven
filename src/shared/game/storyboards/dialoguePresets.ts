import { toId } from '../../ids'
import { cleanStageTextReveal, type StageTextReveal } from './linePacing'
import { cleanStageTextLayout, type StageTextLayout } from './stageElements'

/** A saved dialogue box look and/or text reveal, reusable across scenes (vault: `dialogue-presets/<id>.json`). */
export interface DialogueStylePreset {
  id: string
  name: string
  builtin?: boolean
  textLayout?: StageTextLayout
  reveal?: StageTextReveal
  updatedAt: number
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

export function cleanDialogueStylePreset(raw: unknown, fallbackId?: string): DialogueStylePreset | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  const name = str(v.name) || fallbackId || 'Dialogue Style'
  const rawId = str(v.id) || fallbackId || toId(name)
  const id = toId(rawId) || rawId.replace(/[^a-zA-Z0-9_-]/g, '_') || 'dialogue_style'
  const textLayout = cleanStageTextLayout(v.textLayout)
  const reveal = cleanStageTextReveal(v.reveal)
  if (!textLayout && !reveal) return null
  return {
    id,
    name,
    ...(v.builtin === true ? { builtin: true } : {}),
    ...(textLayout ? { textLayout } : {}),
    ...(reveal ? { reveal } : {}),
    updatedAt: typeof v.updatedAt === 'number' && Number.isFinite(v.updatedAt) ? v.updatedAt : Date.now()
  }
}

/** What applying a preset sets: only the parts the preset holds, so a reveal-only preset keeps the box style. */
export function dialoguePresetPatch(preset: DialogueStylePreset): { textLayout?: StageTextLayout; reveal?: StageTextReveal } {
  return {
    ...(preset.textLayout ? { textLayout: structuredClone(preset.textLayout) } : {}),
    ...(preset.reveal ? { reveal: { ...preset.reveal } } : {})
  }
}

export const BUILTIN_DIALOGUE_PRESETS: readonly DialogueStylePreset[] = [
  {
    id: 'builtin_classic_vn',
    name: 'Classic VN',
    builtin: true,
    textLayout: { preset: 'bottom' },
    reveal: { mode: 'typewriter', speedMs: 18, punctuationPauseMs: 160 },
    updatedAt: 1700000000000
  },
  {
    id: 'builtin_cinematic',
    name: 'Cinematic Subtitle',
    builtin: true,
    textLayout: {
      preset: 'bottom',
      style: 'minimal',
      align: 'center',
      box: { fillOpacity: 0, borderSides: 'none', namePlate: 'plain', shadow: false }
    },
    reveal: { mode: 'fade', speedMs: 600 },
    updatedAt: 1700000000000
  },
  {
    id: 'builtin_inner_voice',
    name: 'Inner Voice',
    builtin: true,
    textLayout: { preset: 'center', style: 'subtle', align: 'center', box: { italic: true, fillOpacity: 0.4, blurPx: 6 } },
    reveal: { mode: 'whisper', speedMs: 48 },
    updatedAt: 1700000000000
  },
  {
    id: 'builtin_shout',
    name: 'Shout',
    builtin: true,
    textLayout: { preset: 'bottom', style: 'dramatic', box: { textWeight: 'black', textSizePx: 24 } },
    reveal: { mode: 'slam' },
    updatedAt: 1700000000000
  },
  {
    id: 'builtin_banner',
    name: 'Top Banner',
    builtin: true,
    textLayout: { preset: 'top', style: 'banner', align: 'center' },
    reveal: { mode: 'word', speedMs: 110 },
    updatedAt: 1700000000000
  }
]
