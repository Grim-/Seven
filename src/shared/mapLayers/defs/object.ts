import { cleanInteractionPoints, cleanComponents } from '../../game/core/params'
import { cleanCollision, cleanCollisionBox, cleanStateRules, str, type ObjectLayerData } from '../../maps'
import { cleanPicture, pictureBounds } from '../picture'
import { registerMapLayerType } from '../registry'

registerMapLayerType<ObjectLayerData>({
  kind: 'object',
  ground: false,
  clean(v, base) {
    if (!str(v.image)) return null
    return {
      ...base,
      kind: 'object',
      ...cleanPicture(v),
      collision: cleanCollision(v.collision),
      collisionBox: cleanCollisionBox(v.collisionBox),
      states: cleanStateRules(v.states),
      interactionPoints: cleanInteractionPoints(v.interactionPoints),
      comps: cleanComponents(v.comps),
      ...(Array.isArray(v.crew) && v.crew.length ? { crew: v.crew.map((c) => str(c)) } : {}),
      ...(str(v.owner) ? { owner: str(v.owner) } : {}),
      ...(str(v.description) ? { description: str(v.description) } : {})
    }
  },
  bounds: (layer) => pictureBounds(layer),
  pictures: (layer) => [layer.image],
  trimmed: (layer) => layer
})
