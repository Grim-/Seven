import { cleanVfxPrefab } from '@shared/vfx'
import { vfxNodeRegistry } from '@shared/extensions/vfx/nodes'
import { nodeParamFields } from '@shared/graphTypes'
import { VfxLayerNode } from '@shared/vfx/nodes'
import { vfxGraphOf } from '@shared/vfx/graph/prefab'
import { cleanVfxGraph, isVfxGraph, type VfxGraph, type VfxGraphNode } from '@shared/vfxGraphs'
import { tagLine } from '@shared/tags'
import type { Kind } from '../library/kinds'
import { registerKind } from '../library/kindRegistry'
import { freeName, type EntryRef } from '../library/packing'
import { vfxStore } from './store'

/** The VFX prefabs a graph's nodes name (a Sub-Emitter's prefab): node, setting id and prefab id. */
function vfxRefs(graph: VfxGraph): Array<{ node: VfxGraphNode; key: string; id: string }> {
  return graph.nodes.flatMap((node) => {
    const def = vfxNodeRegistry.get(node.kind)
    if (!def) return []
    return nodeParamFields(def, node.params).flatMap((f) => {
      const id = f.kind === 'entity' && f.entityKind === 'vfx' ? node.params[f.id] : undefined
      return typeof id === 'string' && id.trim() ? [{ node, key: f.id, id: id.trim() }] : []
    })
  })
}

const entryNode = (graph: VfxGraph) => graph.nodes.find((n) => vfxNodeRegistry.get(n.kind)?.isEntry)
const layerNodes = (graph: VfxGraph) => graph.nodes.filter((n) => vfxNodeRegistry.get(n.kind) instanceof VfxLayerNode)
const nodeName = (node: VfxGraphNode) => (typeof node.params.name === 'string' && node.params.name) || node.label || node.id

function summary(graph: VfxGraph): string {
  const entry = entryNode(graph)
  const layers = layerNodes(graph).length
  return [entry ? vfxNodeRegistry.get(entry.kind)?.summarize?.(entry.params, null) : '', `${layers} layer${layers === 1 ? '' : 's'}`].filter(Boolean).join(' · ')
}

function describeGraph(graph: VfxGraph): string {
  const layers = layerNodes(graph)
    .map((n) => `- ${nodeName(n)} (${vfxNodeRegistry.get(n.kind)?.label ?? n.kind})`)
    .join('\n')
  const subs = vfxRefs(graph)
    .map((r) => `- ${nodeName(r.node)} -> ${r.id}`)
    .join('\n')
  return [`# ${graph.name}`, summary(graph), graph.description ?? '', tagLine(graph.tags), layers ? `## Layers\n${layers}` : '', subs ? `## Sub-Emitters\n${subs}` : '']
    .filter(Boolean)
    .join('\n\n')
}

/** A graph without the built-in flag, as it is exported and packed. */
const portable = ({ builtin: _b, ...graph }: VfxGraph): VfxGraph => graph

/**
 * Hidden, non-searchable portable Kind for VFX prefabs, kept as VFX graphs (`paths.data/vfx/<id>.json`).
 * - `inKindList: false`, `resolveOnly: true`, `search: () => []` so VFX prefabs NEVER clutter
 *   the Data Kind Rail or global search bars.
 * - Full `pack` / `uses` / `unpack` / `exportEntries` so VFX prefabs export & import seamlessly
 *   through Seven's regular Portability system (PNG Cards, JSON, and `.sevenpack` Bundles),
 *   both standalone and automatically pulled as dependencies of Characters, Spells, Items, Maps,
 *   Worlds, and Storyboards — along with all referenced sprites, tilesheets, and audio tracks.
 *   A prefab exported before prefabs were graphs is turned into its graph on import.
 */
export const vfxKind: Kind = {
  kind: 'vfx',
  aliases: ['vfx_prefab', 'particle'],
  group: 'Tools',
  label: 'VFX Prefab',
  plural: 'VFX Prefabs',
  icon: 'sparkles',
  description: 'reusable GPU particle, light, ribbon trail, SFX, and screen-impact VFX prefabs',
  parts: [],
  actions: [],
  inKindList: false,
  resolveOnly: true,
  exportable: true,
  available: () => true,
  search: () => [],
  exportEntries: () =>
    vfxStore.listCustom().map((g) => ({
      kind: 'vfx',
      id: g.id,
      title: g.name,
      at: g.updatedAt || undefined
    })),
  resolve: (ref) => {
    const clean = ref.trim()
    if (!clean) return null
    return vfxStore.get(clean)?.id ?? null
  },
  title: (id) => vfxStore.get(id)?.name ?? id,
  line: (id) => {
    const g = vfxStore.get(id)
    return g ? summary(g) : id
  },
  card: (id) => {
    const g = vfxStore.get(id)
    return g ? describeGraph(g) : id
  },
  full: (id) => {
    const g = vfxStore.get(id)
    return g ? describeGraph(g) : id
  },
  export: (id) => {
    const g = vfxStore.get(id)
    if (!g) throw new Error(`VFX Prefab "${id}" not found.`)
    return { title: g.name, markdown: describeGraph(g), json: portable(g) }
  },
  pack: (id) => {
    // Untouched built-in recipes exist in every Seven install, so don't duplicate them as dependencies.
    const g = vfxStore.getSaved(id)
    return g ? portable(g) : undefined
  },
  uses: (id) => {
    const g = vfxStore.get(id)
    if (!g) return []
    const out: EntryRef[] = []
    const seen = new Set<string>()
    for (const ref of vfxRefs(g)) {
      if (ref.id === g.id || seen.has(ref.id) || !vfxStore.isCustom(ref.id)) continue
      seen.add(ref.id)
      out.push({ kind: 'vfx', id: ref.id })
    }
    return out
  },
  unpack: (value, how) => {
    const legacy = isVfxGraph(value) ? null : cleanVfxPrefab(value)
    const cleaned = legacy ? vfxGraphOf(legacy) : cleanVfxGraph(value)
    if (!cleaned) throw new Error('The VFX Prefab in this file is damaged.')
    const refs = vfxRefs(cleaned)
    const nodes = cleaned.nodes.map((node) => {
      const swaps = refs.filter((r) => r.node === node)
      return swaps.length ? { ...node, params: { ...node.params, ...Object.fromEntries(swaps.map((r) => [r.key, how.entry(r.id, 'vfx')])) } } : node
    })
    const takenNames = new Set(vfxStore.listCustom().map((g) => g.name.toLowerCase()))
    const name = how.replace ? cleaned.name : freeName(cleaned.name || 'Imported VFX', (n) => takenNames.has(n.toLowerCase()))
    const nextId = how.replace
      ? how.replace
      : vfxStore.isCustom(cleaned.id)
        ? `${cleaned.id}_${Date.now().toString(36).slice(-4)}`
        : cleaned.id
    return vfxStore.save({ ...cleaned, id: nextId, name, nodes }, how.replace ?? null).id
  }
}

registerKind(96, vfxKind)
