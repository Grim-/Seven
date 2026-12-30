import { cleanPropertyOverrides, mergePropertyOverrides, type PropertyOverrides } from '../../../graphTypes'
import { registerComponent, type ComponentDef } from '../../core'
import { cleanStoryboard, isLogicBoard, type Storyboard } from '../../storyboards'
import type { TriggerDef, TriggerFires, TriggerTarget } from '../../triggers'
import type { ActionEvent } from '../Action'
import { WorldPiece } from './WorldPiece'

/**
 * Spatial trigger zone attached directly to a Map Object template or placed Map Object instance.
 * Moves, copies, and deletes with the object; defaults to the object's footprint (expanded by `padding`),
 * and can directly run a Logic Board or Storyboard (with typed exposed-property overrides or an inline one-off board)
 * and/or emit a named signal (e.g. `TrapTriggered`).
 */
export class TriggerZone extends WorldPiece {
  static readonly type: string = 'world.triggerZone'
  static readonly LABEL: string = 'Trigger Zone'
  static readonly DESCRIPTION: string =
    'Attaches a spatial trigger zone directly to this object (enters, exits, or interacts) that runs a Logic Board / Storyboard with custom property overrides and/or emits a signal.'
  static readonly PARAMS = {
    ...WorldPiece.PARAMS_BASE,
    fires: {
      kind: 'choice' as const,
      label: 'when',
      default: 'enter',
      choices: ['enter', 'exit', 'interact'],
      description: 'Whether this zone fires on stepping in, stepping out, or interacting.'
    },
    once: {
      kind: 'flag' as const,
      label: 'fire once',
      default: false,
      description: 'Only fire once per save.'
    },
    padding: {
      kind: 'number' as const,
      label: 'area padding (px)',
      default: 0,
      min: -64,
      max: 256,
      step: 4,
      description: 'Expands (or shrinks) the trigger area around the object footprint in pixels.'
    },
    storyboardId: {
      kind: 'storedAction' as const,
      label: 'board',
      default: '',
      description: 'Logic Board or Storyboard to run directly (with custom exposed-property overrides).'
    },
    propertyOverrides: {
      kind: 'boardInputs' as const,
      default: {},
      editedWith: 'storyboardId',
      description: 'Custom overrides for the board’s exposed properties.'
    },
    graph: {
      kind: 'inlineBoard' as const,
      default: null,
      editedWith: 'storyboardId',
      description: 'Optional private one-off board owned only by this object.'
    },
    signal: {
      kind: 'signal' as const,
      label: 'also emit signal',
      default: '',
      description: 'Optional signal name to broadcast (e.g. TrapTriggered) so other boards can also react.'
    }
  }
  static readonly SENTENCE: string = 'Trigger zone ({fires}) → {storyboardId}'
  static readonly ICON: string = 'Zap'

  get fires(): TriggerFires {
    const f = this.params.fires
    return f === 'exit' || f === 'interact' ? f : 'enter'
  }

  get once(): boolean {
    return this.params.once === true
  }

  get padding(): number {
    const n = Number(this.params.padding ?? 0)
    return Number.isFinite(n) ? n : 0
  }

  get storyboardId(): string {
    return String(this.params.storyboardId ?? '').trim()
  }

  get propertyOverrides(): PropertyOverrides | undefined {
    return cleanPropertyOverrides(this.params.propertyOverrides)
  }

  get signal(): string {
    return String(this.params.signal ?? '').trim()
  }

  get graph(): Storyboard | null {
    const g = this.params.graph
    return g && typeof g === 'object' ? (g as Storyboard) : null
  }

  handle(event: ActionEvent): void {
    if (!this.storyboardId && !this.graph && !this.signal) return
    if (this.storyboardId || this.graph) {
      this.send(event, 'open_storyboard', {
        storyboardId: this.storyboardId,
        propertyOverrides: this.propertyOverrides ?? null,
        graph: this.graph
      })
    }
    if (this.signal) {
      this.report(event, { signal: this.signal }, `Emitted ${this.signal}.`)
    }
    this.next(event)
  }
}

registerComponent(TriggerZone)

export interface ObjectTriggerSource {
  id: string
  name: string
  x: number
  y: number
  w: number
  h: number
  comps?: readonly ComponentDef[]
  templateComps?: readonly ComponentDef[]
}

/**
 * Synthesizes live `TriggerDef[]` from placed Map Objects that carry a `world.triggerZone` ECS component.
 * Automatically cascades `template propertyOverrides` → `placed instance propertyOverrides` → `board default`.
 */
export function objectAttachedTriggers(
  objects: readonly ObjectTriggerSource[],
  worldId = ''
): TriggerDef[] {
  const out: TriggerDef[] = []
  for (const obj of objects) {
    const instComps = (obj.comps ?? []).filter((c) => c.type === TriggerZone.type)
    const tmplComps = (obj.templateComps ?? []).filter((c) => c.type === TriggerZone.type)
    const count = Math.max(instComps.length, tmplComps.length)
    for (let i = 0; i < count; i++) {
      const tmpl: Record<string, unknown> = (tmplComps[i]?.params as Record<string, unknown> | undefined) ?? {}
      const inst: Record<string, unknown> = (instComps[i]?.params as Record<string, unknown> | undefined) ?? {}
      const merged: Record<string, unknown> = { ...tmpl, ...inst }
      const fires: TriggerFires = merged.fires === 'exit' || merged.fires === 'interact' ? merged.fires : 'enter'
      const once = merged.once === true
      const pad = Number.isFinite(Number(merged.padding)) ? Number(merged.padding) : 0
      const storyboardId = typeof merged.storyboardId === 'string' ? merged.storyboardId.trim() : ''
      const rawGraph = merged.graph && typeof merged.graph === 'object' ? merged.graph : null
      const inlineBoard = rawGraph ? (cleanStoryboard(rawGraph, worldId, `obj_tz_${obj.id}_${i}`) ?? undefined) : undefined
      const signal = typeof merged.signal === 'string' ? merged.signal.trim() : ''
      const propertyOverrides = mergePropertyOverrides(
        cleanPropertyOverrides(tmpl.propertyOverrides),
        cleanPropertyOverrides(inst.propertyOverrides)
      )

      const targets: TriggerTarget[] = []
      if (inlineBoard || storyboardId) {
        targets.push({
          id: `${obj.id}_tz_board_${i}`,
          kind: 'board',
          boardId: inlineBoard ? inlineBoard.id : storyboardId,
          boardKind: inlineBoard ? (isLogicBoard(inlineBoard) ? 'logic' : 'storyboard') : 'logic',
          ...(propertyOverrides ? { propertyOverrides } : {}),
          ...(inlineBoard ? { inlineBoard } : {})
        })
      }
      if (signal) {
        targets.push({
          id: `${obj.id}_tz_sig_${i}`,
          kind: 'signal',
          signal
        })
      }
      if (targets.length === 0) continue

      out.push({
        id: `obj_tz:${obj.id}:${i}`,
        object: obj.id,
        name: obj.name || 'Object Trigger',
        shape: {
          kind: 'box',
          x: Math.round(obj.x - pad),
          y: Math.round(obj.y - pad),
          w: Math.max(8, Math.round(obj.w + pad * 2)),
          h: Math.max(8, Math.round(obj.h + pad * 2))
        },
        fires,
        once,
        conditions: [],
        targets
      })
    }
  }
  return out
}
