import type { LucideIcon } from 'lucide-react'
import { affordancesOf, verbLabel, type Component, type Verb } from '@shared/game/core'
import type { ObjectLayerData } from '@shared/maps'

export interface VerbRunContext {
  world: string
  mapId: string
  character: string | null
  object: ObjectLayerData
  linkPath?: string[]
  onOpenScreen?: (screen: string) => void
}

export interface HeldVerbContext {
  name: string
  body: string
  sheet?: string
}

export interface VerbRunner<T extends Component> {
  icon: LucideIcon
  available?: (ctx: VerbRunContext) => boolean
  run?: (ctx: VerbRunContext, comp: T, verb: Verb) => void | Promise<void>
  runHeld?: (ctx: HeldVerbContext, comp: T, verb: Verb) => void | Promise<void>
}

export interface RunnableVerb {
  verb: Verb
  label: string
  icon: LucideIcon
  run: () => void | Promise<void>
}

interface Entry {
  owns: (comp: Component) => boolean
  runner: VerbRunner<Component>
}

const runners = new Map<string, Entry[]>()

export function registerVerbRunner<T extends Component>(id: string, Class: abstract new (...args: never[]) => T, runner: VerbRunner<T>): void {
  runners.set(id, [...(runners.get(id) ?? []), { owns: (comp) => comp instanceof Class, runner: runner as unknown as VerbRunner<Component> }])
}

const runnerFor = (id: string, comp: Component): Entry | null => runners.get(id)?.find((e) => e.owns(comp)) ?? null

export function runnableVerbs(comps: Component[], ctx: VerbRunContext): RunnableVerb[] {
  return affordancesOf(comps).flatMap(({ verb, comp }) => {
    const entry = runnerFor(verb.id, comp)
    const run = entry?.runner.run
    if (!entry || !run || entry.runner.available?.(ctx) === false) return []
    return [{ verb, label: verbLabel(verb, ctx.object.name), icon: entry.runner.icon, run: () => run(ctx, comp, verb) }]
  })
}

export function heldVerbs(comps: Component[], ctx: HeldVerbContext): RunnableVerb[] {
  return affordancesOf(comps).flatMap(({ verb, comp }) => {
    const entry = runnerFor(verb.id, comp)
    const run = entry?.runner.runHeld
    if (!entry || !run) return []
    return [{ verb, label: verbLabel(verb, ctx.name), icon: entry.runner.icon, run: () => run(ctx, comp, verb) }]
  })
}
