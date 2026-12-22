import { SignalPayload, type PayloadClass } from './SignalPayload'
import type { SignalDef } from './SignalDef'

const declared = new Map<string, SignalDef>()

/** Declares a signal; call it beside the code that emits it. */
export function registerSignal<P extends SignalPayload>(def: SignalDef<P>): SignalDef<P> {
  declared.set(def.id, def as unknown as SignalDef)
  return def
}

/** The declared signal, or null for an id nothing declares. */
export function signalDef(id: string): SignalDef | null {
  return declared.get(id) ?? null
}

export function signals(): SignalDef[] {
  return [...declared.values()]
}

/** Every signal whose payload is this class or extends it. */
export function signalsCarrying(payload: PayloadClass): SignalDef[] {
  return signals().filter((s) => s.payload === payload || s.payload.prototype instanceof payload)
}

/** The payload a signal named only by id carries, at its defaults. */
export function blankPayload(id: string): SignalPayload {
  const def = signalDef(id)
  return def ? new def.payload() : new SignalPayload()
}

export function signalLabel(id: string): string {
  return signalDef(id)?.label ?? id
}

/** Every payload field any declared signal carries, once each, with the signals that carry it. */
export function signalFields(): { id: string; label: string; description: string; signals: string[] }[] {
  const out = new Map<string, { id: string; label: string; description: string; signals: string[] }>()
  for (const s of signals()) {
    for (const [id, field] of Object.entries(s.payload.FIELDS)) {
      const seen = out.get(id) ?? { id, label: field.label, description: field.description, signals: [] }
      seen.signals.push(s.id)
      out.set(id, seen)
    }
  }
  return [...out.values()]
}
