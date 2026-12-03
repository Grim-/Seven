import { create } from 'zustand'
import { cleaveIndices, type AbilityTargeting } from '@shared/game/components'
import { pointsDistanceFeet } from '@shared/game/nav'
import type { Point } from '@shared/shapes'

export type CombatAlliance = 'party' | 'ally' | 'hostile'

export interface TargetingSession {
  /** Whether this targeting session casts an ability or uses a consumable item. */
  kind?: 'ability' | 'item'
  actorSheet: string
  abilityUid: string
  abilityId: string
  abilityLabel: string
  spec: AbilityTargeting
  range: number
  cost: string
  /** Ordered list of picked target IDs (may repeat when `spec.allowRepeat` is true). */
  selectedIds: string[]
  /** Currently hovered target ID (drives live cleave/splash preview). */
  hoveredId: string | null
}

/** Checks whether a candidate combatant/token side matches an ability's targetSide. */
export function isTargetValidForSide(
  actorSide: CombatAlliance,
  candidateSide: CombatAlliance,
  specSide: AbilityTargeting['side']
): boolean {
  if (specSide === 'any') return true
  const actorFriendly = actorSide === 'party' || actorSide === 'ally'
  const candFriendly = candidateSide === 'party' || candidateSide === 'ally'
  return specSide === 'ally' ? actorFriendly === candFriendly : actorFriendly !== candFriendly
}

/** Resolves primary + adjacent formation neighbours in Battle View. */
export function resolveCleaveIdsInBattle(orderedLivingIds: readonly string[], primaryId: string, count: number): string[] {
  const idx = orderedLivingIds.indexOf(primaryId)
  if (idx < 0) return []
  return cleaveIndices(orderedLivingIds.length, idx, count).map((i) => orderedLivingIds[i])
}

/** Resolves primary + nearby map tokens within `radiusFeet` in Explore View. */
export function resolveSplashIdsOnMap(
  candidates: readonly { id: string; at: Point }[],
  primaryId: string,
  radiusFeet: number,
  tileWidth: number,
  tileFeet: number
): string[] {
  const primary = candidates.find((c) => c.id === primaryId)
  if (!primary) return []
  if (radiusFeet <= 0) return [primary.id]
  const out: string[] = [primary.id]
  for (const cand of candidates) {
    if (cand.id === primary.id) continue
    if (pointsDistanceFeet(primary.at, cand.at, tileWidth, tileFeet) <= radiusFeet) {
      out.push(cand.id)
    }
  }
  return out
}

export function countTargetPicks(ids: readonly string[], id: string): number {
  let n = 0
  for (const x of ids) if (x === id) n++
  return n
}

interface TargetingStore {
  session: TargetingSession | null
  start: (next: Omit<TargetingSession, 'selectedIds' | 'hoveredId'>) => void
  setHovered: (id: string | null) => void
  pickTarget: (id: string) => void
  unpickTarget: (id: string) => void
  popLast: () => void
  clearPicks: () => void
  cancel: () => void
}

export const useTargeting = create<TargetingStore>((set) => ({
  session: null,
  start: (next) =>
    set((s) => {
      if (s.session && s.session.abilityUid === next.abilityUid && s.session.actorSheet === next.actorSheet) {
        return { session: null }
      }
      return { session: { ...next, selectedIds: [], hoveredId: null } }
    }),
  setHovered: (hoveredId) =>
    set((s) => (s.session && s.session.hoveredId !== hoveredId ? { session: { ...s.session, hoveredId } } : s)),
  pickTarget: (id) =>
    set((s) => {
      const cur = s.session
      if (!cur) return s
      if (cur.spec.mode !== 'multi') {
        return { session: { ...cur, selectedIds: [id] } }
      }
      if (cur.spec.allowRepeat) {
        if (cur.selectedIds.length >= cur.spec.count) return s
        return { session: { ...cur, selectedIds: [...cur.selectedIds, id] } }
      }
      if (cur.selectedIds.includes(id)) {
        return { session: { ...cur, selectedIds: cur.selectedIds.filter((x) => x !== id) } }
      }
      if (cur.selectedIds.length >= cur.spec.count) return s
      return { session: { ...cur, selectedIds: [...cur.selectedIds, id] } }
    }),
  unpickTarget: (id) =>
    set((s) => {
      const cur = s.session
      if (!cur) return s
      const idx = cur.selectedIds.lastIndexOf(id)
      if (idx < 0) return s
      const next = [...cur.selectedIds.slice(0, idx), ...cur.selectedIds.slice(idx + 1)]
      return { session: { ...cur, selectedIds: next } }
    }),
  popLast: () =>
    set((s) => {
      const cur = s.session
      if (!cur) return s
      if (cur.selectedIds.length > 0) {
        return { session: { ...cur, selectedIds: cur.selectedIds.slice(0, -1) } }
      }
      return { session: null }
    }),
  clearPicks: () =>
    set((s) => (s.session ? { session: { ...s.session, selectedIds: [] } } : s)),
  cancel: () => set({ session: null })
}))
