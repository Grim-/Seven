import type { GraphInputSpec, PortType } from '@shared/graphTypes'

/** Any number type or a Map, one value or one per cell: what nodes working every field of a value take. */
export const POLY: PortType = { type: 'poly', rank: 'any' }
export const POLY_IN: GraphInputSpec = { id: 'in', label: 'In', hint: 'Number or Map', type: POLY }

/** An output carrying the same type as the value wired into In. */
export const sameAsIn = (inputs: Readonly<Record<string, PortType | null>>, port: string): Partial<Record<string, PortType>> => (inputs.in ? { [port]: inputs.in } : {})
