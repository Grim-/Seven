import { ExtensionRegistry, type RegisteredExtension } from '../extensions/registry'
import type { MapInputSpec } from './graph'
import { graphTypeRegistry, type PortType } from './types'
import { partHint, partLabel } from './parts'
import { numberValue, type GraphValue } from './values'

/** One part an input can be written through: its port id (`input.part`), label and the type it takes. */
export interface InputPart {
  id: string
  part: string
  label: string
  type: PortType
  /** What the part is, for its socket's tooltip. */
  hint: string
}

/**
 * How the parts of a value of one type are written: an input of that type unfolds into these parts on
 * every node, and a wire into one part replaces just that part of whatever the input holds. Registered
 * per type id (`registerPartWriter`), so any type can be written into part by part.
 */
export interface GraphPartWriter extends RegisteredExtension {
  /** The type id this writes. */
  readonly id: string
  /** The parts offered on an input, given what reaches it (null before it has run). */
  parts(spec: MapInputSpec, whole: GraphValue | null): { part: string; label: string; type: PortType }[]
  /** The type one part takes, for any part name a wire may name; null when there is no such part. */
  partType(spec: MapInputSpec, part: string): PortType | null
  /** `whole` with `part` replaced by `value`; a reason when it cannot be. */
  write(whole: GraphValue | null, part: string, value: GraphValue, size: { width: number; height: number }): GraphValue | { reason: string }
}

export const graphPartWriterRegistry = new ExtensionRegistry<GraphPartWriter>('graphPartWriters')

export function registerPartWriter(def: GraphPartWriter, ownerId?: string | null): () => void {
  return graphPartWriterRegistry.register(def, ownerId ?? null)
}

/** The parts an input unfolds into, given what reaches it; none when its type has no writer. */
export function inputParts(spec: MapInputSpec, whole: GraphValue | null = null): InputPart[] {
  const writer = graphPartWriterRegistry.get(spec.type.type)
  return (writer?.parts(spec, whole) ?? []).map((p) => ({ ...p, id: `${spec.id}.${p.part}`, hint: partHint(spec.type.type, p.part, whole) }))
}

/** The type a wire into `spec`'s `part` must reach; null when it has no such part. */
export const inputPartType = (spec: MapInputSpec, part: string): PortType | null => graphPartWriterRegistry.get(spec.type.type)?.partType(spec, part) ?? null

/** `whole` with `part` written; a reason when the type has no writer or refuses. */
export function writeInputPart(spec: MapInputSpec, whole: GraphValue | null, part: string, value: GraphValue, size: { width: number; height: number }): GraphValue | { reason: string } {
  const writer = graphPartWriterRegistry.get(spec.type.type)
  return writer ? writer.write(whole, part, value, size) : { reason: `${spec.label} has no parts to write` }
}

/** Every type with lanes and named parts (Vector2 → X, Y; Color → R, G, B, A): a part is one lane. */
export function registerLaneWriter(typeId: string): () => void {
  const lanesOf = () => graphTypeRegistry.get(typeId)?.parts ?? []
  return registerPartWriter({
    id: typeId,
    parts: (spec) => lanesOf().map((part) => ({ part, label: partLabel(typeId, part, null, spec), type: { type: 'float' } })),
    partType: (_spec, part) => (lanesOf().includes(part) ? { type: 'float' } : null),
    write(whole, part, value) {
      const parts = lanesOf()
      const index = parts.indexOf(part)
      if (index < 0) return { reason: `No part “${part}”` }
      if (value.kind !== 'number') return { reason: 'A part takes a number' }
      const lanes = whole?.kind === 'number' ? [...whole.lanes] : parts.map(() => 0)
      lanes[index] = value.lanes[0]
      return numberValue(typeId, lanes)
    }
  })
}
