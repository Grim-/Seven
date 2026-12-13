import type { InteractionKey } from '@shared/game/components/InteractionPoint'
import type { LucideIcon } from 'lucide-react'
import type { Catalog, EntityRecord } from '@shared/game/core'
import type { effectiveNpcRoles } from '@shared/game/npcRoles'
import type { WorldNpc } from '@shared/worldNpcs'

export type TargetActionTone = 'primary' | 'accent' | 'cyan' | 'quiet' | 'danger'

export interface TargetActionHandlers {
  talk?: () => void
  trade?: (npc: WorldNpc) => void
  inn?: (npc: WorldNpc) => void
  approach?: () => void
  inspect?: () => void
  loot?: () => void
  engage?: () => void
}

export interface TargetActionContext {
  npc: WorldNpc | null
  roles: ReturnType<typeof effectiveNpcRoles>
  alive: boolean
  isCreature: boolean
  isPartyMember: boolean
  game: EntityRecord | null | undefined
  catalog: Catalog | null
  on: TargetActionHandlers
}

export interface TargetAction {
  id: string
  rank: number
  icon: LucideIcon
  tone: TargetActionTone
  menu: boolean
  title?: string
  label: (ctx: TargetActionContext) => string
  short: (ctx: TargetActionContext) => string
  offered: (ctx: TargetActionContext) => boolean
  run: (ctx: TargetActionContext) => void
}

export interface ReadyTargetAction {
  interaction?: InteractionKey
  action: TargetAction
  label: string
  short: string
  run: () => void
}

export function readyAction(id: string, rank: number, icon: LucideIcon, label: string, run: () => void): ReadyTargetAction {
  return {
    action: { id, rank, icon, tone: 'quiet', menu: true, label: () => label, short: () => label, offered: () => true, run },
    label,
    short: label,
    run
  }
}

const actions = new Map<string, TargetAction>()

export function registerTargetAction(action: TargetAction): void {
  actions.set(action.id, action)
}

export function targetActions(ctx: TargetActionContext): ReadyTargetAction[] {
  return [...actions.values()]
    .filter((a) => a.offered(ctx))
    .sort((a, b) => a.rank - b.rank)
    .map((action) => ({ action, label: action.label(ctx), short: action.short(ctx), run: () => action.run(ctx) }))
}
