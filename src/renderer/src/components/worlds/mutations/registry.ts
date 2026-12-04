import type { ComponentType } from 'react'
import type { WorldMutation } from '@shared/game/mutations'
import type { MutationEditorProps } from './shared'

export interface MutationEditorDef<K extends WorldMutation['kind'] = WorldMutation['kind']> {
  kind: K
  createDefault: () => Extract<WorldMutation, { kind: K }>
  Component: ComponentType<MutationEditorProps<Extract<WorldMutation, { kind: K }>>>
}

const editors = new Map<WorldMutation['kind'], MutationEditorDef>()

export function registerMutationEditor<K extends WorldMutation['kind']>(def: MutationEditorDef<K>): void {
  editors.set(def.kind, def as unknown as MutationEditorDef)
}

export function getMutationEditor(kind: WorldMutation['kind']): MutationEditorDef | undefined {
  return editors.get(kind)
}

export function createDefaultMutation(kind: WorldMutation['kind']): WorldMutation {
  const def = editors.get(kind)
  if (def) return def.createDefault()
  return { kind: 'activate_event', eventId: '' }
}
