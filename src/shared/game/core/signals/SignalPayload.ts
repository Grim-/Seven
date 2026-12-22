import type { PayloadField } from './PayloadField'

/** Builds a payload from the fields its class declares; unknown keys are type errors. */
export type PayloadInit<P extends SignalPayload> = Partial<Omit<P, keyof SignalPayload>>

export type PayloadClass<P extends SignalPayload = SignalPayload> = (new (init?: object) => P) & { readonly FIELDS: Record<string, PayloadField>; readonly LABEL: string }

/**
 * What a signal says. Subclasses declare their fields in `FIELDS` (spreading their parent's) and as `declare`d properties;
 * values start at each field's default and round-trip to plain data.
 */
export class SignalPayload {
  static readonly LABEL: string = 'Nothing'
  static readonly FIELDS: Record<string, PayloadField> = {}

  constructor(init: object = {}) {
    const fields = (this.constructor as PayloadClass).FIELDS
    const given = init as Record<string, unknown>
    const self = this as unknown as Record<string, unknown>
    for (const [key, field] of Object.entries(fields)) self[key] = key in given ? given[key] : field.default
  }

  static of<P extends SignalPayload>(this: new (init?: object) => P, init: PayloadInit<P>): P {
    return new this(init)
  }

  /** Its fields as plain data, for conditions, formulas, saving and IPC. */
  toData(): Record<string, unknown> {
    const self = this as unknown as Record<string, unknown>
    return Object.fromEntries(Object.keys((this.constructor as PayloadClass).FIELDS).map((key) => [key, self[key]]))
  }
}
