import type { LucideIcon } from 'lucide-react'
import { affordancesOf, GameEntity, verbLabel, type Component, type Verb } from '@shared/game/core'
import { isProvidesViews } from '@shared/game/interfaces'
import type { PieceView } from '@shared/game/views'
import type { ObjectLayerData } from '@shared/maps'
import { openPieceView, pieceViewIcon } from '../pieceViews'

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
  image?: string | null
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

/** A verb Play offers for a thing: provided either by `ProvidesViews` (on a piece or the thing itself) or by a piece's verb runner. */
export interface OfferedVerb {
  verb: Verb
  comp: Component | null
  view?: PieceView
  label: string
  icon: LucideIcon
  runner?: VerbRunner<Component>
}

export type VerbSource = GameEntity | Component[]

function unpackSource(source: VerbSource): { comps: Component[]; ownViews: PieceView[] } {
  if (source instanceof GameEntity) {
    return { comps: source.comps, ownViews: source.ownViews() }
  }
  return { comps: source, ownViews: [] }
}

function viewVerb(view: PieceView): Verb {
  return {
    id: `view:${view.kind}`,
    key: `view:${view.id}`,
    label: view.label,
    rank: view.rank,
    ...(view.subject ? { subject: view.subject } : {})
  }
}

export function offeredVerbs(source: VerbSource, name: string): OfferedVerb[] {
  const { comps, ownViews } = unpackSource(source)
  const viewComps = new Set<Component>()
  const fromViews: OfferedVerb[] = []

  for (const comp of comps) {
    if (!isProvidesViews(comp)) continue
    const views = comp.views()
    if (!views.length) continue
    viewComps.add(comp)
    for (const view of views) {
      const verb = viewVerb(view)
      fromViews.push({
        verb,
        comp,
        view,
        label: verbLabel(verb, name),
        icon: pieceViewIcon(view)
      })
    }
  }

  for (const view of ownViews) {
    const verb = viewVerb(view)
    fromViews.push({
      verb,
      comp: null,
      view,
      label: verbLabel(verb, name),
      icon: pieceViewIcon(view)
    })
  }

  const nonViewComps = comps.filter((c) => !viewComps.has(c))
  const fromRunners: OfferedVerb[] = affordancesOf(nonViewComps).flatMap(({ verb, comp }) => {
    const entry = runnerFor(verb.id, comp)
    return entry && (entry.runner.run || entry.runner.runHeld)
      ? [{ verb, comp, label: verbLabel(verb, name), icon: entry.runner.icon, runner: entry.runner }]
      : []
  })

  const combined = [...fromViews, ...fromRunners].sort((a, b) => a.verb.rank - b.verb.rank)
  const seen = new Set<string>()
  return combined.filter((item) => {
    const key = item.verb.key ?? item.verb.id
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function runnableVerbs(source: VerbSource, ctx: VerbRunContext): RunnableVerb[] {
  return offeredVerbs(source, ctx.object.name).flatMap(({ verb, comp, view, label, icon, runner }) => {
    if (view) {
      return [
        {
          verb,
          label,
          icon,
          run: () => openPieceView(view, { kind: 'object', world: ctx.world, mapId: ctx.mapId, object: ctx.object, character: ctx.character })
        }
      ]
    }
    const run = runner?.run
    if (!comp || !runner || !run || runner.available?.(ctx) === false) return []
    return [{ verb, label, icon, run: () => run(ctx, comp, verb) }]
  })
}

export function heldVerbs(source: VerbSource, ctx: HeldVerbContext): RunnableVerb[] {
  return offeredVerbs(source, ctx.name).flatMap(({ verb, comp, view, label, icon, runner }) => {
    if (view) {
      return [
        {
          verb,
          label,
          icon,
          run: () => openPieceView(view, { kind: 'held', name: ctx.name, body: ctx.body, sheet: ctx.sheet, image: ctx.image })
        }
      ]
    }
    const run = runner?.runHeld
    if (!comp || !runner || !run) return []
    return [{ verb, label, icon, run: () => run(ctx, comp, verb) }]
  })
}
