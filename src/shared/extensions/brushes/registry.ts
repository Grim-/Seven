import { ExtensionRegistry } from '../registry'
import type { BrushShapeDef } from './types'

export const brushShapeRegistry = new ExtensionRegistry<BrushShapeDef>('brushShapes')

export function registerBrushShape(shape: BrushShapeDef, ownerId?: string | null): () => void {
  return brushShapeRegistry.register(shape, ownerId ?? null)
}

export function brushShapeOf(id: string): BrushShapeDef | undefined {
  return brushShapeRegistry.get(id) ?? brushShapeRegistry.list()[0]
}

export function listBrushShapes(): readonly BrushShapeDef[] {
  return brushShapeRegistry.list()
}
