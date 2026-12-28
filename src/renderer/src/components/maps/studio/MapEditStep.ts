import type { MapData } from '@shared/maps'
import type { EditorCommand } from '../../../lib/commandHistory'
import type { MapLens } from '../useHeldDraft'

type Fields = Record<string, unknown>

const isRecord = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v)

/** `now` with the entries that differ between `from` and `to` as `to` has them; every other entry stays as it is now. */
function entriesBack(now: Fields, from: Fields, to: Fields): Fields {
  const next = { ...now }
  for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) {
    if (from[key] === to[key]) continue
    if (key in to) next[key] = to[key]
    else delete next[key]
  }
  return next
}

/** As `entriesBack` for a value's fields but `except`; a field holding a record (doors, regions by cell) goes back entry by entry. */
function fieldsBack<V extends object>(now: V, from: V, to: V, except: ReadonlySet<unknown>): V {
  const [n, f, t] = [now as Fields, from as Fields, to as Fields]
  const next: Fields = { ...n }
  for (const key of new Set([...Object.keys(f), ...Object.keys(t)])) {
    if (f[key] === t[key] || except.has(key)) continue
    const byEntry = (isRecord(f[key]) || isRecord(t[key])) && [n[key], f[key], t[key]].every((v) => v === undefined || isRecord(v))
    if (byEntry) next[key] = entriesBack((n[key] ?? {}) as Fields, (f[key] ?? {}) as Fields, (t[key] ?? {}) as Fields)
    else if (key in t) next[key] = t[key]
    else delete next[key]
  }
  return next as V
}

const LAYERS: ReadonlySet<unknown> = new Set(['layers'])

/**
 * `now` with what differs between `from` and `to` as `to` has it. The map's layers go back whole (their chunks are shared
 * by identity, so the held map changes only the chunks that differ); everything else changes only where the two differ.
 */
export function editTakenBack<T extends object>(lens: MapLens<T>, now: T, from: T, to: T): T {
  const [nowMap, fromMap, toMap] = [lens.map(now), lens.map(from), lens.map(to)]
  const map: MapData = { ...fieldsBack(nowMap, fromMap, toMap, LAYERS), layers: toMap.layers }
  if ((nowMap as unknown) === now) return lens.withMap(now, map)
  const holdsMap = new Set(Object.keys(now).filter((key) => (now as Fields)[key] === nowMap))
  return lens.withMap(fieldsBack(now, from, to, holdsMap), map)
}

/** Where an edit step reads and changes what is edited. */
export interface MapEditHost<T> {
  lens: MapLens<T>
  latest(): T
  /** Changes it from as it is now; nothing grows to hold what comes back. */
  change(next: (now: T) => T): void
}

/**
 * One undo step of a studio editing a map: made as the edit begins, and told (`saw`) what each change of the edit made,
 * so a stroke of many changes is one step. Taking it back changes only what the edit changed.
 */
export class MapEditStep<T extends object> implements EditorCommand {
  private readonly before: T
  private after: T | null = null
  /** The step this one was joined to. */
  private joined: MapEditStep<T> | null = null

  constructor(
    readonly label: string,
    private readonly host: MapEditHost<T>,
    readonly mergeKey?: string
  ) {
    this.before = host.latest()
  }

  /** The edit made this. */
  saw(value: T): void {
    if (this.joined) this.joined.saw(value)
    else this.after = value
  }

  /** A later change of the same edit joins this step: what was there before it stays this step's. */
  mergeWith(next: EditorCommand): EditorCommand {
    if (next instanceof MapEditStep) {
      const later = next as MapEditStep<T>
      if (later.after) this.after = later.after
      later.joined = this
    }
    return this
  }

  undo(): void {
    const { lens, latest } = this.host
    // The edit changed nothing (erasing over something locked): nothing to take back.
    if (!this.after) return
    // The layers as they are now (with the chunks read since) are what is put on again.
    const after = lens.withMap(this.after, { ...lens.map(this.after), layers: lens.map(latest()).layers })
    this.after = after
    this.host.change((current) => editTakenBack(lens, current, after, this.before))
  }

  execute(): void {
    const { after } = this
    if (after) this.host.change((current) => editTakenBack(this.host.lens, current, this.before, after))
  }
}
