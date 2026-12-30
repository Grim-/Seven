import { registerCanvasTool, type ToolFix, type ToolKey, type ToolProps, type ToolSlate } from '../../../canvasEditor/toolRegistry'
import { TERRAIN_TOOLS } from '../toolFamilies'
import { CollisionPicture } from '../toolPictures'
import { MapTool, type MapToolContext } from '../MapTool'
import { BrushStatus } from '../brushes/BrushStatus'
import { BrushPaletteBody } from '../brushes/BrushPaletteBody'
import { COLLISION_BRUSH } from '../brushes/CollisionBrush'
import { CollisionSwatch } from '../brushes/CollisionSwatch'
import { findPaintMode, paintModeRegistry } from '../paintModes'
import { BRUSH_PAINT_MODE } from '../paintModes/defs/BrushPaintMode'
import { PaintLayer } from '../layers/PaintLayer'
import { useCollisionTarget } from '../layers/useCollisionTarget'
import type { PaintMode } from '../paintModes/PaintMode'
import type { ToolPaletteSection } from '../toolPalette'
import { COLLISION_TOOL_ID, collisionLayerOf, defaultCollisionBrush, type CollisionBrushOptions } from '../collisionBrush'

type Props = ToolProps<MapToolContext, CollisionBrushOptions>

/** Paints collision types over what the tiles say, with the paint modes; Shift (or erasing) gives tiles back their own. */
export class CollisionMapTool extends MapTool<CollisionBrushOptions> {
  readonly id = COLLISION_TOOL_ID
  readonly label = 'Collision'
  readonly icon = 'ShieldBan'
  readonly group = 'terrain'
  readonly family = TERRAIN_TOOLS
  readonly picture = <CollisionPicture />
  readonly mode = 'stroke' as const
  readonly shortcut = undefined
  readonly description = 'Paint collision types over the tiles’ own: walls, water anyone may cross, ground only some can. Shift-drag gives tiles back their own type.'
  readonly order = 25
  readonly optionsSlate: ToolSlate | null = { tag: 'COLLISION', storage: 'active-tool', width: 380, corner: 'top-right' }

  /** Each paint mode's key (modes installed when the tool is made). */
  readonly keys: readonly ToolKey<CollisionBrushOptions>[] = paintModeRegistry.list().flatMap((m) =>
    m.keybind ? [{ id: m.keybind.id, key: m.keybind.key, label: m.label, whileActive: true, overridesAny: m.keybind.overridesAny, opts: { mode: m.id } }] : []
  )

  get brush() {
    return COLLISION_BRUSH
  }
  readonly keeps: readonly (keyof CollisionBrushOptions)[] = ['type', 'mode', 'size', 'shape', 'falloff', 'density']

  get optionsKey(): string {
    return 'collision-brush'
  }

  notice({ ctx, opts }: Props): string | null {
    if (!findPaintMode(opts.mode)) return `Its ${opts.mode} mode is not installed`
    if (!ctx.activeTileLayer) return 'This map has no tile layer to paint collision on'
    if (!collisionLayerOf(ctx.map, ctx.activeTileLayer)) return 'The active tile layer is in no map layer, which is what holds collision'
    if (!ctx.collisionTypes.length) return 'The game has no collision types'
    return null
  }

  fix({ ctx, opts, setOpts }: Props): ToolFix | null {
    if (!findPaintMode(opts.mode)) return { label: `Use ${BRUSH_PAINT_MODE.label}`, run: () => setOpts({ mode: BRUSH_PAINT_MODE.id }) }
    if (!ctx.activeTileLayer) return { label: 'Add a tile layer', run: ctx.addTileLayer }
    return null
  }

  defaultOptions(): CollisionBrushOptions {
    return defaultCollisionBrush()
  }

  canvas(props: Props) {
    const mode = findPaintMode(props.opts.mode)
    return mode ? <CollisionPaintLayer props={props} mode={mode} /> : null
  }

  options(props: Props) {
    return <BrushPaletteBody brush={COLLISION_BRUSH} props={props} pickedRow={this.optionsSlate !== null} />
  }

  status(props: Props) {
    return <BrushStatus holding={COLLISION_BRUSH.holding(props.ctx, props.opts)} what="a collision type" />
  }

  palette(props: Props): ToolPaletteSection | null {
    const { ctx, opts, setOpts } = props
    return {
      category: { id: 'collision', label: 'Collision', icon: <CollisionPicture />, count: ctx.collisionTypes.length },
      order: 15,
      items: ctx.collisionTypes.map((t) => ({
        id: `c-${t.id}`,
        label: t.label,
        description: t.description,
        active: ctx.isActive(this.id) && opts.type === t.id,
        art: <CollisionSwatch colour={t.color} />,
        onPick: () => {
          setOpts({ type: t.id })
          ctx.pickTool(this.id)
        }
      }))
    }
  }
}

/** The Collision tool on the canvas: patches tinted by type under the brush, painted in its mode. */
function CollisionPaintLayer({ props, mode }: { props: Props; mode: PaintMode }) {
  const { target, tint } = useCollisionTarget(props)
  const layer = collisionLayerOf(props.ctx.map, props.ctx.activeTileLayer)
  return <PaintLayer props={props} brush={COLLISION_BRUSH} target={target} mode={mode} erase={false} resetOn={[layer?.id]} redrawOn={[props.opts.type, layer]} under={tint} />
}

registerCanvasTool(new CollisionMapTool())
