import { hasMethods } from './hasMethods'

/** Holds flat bonuses and proficiency tiers per check. */
export interface SkillHolder {
  addBonus(check: string, delta: number): number
  raiseTier(check: string, tier: number): void
}

export const isSkillHolder = <T>(value: T): value is T & SkillHolder => hasMethods(value, 'addBonus', 'raiseTier')
