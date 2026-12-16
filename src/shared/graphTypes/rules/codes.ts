import { biomeOfCode, materialOfCode } from '../../extensions/mapGen/materials'
import { biomeMainTile } from '../biomes'
import { sampleRamp } from '../ramp'
import { domainOf, graphTypeRegistry, registerGraphConversion, type ConvertContext, type GraphPortMode, type PortType } from '../types'
import { compAt, gridOf, isGrid, mapComp, numberValue, type Comp } from '../values'

/** Tile and Biome: things with a fixed code (0 = Empty / None). */
const isCoded = (type: string) => {
  const domain = domainOf(type)
  return domain === 'tile' || domain === 'biome'
}

const EMPTY_OF: Record<string, string> = { tile: 'Empty', biome: 'None' }

/** The mode a number reaches a Tile / Biome port in: the port's own, else Code for whole numbers and Ramp for Floats. */
const modeFor = (from: PortType, to: PortType): GraphPortMode => to.mode ?? (graphTypeRegistry.get(from.type)?.discrete ? 'code' : 'ramp')

registerGraphConversion({
  id: 'number_to_coded',
  order: 25,
  applies: (from, to) => domainOf(from.type) === 'number' && isCoded(to.type),
  resolve(from, to) {
    const def = graphTypeRegistry.get(from.type)
    const mode = modeFor(from, to)
    const steps: string[] = []
    if ((def?.lanes ?? 1) > 1) steps.push(`first lane (${def?.parts?.[0] ?? 'x'})`)
    if (mode === 'code') {
      if (!def?.discrete) steps.push('rounded')
      steps.push(`the ${graphTypeRegistry.get(to.type)?.label ?? to.type} with that code (0 or unknown = ${EMPTY_OF[to.type] ?? 'none'})`)
    } else {
      steps.push('a position along the ramp: below the first stop gives the first, above the last stop the last')
    }
    return { result: { type: to.type, rank: from.rank, mode }, step: steps.join(', ') }
  },
  convert(value, _from, to, ctx) {
    if (value.kind !== 'number') return value
    const first = value.lanes[0] ?? 0
    const isBiome = to.type === 'biome'
    const known = (c: number) => (isBiome ? biomeOfCode(c)?.code === c : materialOfCode(c)?.code === c)
    let unknown = 0
    let codes: Comp
    if (to.mode === 'code') {
      codes = mapComp(first, (v) => {
        const c = Math.round(v)
        if (known(c)) return c
        unknown++
        return 0
      })
    } else {
      codes = rampCodes(first, isBiome, ctx)
    }
    if (unknown) ctx.issues.push(`${unknown} cell${unknown === 1 ? '' : 's'} had no ${isBiome ? 'Biome' : 'Tile'} with that code: ${EMPTY_OF[to.type]} used`)
    if (!isBiome) return { kind: 'tile', code: codes }
    return { kind: 'biome', id: codes, main: mapComp(codes, (c) => biomeMainTile(biomeOfCode(c))) }
  }
})

/** Codes a lane picks along the port's ramp; with no ramp set, Empty / None, said once. */
function rampCodes(lane: Comp, isBiome: boolean, ctx: ConvertContext): Comp {
  const spec = ctx.ramp
  if (!spec) {
    ctx.issues.push('This port has no ramp set: nothing picked')
    return mapComp(lane, () => 0)
  }
  if (isBiome && 'biome' in spec) {
    ctx.issues.push('A Biome ramp gives Tiles: set a list of Biomes for this port')
    return mapComp(lane, () => 0)
  }
  const reader = { map: ctx.map }
  const perCell = isGrid(lane) || ('biome' in spec && !!ctx.map)
  if (!perCell) return sampleRamp(spec, lane as number, reader, 0) ?? 0
  const size = isGrid(lane) ? lane : ctx.map ?? ctx
  const out = new Float32Array(size.width * size.height)
  for (let i = 0; i < out.length; i++) out[i] = sampleRamp(spec, compAt(lane, i, size.width), reader, i) ?? 0
  return gridOf(size.width, size.height, out)
}

registerGraphConversion({
  id: 'coded_to_number',
  order: 25,
  applies: (from, to) => isCoded(from.type) && domainOf(to.type) === 'number',
  resolve(from, to) {
    const label = graphTypeRegistry.get(from.type)?.label ?? from.type
    const steps = [to.type === 'bool' ? `on when not ${EMPTY_OF[from.type] ?? 'none'}` : `the ${label}'s code`]
    if ((graphTypeRegistry.get(to.type)?.lanes ?? 1) > 1) steps.push('copied to every lane')
    return { result: { type: to.type, rank: from.rank }, step: steps.join(', ') }
  },
  convert(value, _from, to) {
    const code = value.kind === 'tile' ? value.code : value.kind === 'biome' ? value.id : null
    if (code === null) return value
    const lane = to.type === 'bool' ? mapComp(code, (c) => (c !== 0 ? 1 : 0)) : code
    return numberValue(to.type, new Array<Comp>(graphTypeRegistry.get(to.type)?.lanes ?? 1).fill(lane))
  }
})
