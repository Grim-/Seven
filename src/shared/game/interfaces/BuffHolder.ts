import type { Component } from '../core/Component'
import type { GameEntity } from '../core/GameEntity'
import type { ComponentDef } from '../core/registry'
import { hasMethods } from './hasMethods'

/** Takes on buffs and ends them. */
export interface BuffHolder {
  apply(def: ComponentDef, source: GameEntity | null, key?: string | null): Component | null
  removeBuff(buff: Component): void
}

export const isBuffHolder = <T>(value: T): value is T & BuffHolder => hasMethods(value, 'apply', 'removeBuff')
