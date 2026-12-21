import { binaryOf, fieldFromBinary } from 'agent_map_gen'
import type { MapInputSpec, GraphNodeIO, GraphNodeResult, MapOutputSpec, PortType } from '@shared/graphTypes'
import { MapNodeDef } from '@shared/extensions/mapGen/nodes'
import { eachField, intPickIn, pickIn, rangeIn } from '../io'
import { sameAsIn } from '../polyIn'
import { PolyPort } from '../ports'

function runAutomataPass(grid: Uint8Array, w: number, h: number, worker: string, chance: number, seed: number): Uint8Array {
  const next = new Uint8Array(grid)
  let rng = (seed ^ 0x517cc1b7) >>> 0
  const rand = () => {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0
    return rng / 4294967296
  }
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const idx = y * w + x
      const on = grid[idx] > 0
      let walls8 = 0
      let walls4 = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((dx === 0 && dy === 0) || grid[(y + dy) * w + (x + dx)] !== 0) continue
          walls8++
          if (dx === 0 || dy === 0) walls4++
        }
      }
      if (worker.includes('erode') || worker.includes('fill') || worker.includes('gap')) {
        if (on && walls8 >= 5 && rand() <= chance) next[idx] = 0
      } else if (worker.includes('widen') || worker.includes('alcove')) {
        if (!on && walls4 <= 2 && rand() <= chance) next[idx] = 1
      } else if (worker.includes('island') || worker.includes('remove')) {
        if (!on && walls4 < 2 && rand() <= chance) next[idx] = 1
      } else if (worker.includes('natural') || worker.includes('cavern') || worker.includes('cave')) {
        if (on && walls8 >= 5 && rand() <= chance) next[idx] = 0
        else if (!on && walls8 <= 3 && rand() <= chance * 0.75) next[idx] = 1
      } else if (!on && walls8 <= 3 && rand() <= chance) next[idx] = 1
      else if (on && walls8 >= 6 && rand() <= chance) next[idx] = 0
    }
  }
  return next
}

/** The node of one cellular automata rule from `agent_map_gen`'s `BUILTIN_AUTOMATA`. */
export class AutomataNode extends MapNodeDef {
  readonly id: string
  readonly label: string
  readonly description: string
  readonly order: number
  readonly group = 'Mask & Shape Ops'
  readonly seeded = true
  readonly inputs: readonly MapInputSpec[] = [
    new PolyPort('in', 'Shape', { hint: '0.5 or more is solid.' }),
    rangeIn('iterations', 'Iterations', [1, 3], { min: 1, max: 8, step: 1 }, 'Automata'),
    rangeIn('chance', 'Apply Chance', [0.55, 0.85], { min: 0, max: 1, step: 0.05 }, 'Automata')
  ]
  readonly outputs: readonly MapOutputSpec[] = [new PolyPort('out', 'Shape', { hint: 'The reworked shape: 1 solid, 0 open.' })]

  constructor(
    private readonly rule: string,
    label: string,
    index: number
  ) {
    super()
    this.id = `automata_${rule}`
    this.label = label
    this.order = 150 + index
    this.description = `Cellular automata, ${label.toLowerCase()}: reworks a shape cell by cell from its neighbours (0.5 or more counts as solid). Each lane of a number, or each continuous channel of a Map, is reworked on its own.`
  }

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    return sameAsIn(inputs, 'out')
  }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const worker = this.rule.toLowerCase()
    const iterations = intPickIn(io, 'iterations', 2)
    const chance = pickIn(io, 'chance', 0.7)
    const out = eachField(io, io.input('in'), (values, w, h) => {
      let grid = binaryOf(values)
      for (let i = 0; i < iterations; i++) grid = runAutomataPass(grid, w, h, worker, chance, io.seed + i * 97)
      return fieldFromBinary(grid)
    })
    return out ? { out } : {}
  }
}
