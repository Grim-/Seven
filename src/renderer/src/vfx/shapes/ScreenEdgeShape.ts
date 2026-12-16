import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { registerSpawnShape, VfxSpawnShapeDef, type ShapeSampleContext } from './registry'

export class ScreenEdgeShape extends VfxSpawnShapeDef {
  readonly id = 'screen_edge'
  readonly label = 'Screen Edge'
  readonly group = 'Viewport'
  readonly icon = 'PanelTop'
  readonly description = 'Spawn across a viewport edge (rain, snow, ash)'
  readonly order = 80
  readonly params: readonly ExtensionParamField[] = [
    {
      kind: 'choice',
      id: 'edge',
      label: 'Viewport Edge',
      options: [
        { value: 'top', label: 'Top' },
        { value: 'bottom', label: 'Bottom' },
        { value: 'left', label: 'Left' },
        { value: 'right', label: 'Right' }
      ],
      default: 'top'
    }
  ]
  readonly defaultParams = { edge: 'top' }

  sample({ viewportWidth, viewportHeight, shape }: ShapeSampleContext) {
    const edge = shape.edge ?? 'top'
    if (edge === 'bottom') {
      return { x: Math.random() * viewportWidth, y: viewportHeight + 12 }
    }
    if (edge === 'left') {
      return { x: -12, y: Math.random() * viewportHeight }
    }
    if (edge === 'right') {
      return { x: viewportWidth + 12, y: Math.random() * viewportHeight }
    }
    return { x: Math.random() * (viewportWidth * 1.25) - viewportWidth * 0.05, y: -16 }
  }
}

registerSpawnShape(new ScreenEdgeShape(), 'builtin')
