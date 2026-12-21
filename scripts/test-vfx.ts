/**
 * Every built-in VFX recipe (`src/shared/vfx/recipes/`) run as `VfxEngine.play` receives it, compared with
 * the recorded baseline of what the built-ins played before they were graphs; and each baseline prefab put
 * through the upgrade of saved prefabs (`vfxGraphOf`, then run), which must play the same:
 * `npx tsx --tsconfig tsconfig.node.json scripts/test-vfx.ts`. Exits 1 on any mismatch.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { VfxPrefab } from '../src/shared/vfx'
import { vfxRecipeRegistry } from '../src/shared/extensions/vfx/recipes'
import type { VfxGraph } from '../src/shared/vfxGraphs'
import { runVfxGraph, vfxGraphOf } from '../src/shared/vfx/graph/prefab'

interface PrefabBaseline {
  /** What the engine played for the built-in before prefabs were graphs. */
  played: VfxPrefab
}

const HERE = path.dirname(fileURLToPath(import.meta.url))
const BASELINE = path.join(HERE, 'baselines', 'vfx-prefabs.json')
const out = (line: string) => process.stdout.write(`${line}\n`)

/** Loads every class file of a folder, as the app's `import.meta.glob` does (Node has no glob import). */
async function loadFolder(folder: string, match: RegExp): Promise<void> {
  const dir = path.join(HERE, '..', 'src', 'shared', 'vfx', folder)
  for (const file of fs.readdirSync(dir).filter((f) => match.test(f)).sort()) await import(pathToFileURL(path.join(dir, file)).href)
}
await loadFolder('shapes', /Shape\.ts$/)
await loadFolder('motion', /Motion\.ts$/)
await loadFolder('behaviors', /Behavior\.ts$/)
await loadFolder('nodes/defs', /\.ts$/)
await loadFolder('recipes', /Recipe\.ts$/)

/** Plain JSON, as a prefab is stored, so the comparison sees what a save would keep. */
const asStored = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

/** A graph's prefab and the problems its nodes reported. */
async function played(graph: VfxGraph): Promise<{ prefab: VfxPrefab; issues: string[] }> {
  const { prefab, run } = await runVfxGraph(graph)
  return { prefab: asStored(prefab), issues: [...run.nodes].flatMap(([id, r]) => r.issues.map((i) => `${id}: ${i}`)) }
}

if (!fs.existsSync(BASELINE)) {
  out(`FAIL no baseline at ${path.relative(process.cwd(), BASELINE)}`)
  process.exit(1)
}

const baseline = JSON.parse(fs.readFileSync(BASELINE, 'utf8')) as Record<string, PrefabBaseline>

/** The first path where `a` and `b` differ, or null when they are equal. */
function firstDifference(a: unknown, b: unknown, at = ''): string | null {
  if (Object.is(a, b)) return null
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) {
    return `${at || '(root)'}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const key of keys) {
    const diff = firstDifference((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], at ? `${at}.${key}` : key)
    if (diff) return diff
  }
  return null
}

/**
 * The baseline as a graph plays it: a layer that had no event started as the effect spawned (the engine
 * treats no event and `onSpawn` alike), and in a graph that is its wire from the Prefab's On Spawn.
 */
const spawnWired = (prefab: VfxPrefab): VfxPrefab => ({
  ...prefab,
  layers: prefab.layers.map((l) => (l.triggerEvent || l.afterLayerId || l.detached ? l : { ...l, triggerEvent: 'onSpawn' }))
})

const report = (id: string, part: string, issues: string[], diff: string | null) => {
  const why = issues.length ? `issues: ${issues.join('; ')}` : diff
  out(`${why ? 'FAIL' : 'ok  '} ${id} ${part}${why ? `  (${why})` : ''}`)
  return why ? 1 : 0
}

let failed = 0
for (const id of new Set([...Object.keys(baseline), ...vfxRecipeRegistry.list().map((r) => r.id)])) {
  const was = baseline[id]
  const recipe = vfxRecipeRegistry.get(id)
  if (!was || !recipe) {
    failed++
    out(`FAIL ${id}  (${was ? 'no recipe' : 'not in the baseline'})`)
    continue
  }
  const fromRecipe = await played(recipe.build())
  failed += report(id, 'recipe', fromRecipe.issues, firstDifference(spawnWired(was.played), fromRecipe.prefab))
  /** A saved prefab is never built-in, so the upgrade of one gives the same prefab without the flag. */
  const saved = asStored({ ...was.played, builtin: undefined })
  const upgraded = await played(asStored(vfxGraphOf(saved)))
  failed += report(id, 'upgrade', upgraded.issues, firstDifference(spawnWired(saved), upgraded.prefab))
}

out(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
