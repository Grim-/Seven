import { toId } from '../../ids'
import { cleanVisualEffects, type VisualEffectInstance } from '../../visualEffects'

export interface ArtLayerPreset {
  id: string
  name: string
  builtin?: boolean
  image?: string
  overlayImage?: string
  frameImage?: string
  letterbox?: boolean
  layout?: string
  effects?: VisualEffectInstance[]
  updatedAt: number
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

export function cleanArtLayerPreset(raw: unknown, fallbackId?: string): ArtLayerPreset | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  const name = str(v.name) || fallbackId || 'Untitled Preset'
  const rawId = str(v.id) || fallbackId || toId(name)
  const id = toId(rawId) || rawId.replace(/[^a-zA-Z0-9_-]/g, '_') || 'preset'
  const effects = cleanVisualEffects(v.effects)
  return {
    id,
    name,
    ...(v.builtin === true ? { builtin: true } : {}),
    ...(str(v.image) ? { image: str(v.image) } : {}),
    ...(str(v.overlayImage) ? { overlayImage: str(v.overlayImage) } : {}),
    ...(str(v.frameImage) ? { frameImage: str(v.frameImage) } : {}),
    ...(typeof v.letterbox === 'boolean' ? { letterbox: v.letterbox } : {}),
    ...(str(v.layout) ? { layout: str(v.layout) } : {}),
    ...(effects.length ? { effects } : {}),
    updatedAt: typeof v.updatedAt === 'number' && Number.isFinite(v.updatedAt) ? v.updatedAt : Date.now()
  }
}

export const BUILTIN_ART_LAYER_PRESETS: readonly ArtLayerPreset[] = [
  {
    id: 'builtin_clean',
    name: 'Clean Full-Bleed',
    builtin: true,
    letterbox: false,
    updatedAt: 1700000000000
  },
  {
    id: 'builtin_cinema',
    name: 'Cinema Letterbox',
    builtin: true,
    letterbox: true,
    effects: [{ id: 'vignette', intensity: 0.45 }],
    updatedAt: 1700000000000
  },
  {
    id: 'builtin_dramatic',
    name: 'Dramatic Vignette',
    builtin: true,
    letterbox: true,
    effects: [
      { id: 'vignette', intensity: 0.72 },
      { id: 'crimson_edge', intensity: 0.4 }
    ],
    updatedAt: 1700000000000
  },
  {
    id: 'builtin_flashback',
    name: 'Memory / Flashback',
    builtin: true,
    letterbox: false,
    effects: [
      { id: 'sepia', intensity: 0.65 },
      { id: 'dream_blur', intensity: 0.35 }
    ],
    updatedAt: 1700000000000
  },
  {
    id: 'builtin_noir',
    name: 'Noir Shadow',
    builtin: true,
    letterbox: true,
    effects: [
      { id: 'noir', intensity: 0.75 },
      { id: 'vignette', intensity: 0.65 }
    ],
    updatedAt: 1700000000000
  }
]
