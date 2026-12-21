import type { MapInputSpec, PortType } from '@shared/graphTypes'
import { PolyPort } from './ports'

export const POLY_IN: MapInputSpec = new PolyPort('in', 'In', { hint: 'Number or Map' })

/** An output carrying the same type as the value wired into In. */
export const sameAsIn = (inputs: Readonly<Record<string, PortType | null>>, port: string): Partial<Record<string, PortType>> => (inputs.in ? { [port]: inputs.in } : {})
