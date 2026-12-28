import { hasMethods } from './hasMethods'

/** The concentration cast that keeps something going: who cast it, and which cast it was. */
export interface UpholdingCast {
  caster: string
  cast: string
}

/** Kept going by a caster's concentration: whatever a concentration spell leaves behind. It ends when that cast is no longer held. */
export interface Upheld {
  upheldBy(): UpholdingCast | null
  release(): void
}

export const isUpheld = <T>(value: T): value is T & Upheld => hasMethods(value, 'upheldBy', 'release')
