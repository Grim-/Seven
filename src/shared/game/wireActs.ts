import type { StoryboardBinding } from './storyboards'
import type { WireSignal } from './core/wires'

export interface WireChoices {
  signals: WireSignal[]
  verbs: { id: string; label: string }[]
}

export interface WireAct {
  signal?: string
  verb?: string
  body?: StoryboardBinding
  flag?: string
  value?: string
  type: string
}

export interface WireActKind {
  type: string
  label: string
  make?(): WireAct
  choices?(target: WireChoices): { label: string; act: WireAct }[]
  accepts?(act: WireAct, source: string[]): string[]
  describe(act: WireAct, incoming: string): string
}

const kinds = new Map<string, WireActKind>()

export function registerWireActKind(kind: WireActKind): void {
  kinds.set(kind.type, kind)
}

export function wireActKinds(): WireActKind[] {
  return [...kinds.values()]
}

export function wireActKind(type: string): WireActKind | null {
  return kinds.get(type) ?? null
}

export const actText = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

registerWireActKind({
  type: 'signal',
  label: 'Forward unchanged',
  choices: ({ signals }) => signals.map(({ label, signal }) => ({ label, act: { type: 'signal', signal } })),
  accepts: (act, source) => act.signal ? [act.signal] : source,
  make: () => ({ type: 'signal', signal: '' }),
  describe: (act, incoming) => actText(act.signal) || incoming
})

registerWireActKind({
  type: 'flag',
  label: 'Set its own flag',
  make: () => ({ type: 'flag', flag: '', value: 'true' }),
  describe: (act) => (actText(act.value) ? `${actText(act.flag)} = ${actText(act.value)}` : `clear ${actText(act.flag)}`)
})

export const ALL_SIGNALS = '*'

registerWireActKind({
  type: 'verb',
  label: 'Do verb',
  choices: ({ verbs }) => verbs.map(({ id, label }) => ({ label, act: { type: 'verb', verb: id } })),
  describe: act => actText(act.verb)
})

registerWireActKind({
  type: 'body',
  label: 'Open as storyboard',
  make: () => ({ type: 'body', body: {} }),
  describe: () => 'Storyboard'
})

export const wireChoiceKey = (act: WireAct) => act.type + ':' + (act.signal ?? act.verb ?? '')

export function wireChoices(target: WireChoices) {
  return wireActKinds().flatMap(kind => {
    const base = kind.make?.()
    const choices = kind.choices?.(target) ?? []
    if (base) choices.push({ label: kind.label, act: base })
    return choices.map(({ label, act }) => ({ label, act, group: kind.label, value: wireChoiceKey(act) }))
  })
}
