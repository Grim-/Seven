import { cleanVfxPrefab, type VfxPrefab } from '@shared/vfx'
import type { Kind } from '../library/kinds'
import { registerKind } from '../library/kindRegistry'
import { freeName, type EntryRef } from '../library/packing'
import { vfxStore } from './store'

function describePrefab(p: VfxPrefab): string {
  const layers = p.layers.map((l) => `- ${l.name} (${l.kind})`).join('\n')
  const subs = (p.subEmitters ?? []).map((s) => `- ${s.event} -> ${s.prefabId}`).join('\n')
  return [
    `# ${p.name}`,
    `Category: ${p.category} · Space: ${p.space} · ${p.looping ? 'Looping' : `${p.durationMs}ms`}`,
    layers ? `## Layers\n${layers}` : '',
    subs ? `## Sub-Emitters\n${subs}` : ''
  ]
    .filter(Boolean)
    .join('\n\n')
}

/**
 * Hidden, non-searchable portable Kind for VFX Prefabs (`paths.data/vfx/<id>.json`).
 * - `inKindList: false`, `resolveOnly: true`, `search: () => []` so VFX prefabs NEVER clutter
 *   the Data Kind Rail or global search bars.
 * - Full `pack` / `uses` / `unpack` / `exportEntries` so VFX Prefabs export & import seamlessly
 *   through Seven's regular Portability system (PNG Cards, JSON, and `.sevenpack` Bundles),
 *   both standalone and automatically pulled as dependencies of Characters, Spells, Items, Maps,
 *   Worlds, and Storyboards — along with all referenced sprites, tilesheets, and audio tracks.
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
    vfxStore.listCustom().map((p) => ({
      kind: 'vfx',
      id: p.id,
      title: p.name,
      at: p.updatedAt || undefined
    })),
  resolve: (ref) => {
    const clean = ref.trim()
    if (!clean) return null
    return vfxStore.get(clean)?.id ?? null
  },
  title: (id) => vfxStore.get(id)?.name ?? id,
  line: (id) => {
    const p = vfxStore.get(id)
    if (!p) return id
    return `${p.category} · ${p.layers.length} layer${p.layers.length === 1 ? '' : 's'}${p.looping ? ' · looping' : ''}`
  },
  card: (id) => {
    const p = vfxStore.get(id)
    return p ? describePrefab(p) : id
  },
  full: (id) => {
    const p = vfxStore.get(id)
    return p ? describePrefab(p) : id
  },
  export: (id) => {
    const p = vfxStore.get(id)
    if (!p) throw new Error(`VFX Prefab "${id}" not found.`)
    const { builtin: _b, ...portable } = p
    return { title: p.name, markdown: describePrefab(p), json: portable }
  },
  pack: (id) => {
    const p = vfxStore.get(id)
    if (!p) return undefined
    // Untouched built-in presets exist in every Seven install, so don't duplicate them as dependencies.
    if (p.builtin && !vfxStore.isCustom(id)) return undefined
    const { builtin: _b, ...portable } = p
    return portable
  },
  uses: (id) => {
    const p = vfxStore.get(id)
    if (!p) return []
    const out: EntryRef[] = []
    const seen = new Set<string>()
    for (const sub of p.subEmitters ?? []) {
      const targetId = sub.prefabId?.trim()
      if (!targetId || targetId === p.id || seen.has(targetId)) continue
      if (vfxStore.isCustom(targetId)) {
        seen.add(targetId)
        out.push({ kind: 'vfx', id: targetId })
      }
    }
    return out
  },
  unpack: (value, how) => {
    const cleaned = cleanVfxPrefab(value)
    if (!cleaned) throw new Error('The VFX Prefab in this file is damaged.')
    const remappedSubs = cleaned.subEmitters?.map((s) => ({
      ...s,
      prefabId: s.prefabId ? how.entry(s.prefabId, 'vfx') : s.prefabId
    }))
    const takenNames = new Set(vfxStore.listCustom().map((p) => p.name.toLowerCase()))
    const name = how.replace
      ? cleaned.name
      : freeName(cleaned.name || 'Imported VFX', (n) => takenNames.has(n.toLowerCase()))
    const nextId = how.replace
      ? how.replace
      : vfxStore.isCustom(cleaned.id)
        ? `${cleaned.id}_${Date.now().toString(36).slice(-4)}`
        : cleaned.id
    const saved = vfxStore.save(
      {
        ...cleaned,
        id: nextId,
        name,
        ...(remappedSubs ? { subEmitters: remappedSubs } : {})
      },
      how.replace ?? null
    )
    return saved.id
  }
}

registerKind(96, vfxKind)
