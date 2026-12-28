import './support/viteGlob'
import assert from 'node:assert/strict'
import test from 'node:test'

await import('../src/shared/mapGen')
await import('../src/shared/vfx')
await import('../src/shared/game/logicBoards/nodes')
await import('../src/shared/game/defs')
await import('../src/shared/game/storyboards')

const { graphTypeRegistry, mapChannelIds, partLabel } = await import('../src/shared/graphTypes')
const { mapNodeRegistry } = await import('../src/shared/extensions/mapGen/nodes')
const { vfxNodeRegistry } = await import('../src/shared/extensions/vfx/nodes')
const { logicNodeRegistry } = await import('../src/shared/extensions/logicBoards/nodes')
const { boardNodeRegistry } = await import('../src/shared/extensions/nodes/registry')

const BANNED_EXACT = new Set([
  'exec',
  'triggerer',
  'bool',
  'float',
  'int',
  'vec2',
  'vec3',
  'vec4',
  'vector2',
  'vector3',
  'vector4',
  'vfx prefab',
  'is max',
  'entity',
  'entities',
  't'
])

/** Detects raw camelCase (`maxHp`, `moveCost`, `shopKey`), snake_case (`step_1`), or lowercase code identifiers (`id`, `hp`, `lum`). */
function badLabelReason(label: string): string | null {
  const trimmed = label.trim()
  if (!trimmed) return 'empty label'
  if (BANNED_EXACT.has(trimmed.toLowerCase())) return `uses technical jargon "${trimmed}"`
  if (trimmed.includes('_')) return `contains underscore "${trimmed}"`
  if (/^[a-z][a-z0-9]*[A-Z]/.test(trimmed)) return `is raw camelCase "${trimmed}"`
  if (/^[a-z]{1,12}$/.test(trimmed)) return `is raw lowercase identifier "${trimmed}"`
  return null
}

test('every registered GraphTypeDef and unfolded part has a plain-English human label', () => {
  const failures: string[] = []
  for (const def of graphTypeRegistry.list()) {
    const typeIssue = badLabelReason(def.label)
    if (typeIssue) failures.push(`type ${def.id}: ${typeIssue}`)

    const parts = [...(def.parts ?? []), ...(def.reductions ?? []), ...(def.unfolds?.map((u) => u.id) ?? [])]
    for (const part of parts) {
      const label = partLabel(def.id, part)
      const partIssue = badLabelReason(label)
      if (partIssue) failures.push(`part ${def.id}.${part} -> "${label}": ${partIssue}`)
    }
  }
  for (const ch of [...mapChannelIds(null), 'tiles', 'biome', 'rule:sea', 'class:coast']) {
    const label = partLabel('map', ch)
    const issue = badLabelReason(label)
    if (issue) failures.push(`map part "${ch}" -> "${label}": ${issue}`)
  }
  assert.deepEqual(failures, [])
})

test('every built-in node across MapGen, VFX, Logic Boards, and Storyboards uses plain-English port labels', () => {
  const failures: string[] = []
  const registries = [
    ['map', mapNodeRegistry.list()],
    ['vfx', vfxNodeRegistry.list()],
    ['logic', logicNodeRegistry.list()]
  ] as const

  for (const [scope, list] of registries) {
    for (const def of list) {
      for (const p of def.inputs) {
        const issue = badLabelReason(p.label)
        if (issue) failures.push(`${scope}:${def.id} in.${p.id} ("${p.label}"): ${issue}`)
      }
      for (const p of def.outputs) {
        const issue = badLabelReason(p.label)
        if (issue) failures.push(`${scope}:${def.id} out.${p.id} ("${p.label}"): ${issue}`)
      }
    }
  }

  for (const def of boardNodeRegistry.list()) {
    const outs = def.getOutputs ? def.getOutputs(def.defaultData ?? {}) : def.outputs
    for (const p of outs) {
      const issue = badLabelReason(p.label)
      if (issue) failures.push(`story:${def.id} out.${p.id} ("${p.label}"): ${issue}`)
    }
  }

  assert.deepEqual(failures, [])
})
