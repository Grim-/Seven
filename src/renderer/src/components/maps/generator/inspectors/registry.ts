import type { ComponentType } from 'react'
import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'

export interface MapGenInspectorProps {
  params: Record<string, unknown>
  onPatch: (patch: Record<string, unknown>) => void
}

/** A node-specific inspector panel a map gen node names through `GraphNodeDef.inspector`. */
export interface MapGenInspectorDef extends RegisteredExtension {
  readonly id: string
  readonly component: ComponentType<MapGenInspectorProps>
}

export const mapGenInspectorRegistry = new ExtensionRegistry<MapGenInspectorDef>('mapGenInspectors')

export function registerMapGenInspector(def: MapGenInspectorDef, ownerId?: string | null): () => void {
  return mapGenInspectorRegistry.register(def, ownerId ?? null)
}
