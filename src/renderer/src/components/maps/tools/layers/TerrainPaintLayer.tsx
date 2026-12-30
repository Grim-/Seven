import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import type { MapStudioToolContext } from '../MapStudioTool'
import { TERRAIN_BRUSH } from '../brushes/TerrainBrush'
import type { PaintMode } from '../paintModes/PaintMode'
import type { TerrainBrushOptions } from '../terrainBrush'
import { PaintLayer } from './PaintLayer'
import { useTerrainTarget } from './useTerrainTarget'

/** Paint and Erase on the canvas: the terrain brush painting the active tile layer. */
export function TerrainPaintLayer({ props, mode, erase }: { props: ToolProps<MapStudioToolContext, TerrainBrushOptions>; mode: PaintMode; erase: boolean }) {
  const target = useTerrainTarget(props)
  const { opts } = props
  return (
    <PaintLayer
      props={props}
      brush={TERRAIN_BRUSH}
      target={target}
      mode={mode}
      erase={erase}
      resetOn={[props.ctx.activeTileLayer?.id, opts.stamp]}
      redrawOn={[opts.gid, opts.mix, opts.wang, opts.collar, props.ctx.activeTileLayer?.chunks]}
    />
  )
}
