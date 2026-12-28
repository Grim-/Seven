import { planTravel, transitDistance } from '@shared/game/components'
import { CrossingError, destinationOf, type DestinationContext, type DestinationRecord, type Landing } from '@shared/game/crossing'
import type { PlacedRef } from '@shared/effects'
import type { GameSave } from '@shared/game/save'
import { mapSpace, mapSpaces } from '@shared/mapLayers/completeMap'
import { gameCatalog } from '../../../modules/game/characters'
import { activeMap } from '../activeMap'
import { openSpot } from '../arrivals'
import { characterBody } from '../forms/body'
import { formation } from '../interiors'
import { actorScope } from '../scope'
import { worlds } from '../store'
import { resolveActorZoneStack } from '../zoneTick'
import { destinationContext } from './context'
import { moved } from './moved'

export interface CrossingPlan {
  landings: Landing[]
  seconds: number
  words: string
  thing: PlacedRef | null
}

export interface PlanOptions {
  seconds?: number
  spread?: boolean
}

/** Where everyone would stand and how long it takes. Throws a `CrossingError` when the way is sealed, leads nowhere, or someone can't make it; nothing is changed. */
export function planCrossing(world: string, save: GameSave, to: DestinationRecord, who: readonly string[], { seconds, spread }: PlanOptions): CrossingPlan {
  const destination = destinationOf(to)
  if (!destination) throw new CrossingError('That way leads nowhere.')
  const ctx = destinationContext(world, save)
  const passage = destination.passage(ctx)
  const sealed = passage?.sealedFor(save.flags)
  if (sealed) throw new CrossingError(sealed)
  const landings = onOpenGround(world, save, ctx, who, who.map((id) => destination.land(ctx, id, who)), spread)
  const thing = destination.thing(ctx)
  const authored = Math.max(0, Math.round(seconds ?? (passage?.travelTime() ?? 0) * 60))
  // A way with rules of its own, or one that takes time, has to be one they can travel.
  const taken = passage || thing || authored > 0 ? travelSeconds(save, who, landings[0], authored) : 0
  return { landings, seconds: taken, words: destination.words(ctx), thing }
}

function travelSeconds(save: GameSave, who: readonly string[], land: Landing, seconds: number): number {
  const catalog = gameCatalog()
  const movers = who.flatMap((id) => {
    const body = characterBody(save, id, catalog)
    if (!body) return []
    body.scope = actorScope(save, id)
    return [body]
  })
  const terrain = resolveActorZoneStack(save, who[0], { ...(land.returnTo ?? land.at ?? {}), placeKey: land.where ?? land.inside })?.terrain ?? null
  const plan = planTravel(movers, transitDistance(seconds), terrain, save.flags)
  if (typeof plan === 'string') throw new CrossingError(plan)
  return plan.seconds
}

/** The landings with every spot on open ground: a blocked one moves to the nearest in its map layer. Those going together side by side are spread from it. */
function onOpenGround(world: string, save: GameSave, ctx: DestinationContext, who: readonly string[], landings: Landing[], spread = false): Landing[] {
  const outlines = worlds.mapOutlineList(world)
  const places = ctx.places()
  // The maps are read as they will be with everyone there: which doors show depends on the Place they are in.
  const after = moved(save, who, landings, world)
  const open = new Map<string, Landing['at']>()
  const count = new Map<string, number>()
  return landings.map((land) => {
    const { at } = land
    if (!at) return land
    const key = JSON.stringify([at.map, at.layer, at.at.x, at.at.y])
    const outline = outlines.find((o) => o.use.map === at.map)
    if (!outline) throw new CrossingError(`${at.map} is not one of this world's maps.`)
    const { instance } = outline.use
    if (!open.has(key)) {
      if (!mapSpaces(instance).some((l) => l.id === at.layer)) throw new CrossingError(`${instance.name} has no map layer "${at.layer}".`)
      const spot = openSpot(activeMap(world, after, outline, places), save, at)
      open.set(key, spot && { map: at.map, ...spot })
    }
    const spot = open.get(key)
    if (!spot) throw new CrossingError(`There is no open ground to stand on in ${instance.name}.`)
    const index = count.get(key) ?? 0
    count.set(key, index + 1)
    if (!spread && !land.spread) return { ...land, at: spot }
    return { ...land, at: { ...spot, at: formation(mapSpace(instance, spot.layer), spot.at, index) } }
  })
}
