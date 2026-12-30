import { dataIn, type LogicNodeIO, type LogicRuntimeServices, type PieceRun } from '../../../../extensions/logicBoards/nodes'
import type { MapInputSpec } from '../../../../graphTypes'
import { Choices, type Choice } from './Choices'
import { runPieces, targetOf } from './outcome'

interface RollsFor extends Choice {
  /** Before the next target is done. */
  between(io: LogicNodeIO): void
  /** What the dice of every target are rolled from; none when each rolls its own. */
  diceSeed(io: LogicNodeIO): string | undefined
}

const EACH: RollsFor = { value: 'each', label: 'one for each target', between: (io) => io.nextTurn(), diceSeed: () => undefined }
const SHARED: RollsFor = { value: 'same', label: 'the same for all', between: () => undefined, diceSeed: (io) => `${io.nodeId}:${io.env.random()}` }

const ROLLS = new Choices<RollsFor>('rolls', 'Rolls', [EACH, SHARED], EACH.value, {
  optional: true,
  hint: 'When Target is a Group: whether dice are rolled again for each of them, or once for everyone'
})

/** Whether a Group shares its dice: the input of an action done with `onEach` or `runPiecesOn` that can hold a roll. */
export const ROLLS_IN: MapInputSpec = ROLLS.input

/** The Target input of an action that can be done to one or to a whole Group: read it with `targetsOf`. */
export const targetsIn = (hint = 'One character or object, or a Group: then it is done to each of them'): MapInputSpec =>
  dataIn('target', 'Target', 'targets', { wireOnly: true, hint })

/** Everyone in the Group wired to Target; null when no Group is. One with nobody in it is no mistake: `label` says there was nothing to do. */
export function targetGroup(io: LogicNodeIO, label: string): readonly string[] | null {
  const wired = io.input('target')
  if (wired?.kind !== 'entityList') return null
  if (!wired.ids.length) io.note(`${label}: nobody is in the Group`, 'info')
  return wired.ids
}

/** Everyone wired to Target, one or a Group; none once `label` has said why. */
export function targetsOf(io: LogicNodeIO, label: string): readonly string[] {
  return targetGroup(io, label) ?? [targetOf(io, label)].filter(Boolean)
}

/** Does `act` for each of `targets` in turn, rolling as Rolls says. `act` reads the inputs that may hold a roll itself, so each target gets its own. */
export function onEach<T>(io: LogicNodeIO, targets: readonly string[], act: (id: string, diceSeed: string | undefined) => T): T[] {
  const rolls = (io.input(ROLLS_IN.id) && ROLLS.picked(io)) || EACH
  const seed = rolls.diceSeed(io)
  return targets.map((id, i) => {
    if (i) rolls.between(io)
    return act(id, seed)
  })
}

/** Pieces to run on one target. */
type RunOnOne = Pick<PieceRun, 'defs'> & Partial<Omit<PieceRun, 'target' | 'diceSeed'>>

/**
 * Runs pieces on each of `targets`: what came of them all. `read` gives the pieces for the next one, or null (having said
 * why) when there is nothing to run. One that could not be done stops none of the rest.
 */
export function runPiecesOn(io: LogicNodeIO, targets: readonly string[], read: () => RunOnOne | null): ReturnType<LogicRuntimeServices['runPieces']> {
  const ran = onEach(io, targets, (target, diceSeed) => {
    const run = read()
    return run ? [runPieces(io, { ...run, target, ...(diceSeed ? { diceSeed } : {}) })] : []
  }).flat()
  return {
    ok: ran.every((r) => r.ok),
    summary: ran.map((r) => r.summary).join(' '),
    heard: [...new Set(ran.flatMap((r) => r.heard))],
    results: ran.flatMap((r) => r.results)
  }
}
