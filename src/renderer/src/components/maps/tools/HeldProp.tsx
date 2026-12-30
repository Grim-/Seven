import { objectLayerFrom, type ObjectTemplate } from '@shared/game/mapObjects'
import { DEFAULT_PIVOT, type SpritePivot } from '@shared/spriteAtlas'
import { PictureBox } from '../layers/PictureBox'

const AT_POINTER = { x: 0, y: 0 }

/** A prop held by a placing tool: drawn centered on its pivot `(0, 0)` exactly as it will be placed (size, scale, turn, flip). */
export function HeldProp({
  prop,
  scale = 1,
  rotation = 0,
  flip = false,
  pivot = DEFAULT_PIVOT
}: {
  prop: ObjectTemplate
  scale?: number
  rotation?: number
  flip?: boolean
  pivot?: SpritePivot
}) {
  const dx = -Math.round(pivot.x * prop.size.w * scale)
  const dy = -Math.round(pivot.y * prop.size.h * scale)
  return (
    <div style={{ transform: `translate(${dx}px, ${dy}px)` }}>
      <PictureBox
        layer={{ ...objectLayerFrom(prop, AT_POINTER), scale, rotation, ...(flip ? { flip } : {}) }}
        editing={false}
        selected={false}
        hit={false}
      />
    </div>
  )
}
