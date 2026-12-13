import type { SealedBeing, SealedHome } from '@shared/game/components'
import type { Catalog, Component, ComponentRecord, GameEntity } from '@shared/game/core'
import type { GameSave } from '@shared/game/save'
import type { Point } from '@shared/shapes'

export interface BodyParts {
  uid: string
  name: string
  image: string
  comps: ComponentRecord[]
}

export interface Spot {
  map: string
  at: Point
}

export interface FoundBody {
  body: Component | GameEntity
  holder: string | null
  standing(): Spot | null
  parts(): BodyParts
  keep(save: GameSave): GameSave
  detach(save: GameSave): GameSave
  home(): SealedHome | null
  actor(): string | null
}

export interface BodySite {
  id: string
  restore(save: GameSave, sealed: SealedBeing, home: SealedHome, spot: Spot): GameSave
  find(save: GameSave, uid: string, catalog: Catalog): FoundBody | null
}

export interface PlaceContext {
  world: string
  near: Spot | null
  holder: string | null
  catalog: Catalog
}

export interface ManifestMover {
  place(save: GameSave, parts: BodyParts, ctx: PlaceContext): GameSave
}

const sites: BodySite[] = []
const movers = new Map<string, ManifestMover>()

export function registerBodySite(site: BodySite): void {
  sites.push(site)
}

export function registerManifestMover(type: string, mover: ManifestMover): void {
  movers.set(type, mover)
}

export function locateBody(save: GameSave, uid: string, catalog: Catalog): FoundBody | null {
  for (const site of sites) {
    const found = site.find(save, uid, catalog)
    if (found) return found
  }
  return null
}

export function moverFor(type: string): ManifestMover | null {
  return movers.get(type) ?? null
}

export function standingOf(save: GameSave, actor: string): Spot | null {
  for (const [map, list] of Object.entries(save.stand)) {
    const here = list[actor]
    if (here) return { map, at: here.at }
  }
  return null
}

export function restoreBody(save: GameSave, sealed: SealedBeing, home: SealedHome, spot: Spot): GameSave {
  const site = sites.find(entry => entry.id === home.site)
  if (!site) throw new Error('No body site for ' + home.site)
  return site.restore(save, sealed, home, spot)
}
