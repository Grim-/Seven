import { componentTypes, registerCondition, type ConditionContext, type ConditionDef, type ParamSpec } from '../core'

export interface ConditionKindMeta {
  kind: string
  label: string
  description: string
}

export type SentencePart = string | { key: string; spec: ParamSpec }

export interface ConditionKind extends ConditionKindMeta {
  sentence: () => SentencePart[]
  make: () => ConditionDef
  explain: (def: ConditionDef) => string
  check: (def: ConditionDef, ctx: ConditionContext) => boolean
}

const kinds = new Map<string, ConditionKind>()

export function registerConditionKind(kind: ConditionKind): void {
  kinds.set(kind.kind, kind)
  registerCondition(kind.kind, kind.check, () => Object.fromEntries(kind.sentence().flatMap((part) => (typeof part === 'string' ? [] : [[part.key, part.spec]]))))
}

export function registeredConditionKinds(): ConditionKind[] {
  return [...kinds.values()]
}

export function registeredConditionKind(kind: string): ConditionKind | undefined {
  return kinds.get(kind)
}

export function componentTypeSpec(description: string): ParamSpec {
  return { kind: 'choice', choices: componentTypes().map((c) => c.type).sort(), default: '', description }
}
