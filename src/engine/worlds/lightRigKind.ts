import { cleanLightRig, type LightRig } from '@shared/visualEffects'
import type { Kind } from '../library/kinds'
import { registerKind } from '../library/kindRegistry'
import { freeName } from '../library/packing'
import { lightRigs } from './artPresets'

const saved = (id: string): LightRig | null => lightRigs.list().find((r) => r.id === id) ?? null

function describeRig(r: LightRig): string {
  return [`# ${r.name}`, r.description ?? '', `Light at ${r.x}% × ${r.y}%, spread ${r.spreadX}% × ${r.spreadY}%, strength ${r.intensity}.`]
    .filter(Boolean)
    .join('\n\n')
}

/**
 * Hidden portable Kind for saved stage lights (`light-rigs/<id>.json`), so custom lighting placed in a scene's
 * effects (`light:<id>`, or a customised built-in like `mood_hearth`) travels with whatever uses it.
 * Untouched built-in lights exist in every Seven and are never packed.
 */
export const lightRigKind: Kind = {
  kind: 'light_rig',
  aliases: ['light'],
  group: 'Tools',
  label: 'Stage Light',
  plural: 'Stage Lights',
  icon: 'lamp',
  description: 'saved ambient stage lights placed in scene effect stacks',
  parts: [],
  actions: [],
  inKindList: false,
  resolveOnly: true,
  exportable: true,
  available: () => true,
  search: () => [],
  exportEntries: () => lightRigs.list().map((r) => ({ kind: 'light_rig', id: r.id, title: r.name, at: r.updatedAt })),
  resolve: (ref) => {
    const clean = ref.trim()
    if (!clean) return null
    const q = clean.toLowerCase()
    return (saved(clean) ?? lightRigs.list().find((r) => r.name.toLowerCase() === q))?.id ?? null
  },
  title: (id) => saved(id)?.name ?? id,
  line: (id) => saved(id)?.description ?? 'Stage light',
  card: (id) => {
    const r = saved(id)
    return r ? describeRig(r) : id
  },
  full: (id) => {
    const r = saved(id)
    return r ? describeRig(r) : id
  },
  export: (id) => {
    const r = saved(id)
    if (!r) throw new Error(`Stage light "${id}" not found.`)
    return { title: r.name, markdown: describeRig(r), json: r }
  },
  pack: (id) => saved(id) ?? undefined,
  unpack: (value, how) => {
    const cleaned = cleanLightRig(value)
    if (!cleaned) throw new Error('The stage light in this file is damaged.')
    if (how.replace) return lightRigs.save({ ...cleaned, id: how.replace }, how.replace).id
    const taken = lightRigs.list()
    const names = new Set(taken.map((r) => r.name.toLowerCase()))
    const id = taken.some((r) => r.id === cleaned.id) ? `${cleaned.id}_${Date.now().toString(36).slice(-4)}` : cleaned.id
    return lightRigs.save({ ...cleaned, id, name: freeName(cleaned.name, (n) => names.has(n.toLowerCase())) }).id
  }
}

registerKind(97, lightRigKind)
