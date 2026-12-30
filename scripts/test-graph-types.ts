/**
 * Every row of the wiring matrix (docs: map graph type algebra) against `resolveWire`:
 * `npx tsx scripts/test-graph-types.ts`. Exits 1 on any mismatch.
 */
import { polyLift, portType, resolveWire, type GraphPortMode, type PortType } from '../src/shared/graphTypes'
import { biomeOfCode, mapGenBiomeRegistry, mapGenCodeConflicts, materialOfCode, mapGenMaterialRegistry, registerMapGenBiome, registerMapGenMaterial } from '../src/shared/extensions/mapGen/materials'

type Expect = 'same' | 'converted' | 'rejected'

/** `type[:mode]`. */
const p = (spec: string): PortType => {
  const [type, mode] = spec.split(':')
  return portType(type, mode as GraphPortMode | undefined)
}

/** [from, to, fit, result as `type[:mode]` when not rejected]. */
const ROWS: [string, string, Expect, string?][] = [
  // Float
  ['float', 'float', 'same', 'float'],
  ['float', 'vec3', 'converted', 'vec3'],
  ['float', 'int', 'converted', 'int'],
  ['float', 'bool', 'converted', 'bool'],
  ['float', 'tile', 'converted', 'tile:ramp'],
  ['float', 'biome', 'converted', 'biome:ramp'],
  ['float', 'tile:code', 'converted', 'tile:code'],
  ['int', 'tile', 'converted', 'tile:code'],
  ['int', 'biome', 'converted', 'biome:code'],
  ['int', 'tile:ramp', 'converted', 'tile:ramp'],
  ['float', 'map', 'rejected'],
  // VectorN
  ['vec4', 'float', 'converted', 'float'],
  ['vec4', 'vec2', 'converted', 'vec2'],
  ['vec3', 'color', 'converted', 'color'],
  ['color', 'vec4', 'same', 'vec4'],
  ['vec2', 'tile', 'converted', 'tile:ramp'],
  ['vec2', 'biome', 'converted', 'biome:ramp'],
  ['vec2', 'map', 'rejected'],
  // Tile
  ['tile', 'tile', 'same', 'tile'],
  ['tile', 'biome', 'converted', 'biome'],
  ['tile', 'float', 'converted', 'float'],
  ['tile', 'int', 'converted', 'int'],
  ['tile', 'bool', 'converted', 'bool'],
  ['tile', 'color', 'converted', 'color'],
  ['tile', 'poly', 'converted', 'int'],
  ['tile', 'operand', 'same', 'tile'],
  ['tile', 'map', 'rejected'],
  // Biome
  ['biome', 'biome', 'same', 'biome'],
  ['biome', 'tile', 'converted', 'tile'],
  ['biome', 'float', 'converted', 'float'],
  ['biome', 'int', 'converted', 'int'],
  ['biome', 'operand', 'same', 'biome'],
  ['biome', 'map', 'rejected'],
  // Poly / Operand
  ['float', 'poly', 'same', 'float'],
  ['color', 'poly', 'same', 'color'],
  ['map', 'poly', 'converted', 'map'],
  ['map', 'operand', 'converted', 'map'],
  // Map
  ['map', 'map', 'same', 'map'],
  ['map', 'float', 'converted', 'float'],
  ['map', 'tile', 'converted', 'tile'],
  ['map', 'biome', 'converted', 'biome'],
  // Image
  ['image', 'image', 'same', 'image'],
  ['image', 'float', 'rejected'],
  ['image', 'map', 'rejected'],
  ['float', 'image', 'rejected']
]

const LIFTS: [string[], string][] = [
  [['float', 'float'], 'float'],
  [['float', 'vec2'], 'vec2'],
  [['float', 'vec3'], 'vec3'],
  [['int', 'float'], 'float'],
  [['color', 'map'], 'map']
]

let failed = 0
const out = (line: string) => process.stdout.write(`${line}\n`)
const show = (port: PortType) => `${port.type}${port.mode ? `:${port.mode}` : ''}`

for (const [from, to, fit, result] of ROWS) {
  const r = resolveWire(p(from), p(to))
  const got = r.fit === 'rejected' ? '' : show(r.result)
  const ok = r.fit === fit && (fit === 'rejected' || got === result)
  if (!ok) failed++
  const detail = r.fit === 'rejected' ? r.reason : r.steps.join('; ')
  out(`${ok ? 'ok  ' : 'FAIL'} ${from} → ${to}: ${r.fit}${got ? ` ${got}` : ''}${detail ? ` — ${detail}` : ''}${ok ? '' : `  (expected ${fit} ${result ?? ''})`}`)
}

for (const [inputs, result] of LIFTS) {
  const got = show(polyLift(inputs.map(p)))
  const ok = got === result
  if (!ok) failed++
  out(`${ok ? 'ok  ' : 'FAIL'} lift ${inputs.join(' + ')} = ${got}${ok ? '' : `  (expected ${result})`}`)
}

const COLOR: [number, number, number, number] = [0, 0, 0, 1]
const check = (name: string, ok: boolean) => {
  if (!ok) failed++
  out(`${ok ? 'ok  ' : 'FAIL'} ${name}`)
}

registerMapGenMaterial({ id: 'empty', label: 'Empty', description: '', tags: [], code: 0, color: [0, 0, 0, 0] })
registerMapGenMaterial({ id: 'lava', label: 'Lava', description: '', tags: [], code: 7, color: COLOR })
registerMapGenMaterial({ id: 'copycat', label: 'Copycat', description: '', tags: [], code: 7, color: COLOR })
registerMapGenBiome({ id: 'none', label: 'None', description: '', edge: 'empty', code: 0, rules: [] })
registerMapGenBiome({ id: 'tundra', label: 'Tundra', description: '', edge: 'empty', code: 3, rules: [] })
registerMapGenBiome({ id: 'copycat', label: 'Copycat', description: '', edge: 'empty', code: 3, rules: [] })

check('code 7 is Lava', materialOfCode(7)?.id === 'lava')
check('code 0 is Empty', materialOfCode(0)?.id === 'empty')
check('unknown code reads as Empty', materialOfCode(999)?.id === 'empty')
check('biome code 3 is Tundra', biomeOfCode(3)?.id === 'tundra')
check('unknown biome code reads as None', biomeOfCode(999)?.id === 'none')
check('taken tile code refused', !mapGenMaterialRegistry.has('copycat'))
check('taken biome code refused', !mapGenBiomeRegistry.has('copycat'))
check(
  'both refusals recorded',
  mapGenCodeConflicts().length === 2 && mapGenCodeConflicts().every((c) => c.id === 'copycat')
)

out(failed ? `${failed} failed` : `all ${ROWS.length + LIFTS.length + 8} passed`)
process.exit(failed ? 1 : 0)
