import type { LibraryChoice } from '../../../canvasEditor/PictureGrid'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import type { MapStudioToolContext } from '../MapStudioTool'
import { BRUSH_MAX_SIZE } from '../terrainBrush'
import { COLLISION_TOOL_ID, collisionLayerOf, type CollisionBrushOptions } from '../collisionBrush'
import type { PaintModeHost } from '../paintModes/PaintTarget'
import { PaintBrushSettings } from './PaintBrushSettings'
import { MapBrush, sizeAdjust, type BrushAdjust, type BrushMixEntry } from './MapBrush'
import { CollisionSwatch } from './CollisionSwatch'

type Props = ToolProps<MapStudioToolContext, CollisionBrushOptions>
const COLLISION_MODE_HOST: PaintModeHost = {}

/** Paints collision types over the tiles' own: one type at a time, with the brush's mode and shape. */
export class CollisionBrush extends MapBrush<MapStudioToolContext, CollisionBrushOptions> {
  readonly id = 'collision'

  choices(ctx: MapStudioToolContext): LibraryChoice[] {
    return ctx.collisionTypes.map((t) => ({
      value: t.id,
      label: t.label,
      group: 'Collision types',
      hint: t.description,
      picture: <CollisionSwatch colour={t.color} />
    }))
  }

  mix(opts: CollisionBrushOptions): readonly BrushMixEntry[] {
    return opts.type === null ? [] : [{ value: opts.type, share: 1 }]
  }

  withMix(_ctx: MapStudioToolContext, _opts: CollisionBrushOptions, mix: readonly BrushMixEntry[]): Partial<CollisionBrushOptions> {
    return { type: mix[0]?.value ?? null }
  }

  has(ctx: MapStudioToolContext, value: string): boolean {
    return ctx.collisionTypes.some((t) => t.id === value)
  }

  adjusts(): readonly BrushAdjust<CollisionBrushOptions>[] {
    return [sizeAdjust<CollisionBrushOptions>(BRUSH_MAX_SIZE)]
  }

  settings(props: Props) {
    const hasLayer = Boolean(collisionLayerOf(props.ctx.map, props.ctx.activeTileLayer))
    return <PaintBrushSettings toolId={COLLISION_TOOL_ID} target={hasLayer ? COLLISION_MODE_HOST : null} opts={props.opts} setOpts={props.setOpts} />
  }
}

export const COLLISION_BRUSH = new CollisionBrush()
