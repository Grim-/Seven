import type { SkinColour, TypeRole } from '../roles'

export interface SkinSurfaceDef {
  id: string
  label: string
  group: string
  /** Semantic colour roles directly visible on this surface. */
  colours?: SkinColour[]
  /** Typography roles directly rendered on this surface. */
  textRoles?: TypeRole[]
  /** Whether this surface draws the global --frame-image / --frame-outset panel frame. */
  usesFrame?: boolean
  /** Whether this surface uses --panel-blur / --solidity. */
  usesBlur?: boolean
  /** [backgroundRole, foregroundRole] for live WCAG readability feedback. */
  contrastPair?: [SkinColour, SkinColour]
}

const surfaces = new Map<string, SkinSurfaceDef>()

export function registerSurface(def: SkinSurfaceDef): void {
  surfaces.set(def.id, def)
}

export function skinSurfaces(): SkinSurfaceDef[] {
  return [...surfaces.values()]
}

export function skinSurfaceDef(id: string): SkinSurfaceDef | undefined {
  return surfaces.get(id)
}

export function isSkinSurface(id: string): boolean {
  return surfaces.has(id)
}
