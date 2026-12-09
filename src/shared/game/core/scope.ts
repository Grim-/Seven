import type { Component } from './Component'
import type { GameEntity } from './GameEntity'

export interface ScopeLayer {
  key: string
  name: string
  comps: Component[]
}

export interface ScopeInteraction {
  actor?: GameEntity
  target?: GameEntity
  verb?: string
}

export interface ConditionScope {
  time?: number
  world?: string
  map?: string
  region?: ScopeLayer
  place?: ScopeLayer
  presence?: string
  knows?: string[]
  interaction?: ScopeInteraction
  trigger?: string
}

export function layerHas(layer: ScopeLayer | undefined, type: string): boolean {
  return Boolean(layer && type && layer.comps.some((c) => c.type === type))
}
