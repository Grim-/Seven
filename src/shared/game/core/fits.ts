import type { Catalog } from './catalog'
import { GameEntity } from './GameEntity'
import { componentTypes, createComponent, type ComponentClass } from './registry'

export const ENTITY_HOST = 'entity'

const NO_CATALOG: Catalog = {
  stat: () => null,
  stats: () => [],
  damageType: () => null,
  collisionType: () => null,
  collisionTypes: () => [],
  terrainType: () => null,
  terrainTypes: () => [],
  formula: () => null,
  ruleset: () => null,
  time: () => null,
  times: () => [],
  check: () => null,
  checks: () => [],
  slot: () => null,
  slots: () => [],
  template: () => null,
  entity: () => null
}

export interface ComponentFit {
  Class: ComponentClass
  fits: true | string
}

export function componentFits(host: string): ComponentFit[] {
  const made = host === ENTITY_HOST ? new GameEntity('fit', { kind: ENTITY_HOST, id: 'fit' }, 'fit', NO_CATALOG) : createComponent({ type: host })
  if (!made) return []
  return componentTypes().map((Class) => {
    const piece = new Class({})
    const fits = piece.canApply(made)
    return { Class, fits: fits === true && !(made instanceof GameEntity) && !made.takesPiece(piece) ? `not for ${host}` : fits }
  })
}

export function componentsFor(host: string): ComponentClass[] {
  return componentFits(host)
    .filter((f) => f.fits === true)
    .map((f) => f.Class)
}
