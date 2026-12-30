import { registerCanvasTool, type ToolProps, type ToolSlate } from '../../../canvasEditor/toolRegistry'
import { TrimMapLayer } from '../layers/TrimMapLayer'
import { MapTool, type MapToolContext } from '../MapTool'
import { TrimMapPicture } from '../toolPictures'
import { TRIM_TOOL, TrimBar, type TrimOptions } from '../trimMap'

type Props = ToolProps<MapToolContext, TrimOptions>

/** Cuts the map back to a dragged box or to what is there, after showing what goes with it. */
export class TrimMapTool extends MapTool<TrimOptions> {
  readonly id = TRIM_TOOL
  readonly label = 'Trim map'
  readonly icon = 'Crop'
  readonly description = 'Cut the map back to a dragged box, or to the smallest box holding everything on it.'
  readonly group = 'cells'
  readonly picture = (<TrimMapPicture />)
  readonly mode = 'armed' as const
  readonly shortcut = undefined
  readonly order = 74
  // Its own Slate: what a dragged box would take, and Apply, stay in view while the canvas is used.
  readonly optionsSlate: ToolSlate = { tag: 'TRIM', storage: 'active-tool', width: 320, corner: 'top-right' }

  defaultOptions(): TrimOptions {
    return { proposal: null }
  }

  canvas({ ctx, opts, setOpts }: Props) {
    return <TrimMapLayer host={ctx} opts={opts} setOpts={setOpts} />
  }

  options({ ctx, opts, setOpts }: Props) {
    return <TrimBar host={ctx} opts={opts} setOpts={setOpts} />
  }

  status(): string {
    return 'Drag over the part of the map to keep'
  }
}

registerCanvasTool(new TrimMapTool())
