export interface PartGroup {
  id: string
  label: string
  tone: string
  order: number
}

export const PART_VITALS: PartGroup = { id: 'vitals', label: 'Vitals & Stats', tone: 'var(--color-ok)', order: 0 }
export const PART_COMBAT: PartGroup = { id: 'combat', label: 'Abilities & Buffs', tone: 'var(--color-tint-purple)', order: 1 }
export const PART_GEAR: PartGroup = { id: 'gear', label: 'Inventory & Gear', tone: 'var(--color-tint-amber)', order: 2 }
export const PART_IDENTITY: PartGroup = { id: 'identity', label: 'Identity & Forms', tone: 'var(--color-tint-cyan)', order: 3 }
export const PART_ZONES: PartGroup = { id: 'zones', label: 'Zones & Places', tone: 'var(--color-tint-sky)', order: 4 }
export const PART_OBJECTS: PartGroup = { id: 'objects', label: 'Objects & Props', tone: 'var(--color-accent)', order: 5 }
export const PART_TRIGGERS: PartGroup = { id: 'triggers', label: 'Events & Triggers', tone: 'var(--color-warn)', order: 6 }
export const PART_TRAVEL: PartGroup = { id: 'travel', label: 'Travel & Vessels', tone: 'var(--color-secondary-ink)', order: 7 }
