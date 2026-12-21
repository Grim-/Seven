import { registerVfxNode, type VfxNodeIO } from '../../../extensions/vfx/nodes'
import type { GraphNodeResult, MapOutputSpec } from '../../../graphTypes'
import type { VfxPrefab } from '../../types'
import { EventOutPort } from '../../ports'
import type { ChoiceField, ConfigField } from '../../graph/fields'
import { VfxConfigNode } from '../configNode'

type Config = Record<string, unknown>

export const VFX_ROOT_NODE_ID = 'root'

export const VFX_ROOT_BUILTIN_EVENTS = [
  { id: 'start', label: 'Start', hint: 'Fires when the effect begins playing' },
  { id: 'stop', label: 'Stop', hint: 'Fires when the effect is asked to stop' },
  { id: 'impact', label: 'Impact', hint: 'Fires when a projectile arrives at its target' },
  { id: 'travel', label: 'Travel', hint: 'Fires while a projectile is in flight' }
] as const

const EVENT_NAME_RE = /^[a-zA-Z0-9_.:-]{1,48}$/
const BUILTIN_SET = new Set<string>(VFX_ROOT_BUILTIN_EVENTS.map((e) => e.id))

/** Parses custom event names from either a comma/space-separated string or string[]. */
export function parseCustomEventNames(raw: unknown): string[] {
  const list = Array.isArray(raw)
    ? raw.map((x) => String(x ?? '').trim())
    : typeof raw === 'string'
      ? raw.split(/[\s,]+/).map((s) => s.trim())
      : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const name of list) {
    if (!name || BUILTIN_SET.has(name) || !EVENT_NAME_RE.test(name) || seen.has(name)) continue
    seen.add(name)
    out.push(name)
  }
  return out
}

const CUSTOM_EVENTS_FIELD: ChoiceField = {
  field: {
    kind: 'text',
    id: 'events',
    label: 'Custom Events',
    default: '',
    placeholder: 'onHit, onCrit',
    hint: 'Comma-separated gameplay event names that add extra output ports on Root'
  },
  key: 'events'
}

/**
 * Permanent entry node of every VFX graph.
 * Has one job: fires event output ports when events arrive at the running effect.
 */
export class VfxRootNode extends VfxConfigNode {
  readonly id = 'vfx_root'
  readonly label = 'VFX Root'
  readonly group = 'Events & Flow'
  readonly icon = 'Play'
  readonly tone = 'alert' as const
  readonly description = 'Entry point: fires event outputs when the effect starts, stops, impacts, or receives custom events'
  readonly isEntry = true
  readonly order = 1
  readonly outputs: readonly MapOutputSpec[] = VFX_ROOT_BUILTIN_EVENTS.map((e) => new EventOutPort(e.id, e.label, e.hint))
  readonly fields: readonly ConfigField[] = []

  get choices(): readonly ChoiceField[] {
    return [CUSTOM_EVENTS_FIELD]
  }

  outputsFor(params: Record<string, unknown>): readonly MapOutputSpec[] {
    return parseCustomEventNames(params.events).map((name) => new EventOutPort(name, name, `Fires when "${name}" is dispatched`))
  }

  summarize(params: Record<string, unknown>): string {
    const custom = parseCustomEventNames(params.events)
    return custom.length ? `+${custom.length} event${custom.length === 1 ? '' : 's'}` : 'Events'
  }

  outputsOf(io: VfxNodeIO): GraphNodeResult {
    const out: GraphNodeResult = {}
    for (const e of VFX_ROOT_BUILTIN_EVENTS) {
      out[e.id] = { kind: 'trigger', trigger: { event: e.id } }
    }
    for (const name of parseCustomEventNames(io.param('events'))) {
      out[name] = { kind: 'trigger', trigger: { event: name } }
    }
    return out
  }

  addTo(prefab: VfxPrefab, config: Readonly<Config>): void {
    const custom = parseCustomEventNames(config.events)
    if (custom.length) prefab.events = [...new Set([...(prefab.events ?? []), ...custom])]
  }
}

registerVfxNode(new VfxRootNode(), 'builtin')
