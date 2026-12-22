/** How granting or raising a class counts against the character level. */
export interface ClassGrantCostDef {
  id: ClassGrantCost
  label: string
  /** One line for tooltips and agent tool schemas. */
  hint: string
}

export type ClassGrantCost = 'free' | 'spend'

export const CLASS_GRANT_COSTS: readonly ClassGrantCostDef[] = [
  { id: 'free', label: 'Free', hint: 'the character level rises with the class' },
  { id: 'spend', label: 'Spend', hint: 'uses unspent levels' }
]

export const classGrantCost = (value: unknown): ClassGrantCost | undefined => CLASS_GRANT_COSTS.find((c) => c.id === value)?.id
