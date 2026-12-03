import type { ComponentType } from 'react'
import type { Widget } from '@shared/types'

export interface GlanceView {
  View: ComponentType<{ widget?: Widget }>
  entry?: string
}

const glances = new Map<string, GlanceView>()

export function registerGlanceView(id: string, glance: GlanceView): void {
  glances.set(id, glance)
}

export function glanceView(id: string): GlanceView | undefined {
  return glances.get(id)
}
