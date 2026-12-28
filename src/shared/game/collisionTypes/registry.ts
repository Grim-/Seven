import { ExtensionRegistry, type RegisteredExtension } from '../../extensions/registry'
import type { ConditionDef } from '../core/conditions'

/** How a patch of ground lets movement through: on foot, only when its conditions hold, or never. */
export type CollisionPassage = 'passable' | 'conditional' | 'never'

/** A collision type (passable, only when allowed, impassable…): what a patch of ground is to movement, and what walking on it does. */
export interface CollisionTypeDef extends RegisteredExtension {
  readonly id: string
  readonly label: string
  readonly description?: string
  readonly passage: CollisionPassage
  /** How its patches show on the map while painting collision (`#rrggbb`). */
  readonly color: string
  readonly blocksSight: boolean
  /** For `conditional`: the one moving crosses when all of these hold; empty means no one does. */
  readonly crossWhen: ConditionDef[]
  readonly moveCost: number
  /** Storyboards run on stepping onto and off the patch. */
  readonly onEnter: string
  readonly onLeave: string
  readonly order?: number
}

export const collisionTypeRegistry = new ExtensionRegistry<CollisionTypeDef>('collisionTypes')

export function registerCollisionType(def: CollisionTypeDef, ownerId?: string | null): () => void {
  return collisionTypeRegistry.register(def, ownerId ?? null)
}

export function collisionTypeOf(id: string): CollisionTypeDef | null {
  return collisionTypeRegistry.get(id) ?? null
}

export function listCollisionTypes(): readonly CollisionTypeDef[] {
  return collisionTypeRegistry.list()
}
