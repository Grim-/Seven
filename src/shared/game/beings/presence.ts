/** A presence as stored in a save: its registered type plus that type's own fields. */
export interface PresenceRecord {
  type: string
  [field: string]: unknown
}

/** Where one Being is right now. Every Being has exactly one. */
export interface Presence {
  readonly type: string
  /** Where it stands inside the Being it is aboard (a map layer of that one's interior and a point in it). */
  deckSpot?(): import('../../maps').MapSpot
  spot?(): import('../../maps').WorldSpot
  /** The uid of the Being this one sits inside (held by, sealed in, aboard…), or null when it is inside no Being. */
  container(): string | null
  /** A short readable description of where it is, for logs and the DM. */
  at(): string
  toRecord(): PresenceRecord
}

/** A kind of presence. Each one registers itself from its own file. */
export interface PresenceType {
  readonly type: string
  readonly label: string
  /** Builds the presence from a stored record, or null when the record's fields are not valid for this type. */
  from(record: PresenceRecord): Presence | null
}

const types = new Map<string, PresenceType>()

export function registerPresence(type: PresenceType): void {
  types.set(type.type, type)
}

export function presenceTypes(): PresenceType[] {
  return [...types.values()]
}

/** The live presence for a stored record, or null when its type is unknown or its fields are invalid. */
export function presenceOf(raw: unknown): Presence | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const record = raw as PresenceRecord
  if (typeof record.type !== 'string') return null
  return types.get(record.type)?.from(record) ?? null
}
