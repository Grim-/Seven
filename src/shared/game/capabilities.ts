import type { Component, ComponentClass } from './core'
import {
  isAbilityUser,
  isAnimate,
  isAuthority,
  isBuffHolder,
  isCaptor,
  isCarrier,
  isCarriedThing,
  isClassHolder,
  isDevice,
  isFires,
  isHandles,
  isHolds,
  isLock,
  isMendable,
  isMover,
  isPassage,
  isPool,
  isReactionHost,
  isRestorable,
  isRestSpot,
  isShapeshifter,
  isSkillHolder,
  isSpeaker,
  isTaggable,
  isTagSource,
  isTraitHolder,
  isZoneRule
} from './interfaces'

/** One clean, user-facing category of pieces, derived from the interfaces a piece implements. */
export interface Capability {
  id: string
  label: string
  tone: string
  order: number
  has: (piece: Component) => boolean
}

export const CAPABILITIES: Capability[] = [
  {
    id: 'character',
    label: 'Character & Stats',
    tone: 'var(--color-ok)',
    order: 0,
    has: (p) =>
      isMendable(p) ||
      isRestorable(p) ||
      isPool(p) ||
      isClassHolder(p) ||
      isSkillHolder(p) ||
      isSpeaker(p) ||
      isShapeshifter(p) ||
      isAuthority(p) ||
      isTaggable(p) ||
      isTagSource(p)
  },
  {
    id: 'powers',
    label: 'Powers & Combat',
    tone: 'var(--color-tint-purple)',
    order: 1,
    has: (p) => isAbilityUser(p) || isBuffHolder(p) || isTraitHolder(p) || isReactionHost(p)
  },
  {
    id: 'items',
    label: 'Items, Gear & Locks',
    tone: 'var(--color-tint-amber)',
    order: 2,
    has: (p) => isHolds(p) || isCarriedThing(p) || isDevice(p) || isLock(p)
  },
  {
    id: 'actions',
    label: 'Triggers, Boards & Actions',
    tone: 'var(--color-warn)',
    order: 3,
    has: (p) => (isFires(p) || isHandles(p) || isRestSpot(p) || 'vfxPrefabId' in p) && !isZoneRule(p)
  },
  {
    id: 'travel',
    label: 'Movement, Travel & Vehicles',
    tone: 'var(--color-tint-sky)',
    order: 4,
    has: (p) => isMover(p) || isCarrier(p) || isPassage(p) || isCaptor(p) || isAnimate(p)
  },
  {
    id: 'zones',
    label: 'Zones & Places',
    tone: 'var(--color-tint-cyan)',
    order: 5,
    has: (p) => isZoneRule(p)
  }
]

/** Priority order for assigning each piece to exactly ONE primary picker category (most specific first). */
const PRIMARY_ORDER: readonly string[] = ['zones', 'powers', 'items', 'travel', 'character', 'actions']
const BY_ID = new Map(CAPABILITIES.map((c) => [c.id, c]))

/** Pieces nothing in play reads yet (`NOT_BUILT`). They stay offered so they are not forgotten. */
export const NOT_BUILT: Capability = { id: 'not_built', label: 'Not Built Yet', tone: 'var(--color-faint)', order: 98, has: () => false }

/** Pieces that fit no group yet. */
export const OTHER: Capability = { id: 'other', label: 'Other', tone: 'var(--color-accent)', order: 99, has: () => false }

/** Every capability group a piece class satisfies. */
export function capabilitiesOf(Class: ComponentClass): Capability[] {
  if (Class.NOT_BUILT) return [NOT_BUILT]
  const piece = Class.prototype as Component
  const found = CAPABILITIES.filter((c) => c.has(piece))
  return found.length ? found : [OTHER]
}

/** The single primary picker category for a piece class (never duplicates a piece across multiple categories). */
export function primaryCapabilityOf(Class: ComponentClass): Capability {
  if (Class.NOT_BUILT) return NOT_BUILT
  const piece = Class.prototype as Component
  // Speakers, classes, minds, and bonds belong in Character & Stats even if they also act on their own or hold beings.
  if (isSpeaker(piece) || isClassHolder(piece) || isSkillHolder(piece) || isShapeshifter(piece) || isAuthority(piece)) {
    return BY_ID.get('character')!
  }
  for (const id of PRIMARY_ORDER) {
    const cap = BY_ID.get(id)
    if (cap && cap.has(piece)) return cap
  }
  return OTHER
}
