import type { PlacedRef } from '../../effects'
import type { MapSpot, WorldMapUse, WorldSpot } from '../../maps'
import { swapParamRefs } from '../core/paramKinds'
import { resolveParams, type ParamSchema } from '../core/params'
import type { Passage } from '../interfaces/Passage'
import type { GameSave } from '../save'

/** A destination as stored and wired: its registered type plus that type's own fields. */
export interface DestinationRecord {
  type: string
  [field: string]: unknown
}

/** What a destination asks of the world in play. */
export interface DestinationContext {
  save: GameSave
  /** One of the world's maps as it is in play: by its own id, else the world's map made from that Map Studio map. */
  use(map: string): WorldMapUse | null
  uses(): readonly WorldMapUse[]
  places(): Record<string, Record<string, unknown>>
  /** Where arrivals to a map stand. */
  arrival(map: string): MapSpot
  /** The space inside a vessel or container: where those going in stand. */
  inside(host: string): WorldSpot | null
  /** Where a vessel or container is now: where those coming out stand. */
  outside(host: string): WorldSpot | null
}

/** Where someone ends up. */
export interface Landing {
  /** The spot they stand on; null for a Place with a scene and no map. */
  at: WorldSpot | null
  /** The Place they are now at, null for none; left out, it stays as it was. */
  where?: string | null
  /** The Place whose map they are in; null out in the open. */
  inside: string | null
  /** The vessel or container they are now in. */
  host?: string
  /** Where their way back leads, when it isn't the spot they left. */
  returnTo?: WorldSpot
  /** They went back the way they came. */
  back?: boolean
  /** Those going together stand side by side rather than on one spot. */
  spread?: boolean
}

/** Nobody can go there; the message says why. */
export class CrossingError extends Error {}

/** Somewhere to go. Each kind is one class in its own file in `destinations/`. */
export abstract class Destination {
  static readonly type: string
  static readonly LABEL: string
  static readonly ICON: string
  static readonly DESCRIPTION: string
  static readonly PARAMS: ParamSchema = {}

  constructor(readonly params: Record<string, unknown>) {}

  /** Where `who` would stand. Throws a `CrossingError` when they can't go there. */
  abstract land(ctx: DestinationContext, who: string, group: readonly string[]): Landing

  /** Where it leads, in a few words. */
  abstract words(ctx: DestinationContext): string

  /** The placed thing gone through to get there (a door), which hears it first. */
  thing(_ctx: DestinationContext): PlacedRef | null {
    return null
  }

  /** What the way there asks: how long it takes, and whether it is sealed. */
  passage(_ctx: DestinationContext): Passage | null {
    return null
  }

  protected text(key: string): string {
    return String(this.params[key] ?? '').trim()
  }

  toRecord(): DestinationRecord {
    return { ...this.params, type: (this.constructor as DestinationClass).type }
  }
}

export interface DestinationClass {
  new (params: Record<string, unknown>): Destination
  readonly type: string
  readonly LABEL: string
  readonly ICON: string
  readonly DESCRIPTION: string
  readonly PARAMS: ParamSchema
}

const classes = new Map<string, DestinationClass>()

export function registerDestination(Class: DestinationClass): void {
  classes.set(Class.type, Class)
}

export const destinationClasses = (): DestinationClass[] => [...classes.values()]
export const destinationClass = (type: string): DestinationClass | undefined => classes.get(type)

/** The live destination for a stored record; null when its type is unknown. */
export function destinationOf(raw: unknown): Destination | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const { type, ...fields } = raw as DestinationRecord
  const Class = typeof type === 'string' ? classes.get(type) : undefined
  return Class ? new Class(resolveParams(Class.PARAMS, fields)) : null
}

export const cleanDestination = (raw: unknown): DestinationRecord | null => destinationOf(raw)?.toRecord() ?? null

/** A stored destination with each library entry it names swapped for what `entry` gives; the same record when none changes. */
export function repointDestination(record: DestinationRecord, entry: (id: string, kind: string) => string): DestinationRecord {
  const same = (kept: unknown) => kept
  const swap = { entry, components: same, conditions: same, board: same }
  let next = record
  for (const [key, spec] of Object.entries(classes.get(record.type)?.PARAMS ?? {})) {
    const value = swapParamRefs(spec, record[key], swap)
    if (JSON.stringify(value) !== JSON.stringify(record[key])) next = { ...next, [key]: value }
  }
  return next
}

/** Someone's name for a Place. */
export const nameOfPlace = (ctx: DestinationContext, place: string): string => String(ctx.places()[place]?.Name || place)
