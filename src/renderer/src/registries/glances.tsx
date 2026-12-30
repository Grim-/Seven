import type { ComponentType } from 'react'
import type { WidgetOnShow } from './widgets'

export interface GlanceView {
  View: ComponentType<{ widget?: WidgetOnShow }>
  entry?: string
}

const glances = new Map<string, GlanceView>()

export function registerGlanceView(id: string, glance: GlanceView): void {
  glances.set(id, glance)
}

export function glanceView(id: string): GlanceView | undefined {
  return glances.get(id)
}
