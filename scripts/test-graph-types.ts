/**
 * Every row of the wiring matrix (docs: map graph type algebra) against `resolveWire`:
 * `npx tsx scripts/test-graph-types.ts`. Exits 1 on any mismatch.
 */
import { polyLift, portType, resolveWire, type GraphPortMode, type GraphRank, type PortType } from '../src/shared/graphTypes'
import { biomeOfCode, mapGenBiomeRegistry, mapGenCodeConflicts, materialOfCode, mapGenMaterialRegistry, registerMapGenBiome, registerMapGenMaterial } from '../src/shared/extensions/mapGen/materials'

type Expect = 'same' | 'converted' | 'rejected'

/** `type[:rank[:mode]]`. */
const p = (spec: string): PortType => {
  const [type, rank = 'value', mode] = spec.split(':')
  return { ...portType(type, rank as GraphRank), ...(mode ? { mode: mode as GraphPortMode } : {}) }
}

/** [from, to, fit, result as `type:rank` when not rejected]. Ranks: value (default), field, any. */
const ROWS: [string, string, Expect, string?][] = [
  // Float
  ['float', 'float', 'same', 'float:value'],
  ['float', 'vec3', 'converted', 'vec3:value'],
  ['float', 'float:field', 'converted', 'float:field'],
  ['float', 'vec2:field', 'converted', 'vec2:field'],
  ['float', 'int', 'converted', 'int:value'],
  ['float', 'bool', 'converted', 'bool:value'],
  ['float', 'tile', 'converted', 'tile:value:ramp'],
  ['float', 'biome', 'converted', 'biome:value:ramp'],
  ['float', 'tile:any:code', 'converted', 'tile:value:code'],
  ['float:field', 'tile:field', 'converted', 'tile:field:ramp'],
  ['float:field', 'biome:any', 'converted', 'biome:field:ramp'],
  ['int', 'tile', 'converted', 'tile:value:code'],
  ['int:field', 'biome:field', 'converted', 'biome:field:code'],
  ['int', 'tile:any:ramp', 'converted', 'tile:value:ramp'],
  ['float', 'shapes', 'rejected'],
  ['float', 'map', 'rejected'],
  // VectorN
  ['vec4', 'float', 'converted', 'float:value'],
  ['vec4', 'vec2', 'converted', 'vec2:value'],
  ['vec3', 'color', 'converted', 'color:value'],
  ['color', 'vec4', 'same', 'vec4:value'],
  ['vec2', 'float:field', 'converted', 'float:field'],
  ['vec2', 'vec3:field', 'converted', 'vec3:field'],
  ['vec2', 'tile', 'converted', 'tile:value:ramp'],
  ['vec2', 'biome', 'converted', 'biome:value:ramp'],
  ['vec2', 'shapes', 'rejected'],
  ['vec2', 'map', 'rejected'],
  // Tile
  ['tile', 'tile', 'same', 'tile:value'],
  ['tile', 'biome', 'converted', 'biome:value'],
  ['tile', 'tile:field', 'converted', 'tile:field'],
  ['tile', 'biome:field', 'converted', 'biome:field'],
  ['tile', 'float', 'converted', 'float:value'],
  ['tile', 'int', 'converted', 'int:value'],
  ['tile', 'bool', 'converted', 'bool:value'],
  ['tile', 'color', 'converted', 'color:value'],
  ['tile:field', 'float:field', 'converted', 'float:field'],
  ['tile', 'poly:any', 'converted', 'int:value'],
  ['tile:field', 'poly:any', 'converted', 'int:field'],
  ['tile', 'shapes', 'rejected'],
  ['tile', 'map', 'rejected'],
  // Biome
  ['biome', 'biome', 'same', 'biome:value'],
  ['biome', 'tile', 'converted', 'tile:value'],
  ['biome', 'tile:any', 'converted', 'tile:field'],
  ['biome', 'tile:field', 'converted', 'tile:field'],
  ['biome', 'biome:field', 'converted', 'biome:field'],
  ['biome', 'float', 'converted', 'float:value'],
  ['biome', 'int', 'converted', 'int:value'],
  ['biome', 'shapes', 'rejected'],
  ['biome', 'map', 'rejected'],
  // Field[Float]
  ['float:field', 'poly:any', 'same', 'float:field'],
  ['float:field', 'float', 'rejected'],
  ['float:field', 'float:field', 'same', 'float:field'],
  ['float:field', 'vec2:field', 'converted', 'vec2:field'],
  ['float:field', 'bool:field', 'converted', 'bool:field'],
  ['float:field', 'shapes', 'converted', 'shapes:value'],
  ['float:field', 'tile', 'rejected'],
  ['float:field', 'biome', 'rejected'],
  ['float:field', 'map', 'rejected'],
  // Field[VectorN], Image = Field[Color]
  ['color:field', 'float:field', 'converted', 'float:field'],
  ['vec3:field', 'vec2:field', 'converted', 'vec2:field'],
  ['color:field', 'poly:any', 'same', 'color:field'],
  ['vec2:field', 'vec2', 'rejected'],
  ['color:field', 'tile', 'rejected'],
  ['color:field', 'map', 'rejected'],
  // Field[Tile]
  ['tile:field', 'tile:field', 'same', 'tile:field'],
  ['tile:field', 'biome:field', 'converted', 'biome:field'],
  ['tile:field', 'tile', 'rejected'],
  // Collection[Shape]
  ['shapes', 'shapes', 'same', 'shapes:value'],
  ['shapes', 'float:field', 'converted', 'float:field'],
  ['shapes', 'int:field', 'converted', 'int:field'],
  ['shapes', 'bool:field', 'converted', 'bool:field'],
  ['shapes', 'float', 'rejected'],
  ['shapes', 'poly:any', 'rejected'],
  ['biome:field', 'operand:any', 'same', 'biome:field'],
  ['tile', 'operand:any', 'same', 'tile:value'],
  ['map', 'operand:any', 'converted', 'map:value'],
  ['shapes', 'tile', 'rejected'],
  ['shapes', 'biome', 'rejected'],
  ['shapes', 'map', 'rejected'],
  // Map
  ['map', 'map', 'same', 'map:value'],
  ['map', 'poly:any', 'converted', 'map:value'],
  ['map', 'float:field', 'converted', 'float:field'],
  ['map', 'tile:field', 'converted', 'tile:field'],
  ['map', 'shapes', 'converted', 'shapes:value'],
  ['map', 'float', 'rejected'],
  ['map', 'tile', 'rejected'],
  ['map', 'biome', 'rejected']
]

const LIFTS: [string[], string][] = [
  [['float', 'float'], 'float:value'],
  [['float', 'vec2'], 'vec2:value'],
  [['float:field', 'vec3'], 'vec3:field'],
  [['int', 'float'], 'float:value'],
  [['color:field', 'map'], 'map:value']
]

let failed = 0
const out = (line: string) => process.stdout.write(`${line}\n`)
const show = (port: PortType) => `${port.type}:${port.rank}${port.mode ? `:${port.mode}` : ''}`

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

registerMapGenMaterial({ id: 'empty', label: 'Empty', description: '', tags: [], match: [], code: 0, color: [0, 0, 0, 0] })
registerMapGenMaterial({ id: 'lava', label: 'Lava', description: '', tags: [], match: [], code: 7, color: COLOR })
registerMapGenMaterial({ id: 'copycat', label: 'Copycat', description: '', tags: [], match: [], code: 7, color: COLOR })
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
