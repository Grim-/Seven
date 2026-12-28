import { cleanPropertyOverrides, type PropertyOverrides } from '../../graphTypes'
import { cleanStoryboard } from './clean'
import type { Storyboard } from './types'

/**
 * Shared Storyboard / Logic Board binding used by Map Triggers, Map Props, and Stored Map Objects.
 * Either links a reusable World/Global board by ID (with optional typed `propertyOverrides`),
 * or embeds a self-contained one-off inline board (`graph`).
 */
export interface StoryboardBinding {
  storyboardId?: string
  propertyOverrides?: PropertyOverrides
  subInputs?: Record<string, string>
  graph?: Storyboard | null
}

function cleanSubInputs(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = k.trim()
    if (!key) continue
    out[key] = typeof v === 'string' ? v : String(v ?? '')
  }
  return Object.keys(out).length ? out : undefined
}

export function cleanStoryboardBinding(
  raw: Record<string, unknown>,
  worldId = '',
  fallbackId = 'inline'
): StoryboardBinding {
  const storyboardId = typeof raw.storyboardId === 'string' ? raw.storyboardId.trim() : ''
  const propertyOverrides = cleanPropertyOverrides(raw.propertyOverrides)
  const subInputs = cleanSubInputs(raw.subInputs)
  const graph =
    raw.graph && typeof raw.graph === 'object' && !Array.isArray(raw.graph)
      ? cleanStoryboard(raw.graph, worldId, fallbackId)
      : null

  return {
    ...(storyboardId ? { storyboardId } : {}),
    ...(propertyOverrides ? { propertyOverrides } : {}),
    ...(subInputs ? { subInputs } : {}),
    ...(graph ? { graph } : {})
  }
}

export function hasStoryboardBinding(b: StoryboardBinding | null | undefined): boolean {
  if (!b) return false
  return Boolean(b.storyboardId?.trim() || (b.graph && b.graph.nodes.length > 0))
}

export function storyboardBindingLabel(b: StoryboardBinding | null | undefined): string {
  if (!b) return 'Unassigned'
  if (b.storyboardId?.trim()) return 'Linked'
  const count = b.graph?.nodes.length ?? 0
  return count > 0 ? `Inline · ${count} node${count === 1 ? '' : 's'}` : 'Unassigned'
}
