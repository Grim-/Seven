import { LogicNodeDef, dataOut, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult, type MapOutputSpec } from '../../../../../graphTypes'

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
  readonly badge = 'ROOT'
  readonly icon = 'Play'
  readonly tone = 'alert' as const
  readonly description =
    'Permanent entry point of every Logic Board. Outputs the triggering entity, source, map position, active map, world, signal, and custom board inputs.'
  readonly isEntry = true
  readonly order = 1

  readonly outputs: readonly MapOutputSpec[] = [
    execOut('exec', 'Exec', 'Fires when this Logic Board is triggered or invoked'),
    dataOut('triggerer', 'Triggerer', 'entity', 'Whoever or whatever triggered this board (NPC, creature, player, or prop)'),
    dataOut('source', 'Source', 'entity', 'The TriggerZone, interactive prop, or caller that fired this board'),
    dataOut('position', 'Position', 'vec2', 'Exact map coordinates where the event occurred'),
    dataOut('activeMap', 'Active Map', 'mapRef', 'The live map this Logic Board fired on'),
    dataOut('world', 'World', 'world', 'The running World ID'),
    dataOut('signal', 'Signal', 'signal', 'The World Signal that invoked this board, if one did')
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
    const info = env.triggererId ? env.services.getEntityInfo(env.triggererId) : null
    const out: GraphNodeResult = {
      triggerer: {
        kind: 'entity',
        id: env.triggererId,
        position: info?.position ?? env.position,
        hp: info?.hp,
        maxHp: info?.maxHp,
        name: info?.name
      },
      source: {
        kind: 'entity',
        id: env.sourceId,
        position: env.position
      },
      position: numberValue('vec2', [env.position[0], env.position[1]]),
      activeMap: { kind: 'ref', refType: 'mapRef', id: env.activeMapRef },
      world: { kind: 'ref', refType: 'world', id: env.worldId },
      signal: { kind: 'ref', refType: 'signal', id: env.signal }
    }
    for (const [k, v] of Object.entries(env.boardInputs)) {
      out[`in:${k}`] = v
    }
    return out
  }

  execute(io: LogicNodeIO): void {
    io.note(`Triggered by ${io.env.triggererId || '(none)'} on ${io.env.activeMapRef || '(no map)'}`, 'pass')
    io.fire('exec', this.evaluateData(io))
  }
}

registerLogicNode(new LogicRootNode(), 'builtin')
