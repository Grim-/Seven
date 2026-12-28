import { componentClass, paramRefs, type ComponentRecord, type EntityRecord, type ParamSpec } from '../core'
import { templateKindOf } from './templates'
import { defId } from './defs'

export interface Misfit {
  kind: string
  id: string
}

/** The game definitions of this one template kind a param value names (other refs, and nested pieces, are not its own). */
function referenced(spec: ParamSpec, value: unknown): string[] {
  const ids: string[] = []
  const none = () => undefined
  paramRefs(spec, value, {
    template: (kind, id) => {
      if (kind === spec.templateKind && typeof id === 'string' && id) ids.push(id)
    },
    entry: none,
    components: none,
    conditions: none,
    board: none
  })
  return ids
}

export function misfitsOf(record: EntityRecord, has: (kind: string, id: string) => boolean): Misfit[] {
  const found = new Map<string, Misfit>()
  const note = (kind: string, id: string) => {
    if (!has(kind, id)) found.set(`${kind}/${id}`, { kind, id })
  }
  const walk = (c: ComponentRecord, inside: boolean) => {
    const Class = componentClass(c.type)
    const kind = templateKindOf(c.type)
    if (!Class) note('component', c.type)
    else
      for (const [key, spec] of Object.entries(Class.PARAMS as Record<string, ParamSpec>)) {
        if (!spec.templateKind || (inside && spec.templateKind === kind)) continue
        for (const id of [...referenced(spec, c.params[key]), ...referenced(spec, c.state?.[key])]) note(spec.templateKind, defId(id))
      }
    for (const child of c.comps ?? []) walk(child, inside || kind !== null)
  }
  for (const c of record.comps) walk(c, false)
  return [...found.values()]
}
