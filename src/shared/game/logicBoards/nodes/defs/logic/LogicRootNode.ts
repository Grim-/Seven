import { LogicNodeDef, dataOut, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult, type MapOutputSpec } from '../../../../../graphTypes'
import { entityValue } from '../../read'

export interface LogicRootBoardInput {
  key: string
  label?: string
  type: string
}

/**
 * Permanent, non-deletable entry node of every Logic Board (`isEntry = true`).
 *
 * Exposes every piece of runtime trigger/invocation context as typed output ports:
 * - `exec` (Event pulse)
 * - `triggerer` (Entity that entered/interacted/invoked — never hardcoded `@player`!)
 * - `source` (TriggerZone, prop, or caller entity)
 * - `position` (Vec2 map coordinates)
 * - `activeMap` (MapRef of the live map where the board fired)
 * - `world` (World ID)
 * - `signal` (World Signal name, when triggered by a signal)
 * Plus any custom board `[inputs]` as dynamic typed output ports.
 */
export class LogicRootNode extends LogicNodeDef {
  readonly id = 'logic_root'
  readonly label = 'On Trigger'
  readonly groupId = 'logic'
  readonly subgroupId = 'entry'
  readonly badge = 'ENTRY'
  readonly icon = 'Play'
  readonly tone = 'alert' as const
  readonly description =
    'Permanent starting point of every Logic Board. Outputs whoever triggered it, the trigger object, map coordinates, current map, world, signal, and custom board inputs.'
  readonly isEntry = true
  readonly order = 1

  readonly outputs: readonly MapOutputSpec[] = [
    execOut('exec', 'When Triggered', 'Fires when this Logic Board is triggered or called'),
    dataOut('triggerer', 'Triggered By', 'entity', 'Whoever or whatever set this off (player, NPC, creature, or object)'),
    dataOut('source', 'Trigger Object', 'entity', 'The trigger zone, door, or object that ran this board'),
    dataOut('position', 'Position', 'vec2', 'The tile where this happened'),
    dataOut('activeMap', 'Current Map', 'mapRef', 'The map this was triggered on, else the World’s main map'),
    dataOut('world', 'World', 'world', 'The world this board is running in'),
    dataOut('signal', 'Signal', 'signal', 'The world signal that set this board off, if one did'),
    dataOut('payload', 'Payload', 'string', 'The text that signal came with, if any')
  ]

  outputsFor(params: Record<string, unknown>): readonly MapOutputSpec[] {
    const raw = params.boardInputs
    if (!Array.isArray(raw)) return []
    const extra: MapOutputSpec[] = []
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue
      const rec = item as Partial<LogicRootBoardInput>
      const key = typeof rec.key === 'string' ? rec.key.trim() : ''
      const type = typeof rec.type === 'string' && rec.type.trim() ? rec.type.trim() : 'string'
      if (!key) continue
      extra.push(dataOut(`in:${key}`, rec.label?.trim() || key, type, `Board input "${key}"`))
    }
    return extra
  }

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const { env } = io
    const out: GraphNodeResult = {
      triggerer: { position: env.position, ...entityValue(io, env.triggererId) },
      source: { position: env.position, ...entityValue(io, env.sourceId) },
      position: numberValue('vec2', [env.position[0], env.position[1]]),
      activeMap: { kind: 'ref', refType: 'mapRef', id: env.activeMapRef },
      world: { kind: 'ref', refType: 'world', id: env.worldId },
      signal: { kind: 'ref', refType: 'signal', id: env.signal },
      payload: { kind: 'string', value: env.payload }
    }
    for (const [k, v] of Object.entries(env.boardInputs)) {
      out[`in:${k}`] = v
    }
    return out
  }

  execute(io: LogicNodeIO): void {
    const out = this.evaluateData(io)
    const by = out.triggerer?.kind === 'entity' ? out.triggerer.name || out.triggerer.id : ''
    io.note(`Triggered by ${by || '(none)'} on ${io.env.activeMapRef || '(no map)'}`, 'pass')
    io.fire('exec', out)
  }
}

registerLogicNode(new LogicRootNode(), 'builtin')
