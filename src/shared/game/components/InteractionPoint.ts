import type { Point } from '../../shapes'
import { Component } from '../core/Component'
import { registerComponent, type ComponentDef } from '../core/registry'
import type { Verb } from '../core/verbs'

export class InteractionPoint extends Component {
  static readonly type = 'interactionPoint'
  static readonly AUTHORING = 'interactionPoints' as const
  static readonly LABEL = 'Interaction point'
  static readonly ICON = 'Crosshair'
  static readonly DESCRIPTION = 'Offset from the centre in map pixels. Add one per interaction or leave the action blank for the default.'
  static readonly PARAMS = {
    action: { kind: 'text' as const, default: '', description: 'Interaction key, or blank for all actions without an override.' },
    x: { kind: 'number' as const, default: 0, description: 'Map pixels from centre. Positive goes right.' },
    y: { kind: 'number' as const, default: 0, description: 'Map pixels from centre. Positive goes down.' }
  }
  canApply(host: Component | import('../core/GameEntity').GameEntity): true | string {
    return host instanceof Component ? 'Add interaction points to the entity alongside its actions.' : true
  }
}
registerComponent(InteractionPoint)

export type InteractionKey = string | Pick<Verb, 'id' | 'key'>

type Source = { type: string; params?: unknown }
export function interactionDefs(sources: readonly Source[] = []): ComponentDef[] {
  return sources.filter(s => s.type === InteractionPoint.type).map(s => ({
    type: InteractionPoint.type, ...((s.params ?? s) as Record<string, unknown>)
  }))
}

export function interactionPoint(center: Point, sources: readonly Source[] = [], action: InteractionKey = ''): Point {
  const points = interactionDefs(sources).reverse()
  const id = typeof action === 'string' ? action : action.id
  const key = typeof action === 'string' ? action : action.key || id
  const offset = points.find(p => p.action === key) ?? points.find(p => p.action === id) ?? points.find(p => !p.action)
  return offset ? { x: center.x + Number(offset.x ?? 0), y: center.y + Number(offset.y ?? 0) } : center
}
