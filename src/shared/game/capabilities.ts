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

/** One group of things a piece can do, read from the interfaces it implements. Pieces are offered under every group they fit. */
export interface Capability {
  id: string
  label: string
  tone: string
  order: number
  has: (piece: Component) => boolean
}

export const CAPABILITIES: Capability[] = [
  { id: 'vitals', label: 'Health & Pools', tone: 'var(--color-ok)', order: 0, has: (p) => isMendable(p) || isRestorable(p) || isPool(p) },
  { id: 'powers', label: 'Abilities, Buffs & Traits', tone: 'var(--color-tint-purple)', order: 1, has: (p) => isAbilityUser(p) || isBuffHolder(p) || isTraitHolder(p) || isReactionHost(p) },
  { id: 'effects', label: 'Effects & Triggers', tone: 'var(--color-warn)', order: 2, has: (p) => isFires(p) || isHandles(p) },
  { id: 'items', label: 'Items & Devices', tone: 'var(--color-tint-amber)', order: 3, has: (p) => isHolds(p) || isCarriedThing(p) || isDevice(p) },
  { id: 'locks', label: 'Locks', tone: 'var(--color-accent)', order: 4, has: (p) => isLock(p) },
  { id: 'rest', label: 'Rest & Shelter', tone: 'var(--color-ok)', order: 5, has: (p) => isRestSpot(p) },
  { id: 'identity', label: 'Identity & Minds', tone: 'var(--color-tint-cyan)', order: 6, has: (p) => isTaggable(p) || isTagSource(p) || isClassHolder(p) || isSkillHolder(p) || isSpeaker(p) || isShapeshifter(p) || isAuthority(p) },
  { id: 'captors', label: 'Holds Beings', tone: 'var(--color-tint-purple)', order: 7, has: (p) => isCaptor(p) },
  { id: 'animate', label: 'Acts on Its Own', tone: 'var(--color-secondary-ink)', order: 8, has: (p) => isAnimate(p) },
  { id: 'travel', label: 'Travel & Passages', tone: 'var(--color-tint-sky)', order: 9, has: (p) => isMover(p) || isCarrier(p) || isPassage(p) },
  { id: 'zones', label: 'Zone Rules', tone: 'var(--color-tint-sky)', order: 10, has: (p) => isZoneRule(p) }
]

/** Pieces nothing in play reads yet (`NOT_BUILT`). They stay offered so they are not forgotten. */
export const NOT_BUILT: Capability = { id: 'not_built', label: 'Not Built Yet', tone: 'var(--color-faint)', order: 98, has: () => false }

/** Pieces that fit no group yet. */
export const OTHER: Capability = { id: 'other', label: 'Other', tone: 'var(--color-accent)', order: 99, has: () => false }

/** The groups a piece class is offered under: not built yet, every capability it has, or other. */
export function capabilitiesOf(Class: ComponentClass): Capability[] {
  if (Class.NOT_BUILT) return [NOT_BUILT]
  const piece = Class.prototype as Component
  const found = CAPABILITIES.filter((c) => c.has(piece))
  return found.length ? found : [OTHER]
}
