import type { EffectOutcome } from '@shared/effects'

type Waiting = (outcome: EffectOutcome) => void

let open = 0
let waiting: Waiting[] = []

/**
 * Leaves something until everyone the running effects hold is saved. For what changes characters by itself (a rest, a
 * fight): done sooner, it would be overwritten by the copies those effects still hold.
 */
export function onceSettled(act: Waiting): void {
  waiting.push(act)
}

/** Runs effects, which may run others, and does what was left until later once the outermost of them is through. */
export function settling(work: () => EffectOutcome): EffectOutcome {
  const before = waiting.length
  let outcome: EffectOutcome
  open++
  try {
    outcome = work()
  } catch (err) {
    waiting.length = before
    throw err
  } finally {
    open--
  }
  if (open || !waiting.length) return outcome
  const due = waiting
  waiting = []
  const failed: unknown[] = []
  for (const act of due) {
    try {
      act(outcome)
    } catch (err) {
      failed.push(err)
    }
  }
  // One that cannot be done stops none of the others; the caller still hears of it.
  if (failed.length) throw failed[0]
  return outcome
}
