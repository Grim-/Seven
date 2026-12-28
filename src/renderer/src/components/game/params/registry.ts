import type { ComponentType } from 'react'
import type { ParamKind, ParamSchema, ParamSpec } from '@shared/game/core/params'

export interface ParamEditorProps {
  values?: Record<string, unknown>
  spec: ParamSpec
  value: unknown
  onChange: (value: unknown) => void
  /** Sets other params too, for an editor that owns params marked `editedWith` it. */
  onValues?: (patch: Record<string, unknown>) => void
}

export interface ParamEditor {
  Editor: ComponentType<ParamEditorProps>
  wide?: boolean | ((spec: ParamSpec) => boolean)
}

const editors = new Map<ParamKind, ParamEditor>()

export function registerParamEditor(kind: ParamKind, editor: ParamEditor): void {
  editors.set(kind, editor)
}

export function paramEditor(kind: ParamKind): ParamEditor | null {
  return editors.get(kind) ?? null
}

/** The params shown on their own: those edited with another param are left to that param's editor. */
export function shownParams(schema: ParamSchema): [string, ParamSpec][] {
  return Object.entries(schema).filter(([, spec]) => !spec.editedWith)
}

export function paramLabel(key: string, spec: ParamSpec): string {
  return spec.label ?? key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
}

export function paramWide(editor: ParamEditor | null, spec: ParamSpec): boolean {
  const wide = editor?.wide
  return typeof wide === 'function' ? wide(spec) : wide === true
}
