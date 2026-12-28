/**
 * Every built-in VFX recipe (`src/shared/vfx/recipes/builtin/`) run as `VfxEngine.play` receives it, compared with
 * the recorded baseline of what each played:
 * `npx tsx --tsconfig tsconfig.node.json scripts/test-vfx.ts`. Exits 1 on any mismatch.
 */
import './support/viteGlob'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { VfxPrefab } from '../src/shared/vfx'
import { vfxRecipeRegistry } from '../src/shared/extensions/vfx/recipes'
import type { VfxGraph } from '../src/shared/vfxGraphs'
import { runVfxGraph } from '../src/shared/vfx/graph/prefab'

interface PrefabBaseline {
  /** What the built-in recipe played when the baseline was recorded. */
  played: VfxPrefab
}

const HERE = path.dirname(fileURLToPath(import.meta.url))
const BASELINE = path.join(HERE, 'baselines', 'vfx-prefabs.json')
const out = (line: string) => process.stdout.write(`${line}\n`)

await import('../src/shared/vfx/shapes')
await import('../src/shared/vfx/motion')
await import('../src/shared/vfx/behaviors')
await import('../src/shared/vfx/nodes')
await import('../src/shared/vfx/recipes')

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
  failed += report(id, 'recipe', fromRecipe.issues, firstDifference(was.played, fromRecipe.prefab))
}

out(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
