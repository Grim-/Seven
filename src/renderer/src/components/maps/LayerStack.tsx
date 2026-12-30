import { useMemo } from 'react'
import { checkConditionGating, showsAt, type ConditionGating, type MapLayer, type MapSpace } from '@shared/maps'
import { useViewZoom } from '../space/viewZoom'
import { OffsetViewArea } from '../space/OffsetViewArea'
import { layerTypeOf, type LayerType } from './layerTypes'
import './layers'

interface Props {
  map: MapSpace
  layers?: MapLayer[]
  gating?: Record<string, ConditionGating>
  propGating?: Record<string, ConditionGating>
  flags?: Record<string, string | number | boolean>
}

interface ResolvedLayer {
  type: LayerType
  layer: MapLayer
}

export function LayerStack({ map, layers = map.layers, gating, propGating, flags }: Props) {
  const zoom = useViewZoom()
  const resolved = useMemo<ResolvedLayer[]>(() => {
    const resolveCtx = { propGating, flags }
    const out: ResolvedLayer[] = []
    for (const l of layers) {
      if (!l.visible || !showsAt(l, zoom)) continue
      if (!checkConditionGating(gating?.[l.id], flags)) continue
      const type = layerTypeOf(l)
      if (!type) continue
      const effective = type.resolve ? type.resolve(l, resolveCtx) : l
      if (!effective) continue
      out.push({ type, layer: effective })
    }
    return out
  }, [layers, zoom, gating, propGating, flags])

  return (
    <>
      {resolved.map(({ type, layer }) => {
        const Component = type.Layer
        return (
          <div
            key={layer.id}
            className="pointer-events-none absolute left-0 top-0"
            style={{
              transform: `translate(${layer.offset.x}px, ${layer.offset.y}px)`,
              opacity: typeof layer.opacity === 'number' && layer.opacity > 0 ? layer.opacity : 1
            }}
          >
            <OffsetViewArea offset={layer.offset}>
              <Component layer={layer} map={map} />
            </OffsetViewArea>
          </div>
        )
      })}
    </>
  )
}
