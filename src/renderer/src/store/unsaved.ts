import { create } from 'zustand'

/** Something changed and not saved, which leaving where it is open would lose. */
export interface UnsavedWork {
  /** What it is called, in the question. */
  readonly name: string
  /** The window (or view) it is open in; null when it is in none. */
  readonly where: string | null
  /** What it is part of (its library entry, say): deleting any of these deletes the changes too, so it asks nothing. */
  readonly partOf?: readonly { kind: string; id: string }[]
  /** Saves it; false when it could not be saved (told to the user already), so nothing is left. */
  save(): Promise<boolean>
  /** Lets the changes go. */
  discard(): void
}

/** The question being asked: what is not saved, and what goes on once it is answered. */
export interface Leaving {
  works: ReadonlyMap<string, UnsavedWork>
  then: readonly (() => void)[]
  saving: boolean
}

type Leaves = (work: UnsavedWork, key: string) => boolean

const held = new Map<string, UnsavedWork>()
const listeners = new Set<(any: boolean) => void>()

export const useLeaving = create<{ leaving: Leaving | null }>(() => ({ leaving: null }))

/** Holds `work` as not saved under `key`; null once it is saved, let go or closed. */
export function holdUnsaved(key: string, work: UnsavedWork | null): void {
  const had = held.size > 0
  if (work) held.set(key, work)
  else held.delete(key)
  const has = held.size > 0
  if (had !== has) for (const changed of [...listeners]) changed(has)
}

/** Calls `changed` with whether anything is unsaved: now, and each time that changes. Returns how to stop. */
export function listenUnsaved(changed: (any: boolean) => void): () => void {
  listeners.add(changed)
  changed(held.size > 0)
  return () => void listeners.delete(changed)
}

/**
 * Goes on with `then` once nothing that `leaves` picks is unsaved: at once when nothing is, else after asking the user to
 * save it or not (`UnsavedWorkHost`). Cancelled, `then` never runs. What is left while the question is open waits for the
 * same answer, so one click that changes several places asks once.
 */
export function leaveUnsaved(leaves: Leaves, then: () => void): void {
  const found = [...held].filter(([key, work]) => leaves(work, key))
  const { leaving } = useLeaving.getState()
  if (!leaving && !found.length) return then()
  useLeaving.setState({ leaving: { works: new Map([...(leaving?.works ?? []), ...found]), then: [...(leaving?.then ?? []), then], saving: leaving?.saving ?? false } })
}

/** As `leaveUnsaved` for everything open in a window (or view). */
export const leaveWindow = (id: string | null, then: () => void): void => leaveUnsaved((work) => id !== null && work.where === id, then)

/** As `leaveUnsaved` for one editor's changes. */
export const leaveKey = (key: string, then: () => void): void => leaveUnsaved((_, held) => held === key, then)

/** As `leaveUnsaved` for everything there is, before Seven quits. */
export const leaveEverything = (then: () => void): void => leaveUnsaved(() => true, then)

/** Something is about to be deleted: its changes go with it, unasked. */
export function forgetUnsaved(kind: string, id: string): void {
  for (const [key, work] of [...held]) {
    if (!work.partOf?.some((of) => of.kind === kind && of.id === id)) continue
    work.discard()
    holdUnsaved(key, null)
  }
}

function goOn({ works }: Leaving): void {
  // Read again: something else may have been left meanwhile.
  const then = useLeaving.getState().leaving?.then ?? []
  for (const key of works.keys()) holdUnsaved(key, null)
  useLeaving.setState({ leaving: null })
  for (const step of then) step()
}

/** The answer Save: saves everything asked about, then goes on; stays when something could not be saved. */
export async function saveAndLeave(): Promise<void> {
  const { leaving } = useLeaving.getState()
  if (!leaving || leaving.saving) return
  useLeaving.setState({ leaving: { ...leaving, saving: true } })
  try {
    for (const work of leaving.works.values()) {
      if (!(await work.save())) return useLeaving.setState({ leaving: null })
    }
  } catch (err) {
    useLeaving.setState({ leaving: null })
    throw err
  }
  goOn(leaving)
}

/** The answer Don't save. */
export function discardAndLeave(): void {
  const { leaving } = useLeaving.getState()
  if (!leaving || leaving.saving) return
  for (const work of leaving.works.values()) work.discard()
  goOn(leaving)
}

/** The answer Cancel: everything stays as it is. */
export function stay(): void {
  if (!useLeaving.getState().leaving?.saving) useLeaving.setState({ leaving: null })
}
