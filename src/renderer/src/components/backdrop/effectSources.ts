import type { ComponentType, ReactNode } from 'react'
import { visualEffectDef, visualEffectSourceOf, visualEffectSourcesInGroup, type VisualEffectGroup, type VisualEffectInstance } from '@shared/visualEffects'

/** Props every library source's picker section gets: what is active (with its settings), and ways to change that. */
export interface EffectSourcePickerProps {
  activeIds: ReadonlySet<string>
  active: readonly VisualEffectInstance[]
  onAdd: (inst: VisualEffectInstance) => void
  onRemove: (id: string) => void
  compact?: boolean
}

/**
 * How the app shows and renders effects from one library store (`<prefix>:<key>` ids). Each store registers its
 * view from its own file; generic effect code only asks this registry.
 */
export interface EffectSourceView {
  prefix: string
  icon: string
  label: (key: string) => string
  defaultIntensity?: (key: string) => number
  /** Draw as a stage light; sources without it are drawn as GPU particles. */
  renderLight?: (key: string, intensity: number) => ReactNode
  /** Extra section under the source's group in the effects picker (browse, create, edit). */
  PickerSection?: ComponentType<EffectSourcePickerProps>
  /** The PickerSection shows the group's built-in effects too (as editable entries), so the picker leaves out its own tiles. */
  ownsGroupTiles?: boolean
}

const views = new Map<string, EffectSourceView>()

export function registerEffectSourceView(view: EffectSourceView): void {
  views.set(view.prefix, view)
}

/** The registered view and key for a sourced effect id, or null for built-ins and unknown prefixes. */
export function effectSourceViewOf(id: string): { view: EffectSourceView; key: string } | null {
  const src = visualEffectSourceOf(id)
  const view = src ? views.get(src.source.prefix) : undefined
  return src && view ? { view, key: src.key } : null
}

export function effectSourceViewsInGroup(group: VisualEffectGroup): EffectSourceView[] {
  return visualEffectSourcesInGroup(group).flatMap((s) => {
    const v = views.get(s.prefix)
    return v ? [v] : []
  })
}

/** Display label and icon for any effect id, built-in or from a library store. */
export function effectDisplay(id: string): { label: string; icon: string } {
  const def = visualEffectDef(id)
  if (def) return { label: def.label, icon: def.icon }
  const sourced = effectSourceViewOf(id)
  return sourced ? { label: sourced.view.label(sourced.key), icon: sourced.view.icon } : { label: id, icon: 'Sparkles' }
}
