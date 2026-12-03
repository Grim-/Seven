import type { AvatarSignals } from '../signals'

export interface StyleFrame {
  id: string
  time: number
  size: number
  signals: AvatarSignals
  drive: number
  mix: number
  num: (name: string) => number
  flag: (name: string) => boolean
  color: (name: string) => string
}

export interface StyleOutput {
  filter: string
  defs?: string
}

export type TreatmentStyle = (f: StyleFrame) => StyleOutput

const styles = new Map<string, TreatmentStyle>()

export function registerTreatmentStyle(id: string, style: TreatmentStyle): void {
  styles.set(id, style)
}

export function treatmentStyle(id: string): TreatmentStyle | null {
  return styles.get(id) ?? null
}
