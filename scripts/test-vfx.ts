/**
 * Every built-in VFX prefab as `VfxEngine.play` receives it, and as `cleanVfxPrefab` keeps it when saved,
 * compared with the recorded baseline: `npx tsx --tsconfig tsconfig.node.json scripts/test-vfx.ts`.
 * `--record` writes the baseline (only when a change to what plays is meant). Exits 1 on any mismatch.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BUILTIN_VFX_PREFABS, cleanVfxPrefab, type VfxPrefab } from '../src/shared/vfx'

interface PrefabBaseline {
  /** What the engine plays: built-ins go to `VfxEngine.play` as they are. */
  played: VfxPrefab
  /** The same prefab saved and read back through `cleanVfxPrefab`, as a custom prefab plays. */
  cleaned: VfxPrefab | null
}

const BASELINE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'baselines', 'vfx-prefabs.json')
const out = (line: string) => process.stdout.write(`${line}\n`)

/** Plain JSON, as a prefab is stored, so the comparison sees what a save would keep. */
const asStored = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

const current: Record<string, PrefabBaseline> = Object.fromEntries(
  BUILTIN_VFX_PREFABS.map((p) => [p.id, { played: asStored(p), cleaned: asStored(cleanVfxPrefab(asStored(p), p.id)) }])
)

if (process.argv.includes('--record')) {
  fs.mkdirSync(path.dirname(BASELINE), { recursive: true })
  fs.writeFileSync(BASELINE, `${JSON.stringify(current, null, 2)}\n`)
  out(`recorded ${Object.keys(current).length} prefabs → ${path.relative(process.cwd(), BASELINE)}`)
  process.exit(0)
}

if (!fs.existsSync(BASELINE)) {
  out(`FAIL no baseline at ${path.relative(process.cwd(), BASELINE)}; run with --record`)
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

let failed = 0
for (const id of new Set([...Object.keys(baseline), ...Object.keys(current)])) {
  const was = baseline[id]
  const now = current[id]
  if (!was || !now) {
    failed++
    out(`FAIL ${id}  (${was ? 'gone' : 'not in the baseline'})`)
    continue
  }
  for (const part of ['played', 'cleaned'] as const) {
    const diff = firstDifference(was[part], now[part])
    if (diff) failed++
    out(`${diff ? 'FAIL' : 'ok  '} ${id} ${part}${diff ? `  (${diff})` : ''}`)
  }
}

out(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
