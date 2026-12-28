import type { Act, ComponentDef, EntityRecord, PerformResult } from './core'

/** A map object tried out away from any world: built the way Play spawns it, then changed only by what was tried on it. */
export interface ObjectPreviewRequest {
  name: string
  comps: ComponentDef[]
  description?: string
  image?: string
  /** The scratch copy to go on from; none starts fresh from `comps`. */
  record?: EntityRecord | null
  /** A verb to try, as the actor. */
  verb?: string
  /** Who tries it: a character sheet; none is nobody in particular. */
  actorSheet?: string | null
}

export interface ObjectPreview {
  record: EntityRecord
  /** What its agent would be told, when it has a Mind. */
  whatYouAre: string | null
  acts: Act[]
  tried: (PerformResult & { flags: Record<string, boolean> }) | null
}
