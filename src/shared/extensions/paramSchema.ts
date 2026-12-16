import type { VfxColorStop, VfxCurveStop } from '../vfx/types'

export type ExtensionEntityKind =
  | 'sheet'
  | 'place'
  | 'item'
  | 'map'
  | 'vfx'
  | 'storyboard'
  | 'audio'

export type ExtensionParamField =
  | {
      kind: 'number'
      id: string
      label: string
      min: number
      max: number
      step?: number
      unit?: string
      default: number
      group?: string
      hint?: string
    }
  | {
      kind: 'range'
      id: string
      label: string
      /** Optional pair of separate property keys (e.g. ['mincount', 'maxcount']) instead of storing a tuple at `id`. */
      keys?: readonly [string, string]
      min: number
      max: number
      step?: number
      unit?: string
      default: [number, number]
      group?: string
      hint?: string
    }
  | {
      kind: 'vec2'
      id: string
      label: string
      labels?: readonly [string, string]
      /** Optional pair of separate property keys (e.g. ['width', 'height'] or ['gx', 'gy']) instead of storing a tuple at `id`. */
      keys?: readonly [string, string]
      min: number
      max: number
      step?: number
      unit?: string
      proportional?: boolean
      linkable?: boolean
      default: [number, number]
      group?: string
      hint?: string
    }
  | {
      kind: 'boolean'
      id: string
      label: string
      default: boolean
      group?: string
      hint?: string
    }
  | {
      kind: 'choice'
      id: string
      label: string
      options: readonly { value: string; label: string; hint?: string }[]
      /** Optional registered rich picker (`paramControlRegistry`) used instead of the default option list. */
      control?: { id: string; args?: Record<string, unknown> }
      default: string
      group?: string
      hint?: string
    }
  | {
      kind: 'weights'
      id: string
      label: string
      items: readonly { id: string; label: string; hint?: string }[]
      maxWeight?: number
      default: Record<string, number>
      group?: string
      hint?: string
    }
  | {
      kind: 'color'
      id: string
      label: string
      default: string
      group?: string
      hint?: string
    }
  | {
      kind: 'colorStops'
      id: string
      label: string
      default: VfxColorStop[]
      group?: string
      hint?: string
    }
  | {
      kind: 'curve'
      id: string
      label: string
      min?: number
      max?: number
      default: VfxCurveStop[]
      group?: string
      hint?: string
    }
  | {
      kind: 'text'
      id: string
      label: string
      multiline?: boolean
      linkable?: boolean
      placeholder?: string
      /** Optional registered rich control (`paramControlRegistry`) used instead of a text box. */
      control?: { id: string; args?: Record<string, unknown> }
      default: string
      group?: string
      hint?: string
    }
  | {
      kind: 'entity'
      id: string
      label: string
      entityKind: ExtensionEntityKind
      default?: string
      group?: string
      hint?: string
    }

/**
 * Extracts a clean default params object from a list of `ExtensionParamField` declarations.
 */
export function buildDefaultParams(fields: readonly ExtensionParamField[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const f of fields) {
    if ((f.kind === 'vec2' || f.kind === 'range') && f.keys) {
      out[f.keys[0]] = f.default[0]
      out[f.keys[1]] = f.default[1]
      continue
    }
    if (f.default !== undefined) {
      out[f.id] = Array.isArray(f.default)
        ? structuredClone(f.default)
        : typeof f.default === 'object' && f.default !== null
          ? structuredClone(f.default)
          : f.default
    }
  }
  return out
}
