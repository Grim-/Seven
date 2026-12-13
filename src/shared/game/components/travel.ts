import { makeConditionContext } from '../rules/conditions'
import { test } from '../core'
import type { ZoneTerrain } from './zone/ZoneTerrain'
import type { GameEntity } from '../core'
import { Locomotion, type TravelPlan } from './Locomotion'
import { movementMode } from './movement'

const BASE_WALK = 400

export function fastestWay(entity: GameEntity, distance: number, traversal: string | null): TravelPlan | null {
  const ways = entity.comps.filter((c): c is Locomotion => c instanceof Locomotion)
  const walks = traversal === null || Boolean(movementMode('walk')?.crosses(traversal))
  const plans = (ways.length ? ways.map((w) => w.plan(distance, traversal)) : [walks ? { mode: 'walk', seconds: (distance / BASE_WALK) * 3600 } : null])
    .filter((p): p is TravelPlan => p !== null)
  return plans.sort((a, b) => a.seconds - b.seconds)[0] ?? null
}

export function groupTravel(members: GameEntity[], distance: number, traversal: string | null): TravelPlan | string {
  let slowest: TravelPlan | null = null
  for (const m of members) {
    const plan = fastestWay(m, distance, traversal)
    if (!plan) return `${m.name} cannot cross that`
    if (!slowest || plan.seconds > slowest.seconds) slowest = plan
  }
  return slowest ?? { mode: 'walk', seconds: 0 }
}

/** Authored transit times describe a normal walk over the same distance. */
export const transitDistance = (seconds: number) => seconds * BASE_WALK / 3600

export function planTravel(members: GameEntity[], distance: number, terrain: ZoneTerrain | null, flags: Record<string, unknown> = {}, docking = false): TravelPlan | string {
  for (const member of members) {
    const context = makeConditionContext(member, { flags })
    if (terrain?.requires.some(rule => !test(rule, context))) return member.name + ' cannot enter this terrain.'
  }
  if (docking) return { mode: 'dock', seconds: 0 }
  if (!members.length) return { mode: 'walk', seconds: distance * 3600 / BASE_WALK }
  const plan = groupTravel(members, distance, terrain?.traversal ?? null)
  if (typeof plan === 'string') return plan
  return { ...plan, seconds: plan.seconds / (terrain?.speedMultiplier ?? 1) }
}
