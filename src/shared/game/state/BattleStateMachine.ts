import type { Point } from '../../shapes'
import type { BattleActionImpact, BattleArenaConfig, BattleLogType, BattleVictorySummary } from './battle'

export interface CombatAttack {
  id: string
  name: string
  range: number
  damage: string
}

export interface Combatant {
  id: string
  name: string
  sheet?: string
  image?: string | null
  isPlayer: boolean
  isAlly?: boolean
  initiative: number
  hp: { cur: number; max: number }
  ac: number
  speedMax: number
  at?: Point
  attacks: CombatAttack[]
  faction?: string | null
}

export interface ActionEconomy {
  actionUsed: boolean
  bonusActionUsed: boolean
  reactionUsed: boolean
  isDodging: boolean
}

export interface CombatLogEntry {
  id: string
  round: number
  actorId: string
  actorName: string
  text: string
  type: BattleLogType
  timestamp: number
  abilityName?: string
  impacts?: BattleActionImpact[]
}

export interface BattleState {
  id: string
  placeKey?: string | null
  placeName?: string | null
  backdropImage?: string | null
  round: number
  queue: Combatant[]
  activeTurnIndex: number
  economy: ActionEconomy
  status: 'active' | 'victory' | 'defeat' | 'fled'
  logs: CombatLogEntry[]
  victorySummary?: BattleVictorySummary | null
  hasSnapshot?: boolean
  arena?: BattleArenaConfig | null
}
