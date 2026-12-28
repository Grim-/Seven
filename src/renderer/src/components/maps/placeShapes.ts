import { shapeBounds, type Shape, type ShapeForm } from '@shared/shapes'
import { placeName, type WorldEntity } from '@shared/world'

export { placeName }

const areaOf = (form: ShapeForm): number => {
  const b = shapeBounds(form)
  return b.w * b.h
}

export function placeShapes(shapes: Record<string, ShapeForm>, places: Record<string, WorldEntity>): Shape[] {
  return Object.entries(shapes)
    .sort((a, b) => areaOf(b[1]) - areaOf(a[1]))
    .map(([key, form]) => ({ id: key, label: placeName(places, key), form }))
}

