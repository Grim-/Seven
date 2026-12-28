import { propertyTypes, valueNodeFor, type GraphNodeSpec } from '@shared/graphTypes'
import type { PictureChoice } from '../canvasEditor/PictureGrid'
import { NamedIcon } from '../ui/NamedIcon'
import { TONE_COLOR } from './portTones'
import { toneOf } from './useGraphDocEditor'

/** A type's colour: the tone its ports and wires are drawn in. */
export const typeColor = (type: string) => TONE_COLOR[toneOf({ type })]

/** The types a board's graph properties can be, as pictures: each its Value node's icon in its type's colour. */
export function propertyTypeChoices(defs: readonly GraphNodeSpec[]): PictureChoice[] {
  return propertyTypes(defs).map((t) => {
    const node = valueNodeFor(defs, t.id)
    return {
      value: t.id,
      label: t.label,
      hint: node?.description,
      picture: <NamedIcon name={node?.icon ?? 'Circle'} style={{ color: typeColor(t.id) }} />
    }
  })
}
