import '../../components'
import { Tags } from '../../components/Tags'
import { componentClass, ENTITY_HOST, type ComponentDef } from '../../core'
import { registerDefType, templateTags, type DefPortSpec, type StarterDef } from '../defs'

export interface TemplateSpec {
  type: string
  kind: string
  order: number
  label: string
  plural: string
  icon: string
  description: string
  starter: StarterDef[]
  port?: DefPortSpec
}

const NAMED = new Set(['id', 'label'])
const TEMPLATE_HIDDEN = new Set(['id', 'label', 'description', 'sourceClass', 'permanent'])

const pieces = (list: unknown): number => (Array.isArray(list) ? list.length : 0)

const roots = new Map<string, string>()

export function templateKindOf(rootType: string): string | null {
  return roots.get(rootType) ?? null
}

/** A definition type stored as one root component (`root`) with pieces inside it: Buffs, Items, Abilities… */
export function componentTemplate(spec: TemplateSpec & { root: string; pieces: string }): void {
  const Class = componentClass(spec.root)
  if (!Class) throw new Error(`No component type ${spec.root} for ${spec.type}`)
  const own = Object.fromEntries(Object.entries(Class.PARAMS).filter(([key]) => !TEMPLATE_HIDDEN.has(key)))
  roots.set(spec.root, spec.type)
  registerDefType({
    ...spec,
    ...('tags' in Class.PARAMS ? { tagsOf: templateTags(spec.type) } : {}),
    params: { ...own, comps: { label: 'Pieces', kind: 'components', host: spec.root, default: [], description: spec.pieces, section: 'Pieces' } },
    line: (def) => {
      const count = `${pieces(def.values.comps)} piece${pieces(def.values.comps) === 1 ? '' : 's'}`
      return def.notes ? `${def.notes} · ${count}` : count
    },
    addTo: (data, def) => {
      const { comps, ...values } = def.values
      const named = Object.fromEntries([...NAMED].filter((key) => key in Class.PARAMS).map((key) => [key, key === 'id' ? def.id : def.name]))
      const desc = 'description' in Class.PARAMS && def.notes ? { description: def.notes } : {}
      ;(data.templates[spec.type] ??= {})[def.id] = { type: spec.root, ...values, ...desc, ...named, comps: comps as ComponentDef[] }
    }
  })
}

/** A definition type stored as a whole entity made of components: Character templates, Creatures. */
export function entityTemplate(spec: TemplateSpec & { components: string; artwork?: boolean }): void {
  registerDefType({
    ...spec,
    tagsOf: (catalog, id) =>
      (catalog.entity(spec.type, id)?.components ?? [])
        .filter((c) => c.type === Tags.type)
        .flatMap((c) => (Array.isArray(c.values) ? c.values.map(String).filter(Boolean) : [])),
    params: {
      ...(spec.artwork ? { image: { kind: 'image' as const, default: '', description: 'Portrait or token artwork.' } } : {}),
      components: { label: 'Components', kind: 'components', host: ENTITY_HOST, default: [], description: spec.components, section: 'Components' },
      interactionPoints: { label: 'Interaction points', kind: 'interactionPoints', default: [], description: 'Approach positions relative to the centre.', section: 'Interaction points' }
    },
    line: (def) => {
      const count = `${pieces(def.values.components)} components`
      return def.notes ? `${def.notes} · ${count}` : count
    },
    addTo: (data, def) => {
      ;(data.entities[spec.type] ??= {})[def.id] = {
        ref: { kind: spec.type, id: def.id },
        image: String(def.values.image || ''),
        name: def.name,
        ...(def.notes ? { description: def.notes } : {}),
        components: [...(def.values.components as ComponentDef[]), ...(def.values.interactionPoints as ComponentDef[])]
      }
    }
  })
}
