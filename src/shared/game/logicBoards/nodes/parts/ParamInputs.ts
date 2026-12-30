import { dataIn, type LogicNodeIO } from '../../../../extensions/logicBoards/nodes'
import { graphTypeRegistry, type MapInputSpec } from '../../../../graphTypes'
import { paramKind, paramLabel, paramNames, type ParamPort, type ParamSchema, type ParamSpec } from '../../../core'

const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/** The port a param is wired and set through; null when no wire can carry it, so it is set on the node in its own editor. */
function portOf(spec: ParamSpec): ParamPort | null {
  const own = paramKind(spec.kind)?.port?.(spec)
  if (own) return own
  const named = paramNames(spec)
  const type = named && graphTypeRegistry.list().find((t) => t.names === named)
  return type ? { type: type.id } : null
}

function inputOf(key: string, spec: ParamSpec): MapInputSpec {
  const port = portOf(spec)
  const type = port?.type ?? 'setting'
  const start = spec.default === '' || spec.default === undefined ? null : graphTypeRegistry.get(type)?.inline?.(spec.default)
  return dataIn(key, sentence(paramLabel(key, spec)), type, {
    optional: true,
    hint: spec.description,
    ...(start ? { default: start } : {}),
    ...(port?.choices ? { choices: port.choices } : {}),
    ...(port?.span ? { span: port.span } : {}),
    ...(port && !port.ownEditor ? {} : { setting: spec })
  })
}

/** The settings of a game piece or condition as inputs of a node, each typed by its param kind, and read back as that piece stores them. */
export class ParamInputs {
  constructor(private readonly schema: ParamSchema) {}

  /** Looked up as they are asked for: a param's port type may come from a definition type registered later. */
  inputs(): MapInputSpec[] {
    return Object.entries(this.schema).map(([key, spec]) => inputOf(key, spec))
  }

  /** What each input holds; one that holds nothing is left out, so the piece's own default stands. */
  read(io: LogicNodeIO): Record<string, unknown> {
    const out: Record<string, unknown> = {}
    for (const { id, type } of this.inputs()) {
      const value = io.input(id)
      const stored = value && graphTypeRegistry.get(type.type)?.stored?.(value)
      if (stored !== null && stored !== undefined) out[id] = stored
    }
    return out
  }
}
