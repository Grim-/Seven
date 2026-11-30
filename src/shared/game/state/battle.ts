import type { EntityRecord } from '../core/GameEntity'
import type { Standing } from '../../maps'

export type BattleSide = 'party' | 'ally' | 'hostile'
export type BattleParticipantKind = 'sheet' | 'creature'
export type BattleStatus = 'active' | 'victory' | 'defeat' | 'fled'
export type BattleLogType = 'attack' | 'damage' | 'heal' | 'turn' | 'parley' | 'info' | 'death'
export type BattleImpactKind = 'damage' | 'heal' | 'buff' | 'miss' | 'death' | 'info'

export interface BattleSnapshot {
  takenAt: number
  clockTime: number
  map: string
  records: Record<string, EntityRecord>
  stand: Record<string, Standing>
}

export interface BattleLootDrop {
  id: string
  label: string
  count: number
}

export interface BattleVictorySummary {
  xpAwarded: number
  goldAwarded: number
  items: BattleLootDrop[]
  defeatedNames: string[]
}

export interface BattleActionImpact {
  targetId: string
  targetName: string
  kind: BattleImpactKind
  amount?: number
  crit?: boolean
  label?: string
}

export interface BattleParticipant {
  id: string
  kind: BattleParticipantKind
  faction: string
  side: BattleSide
  initiative: number
}

export interface TurnEconomy {
  actionUsed: boolean
  bonusActionUsed: boolean
  reactionUsedBy: Record<string, boolean>
}

export interface BattleLogEntry {
  id: string
  round: number
  actorId: string
  actorName: string
  type: BattleLogType
  text: string
  timestamp: number
  abilityName?: string
  impacts?: BattleActionImpact[]
}

export interface BattleRecord {
  id: string
  map: string
  placeKey?: string | null
  placeName?: string | null
  backdropImage?: string | null
  round: number
  activeIndex: number
  status: BattleStatus
  queue: BattleParticipant[]
  economy: TurnEconomy
  logs: BattleLogEntry[]
  snapshot?: BattleSnapshot | null
  victorySummary?: BattleVictorySummary | null
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

const SIDES = new Set<BattleSide>(['party', 'ally', 'hostile'])
const KINDS = new Set<BattleParticipantKind>(['sheet', 'creature'])
const STATUSES = new Set<BattleStatus>(['active', 'victory', 'defeat', 'fled'])
const LOG_TYPES = new Set<BattleLogType>(['attack', 'damage', 'heal', 'turn', 'parley', 'info', 'death'])
const IMPACT_KINDS = new Set<BattleImpactKind>(['damage', 'heal', 'buff', 'miss', 'death', 'info'])

function cleanParticipant(raw: unknown): BattleParticipant | null {
  const v = obj(raw)
  const id = str(v.id)
  if (!id) return null
  return {
    id,
    kind: KINDS.has(v.kind as BattleParticipantKind) ? (v.kind as BattleParticipantKind) : 'creature',
    faction: str(v.faction),
    side: SIDES.has(v.side as BattleSide) ? (v.side as BattleSide) : 'hostile',
    initiative: num(v.initiative, 0)
  }
}

function cleanEconomy(raw: unknown): TurnEconomy {
  const v = obj(raw)
  const reactions: Record<string, boolean> = {}
  for (const [k, used] of Object.entries(obj(v.reactionUsedBy))) reactions[k] = used === true
  return {
    actionUsed: v.actionUsed === true,
    bonusActionUsed: v.bonusActionUsed === true,
    reactionUsedBy: reactions
  }
}

function cleanImpact(raw: unknown): BattleActionImpact | null {
  const v = obj(raw)
  const targetId = str(v.targetId)
  if (!targetId) return null
  const amount = typeof v.amount === 'number' && Number.isFinite(v.amount) ? v.amount : undefined
  const label = str(v.label) || undefined
  return {
    targetId,
    targetName: str(v.targetName) || targetId,
    kind: IMPACT_KINDS.has(v.kind as BattleImpactKind) ? (v.kind as BattleImpactKind) : 'info',
    ...(amount !== undefined ? { amount } : {}),
    ...(v.crit === true ? { crit: true } : {}),
    ...(label ? { label } : {})
  }
}

function cleanLog(raw: unknown): BattleLogEntry | null {
  const v = obj(raw)
  const text = str(v.text)
  if (!text) return null
  const abilityName = str(v.abilityName) || undefined
  const impacts = Array.isArray(v.impacts) ? v.impacts.map(cleanImpact).filter((x): x is BattleActionImpact => x !== null) : []
  return {
    id: str(v.id) || crypto.randomUUID(),
    round: Math.max(1, num(v.round, 1)),
    actorId: str(v.actorId),
    actorName: str(v.actorName),
    type: LOG_TYPES.has(v.type as BattleLogType) ? (v.type as BattleLogType) : 'info',
    text,
    timestamp: num(v.timestamp, 0),
    ...(abilityName ? { abilityName } : {}),
    ...(impacts.length ? { impacts } : {})
  }
}

function cleanVictorySummary(raw: unknown): BattleVictorySummary | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = obj(raw)
  const items = Array.isArray(v.items)
    ? v.items
        .map((item) => {
          const iv = obj(item)
          const id = str(iv.id)
          if (!id) return null
          return { id, label: str(iv.label) || id, count: Math.max(1, Math.floor(num(iv.count, 1))) }
        })
        .filter((x): x is BattleLootDrop => x !== null)
    : []
  const defeatedNames = Array.isArray(v.defeatedNames) ? v.defeatedNames.filter((x): x is string => typeof x === 'string') : []
  return {
    xpAwarded: Math.max(0, Math.floor(num(v.xpAwarded, 0))),
    goldAwarded: Math.max(0, Math.floor(num(v.goldAwarded, 0))),
    items,
    defeatedNames
  }
}

function cleanSnapshot(raw: unknown): BattleSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = obj(raw)
  const map = str(v.map)
  if (!map) return null
  return {
    takenAt: num(v.takenAt, 0),
    clockTime: num(v.clockTime, 0),
    map,
    records: v.records && typeof v.records === 'object' && !Array.isArray(v.records) ? (v.records as Record<string, EntityRecord>) : {},
    stand: v.stand && typeof v.stand === 'object' && !Array.isArray(v.stand) ? (v.stand as Record<string, Standing>) : {}
  }
}

/** Validates and normalizes persisted battle state on a save file. */
export function cleanBattleRecord(raw: unknown): BattleRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = obj(raw)
  const id = str(v.id)
  const map = str(v.map)
  if (!id || !map) return null
  const queue = (Array.isArray(v.queue) ? v.queue : []).map(cleanParticipant).filter((p): p is BattleParticipant => p !== null)
  if (!queue.length) return null
  const activeIndex = Math.min(Math.max(0, Math.floor(num(v.activeIndex, 0))), queue.length - 1)
  const placeKey = str(v.placeKey) || null
  const placeName = str(v.placeName) || null
  const backdropImage = str(v.backdropImage) || null
  const snapshot = cleanSnapshot(v.snapshot)
  const victorySummary = cleanVictorySummary(v.victorySummary)
  return {
    id,
    map,
    ...(placeKey ? { placeKey } : {}),
    ...(placeName ? { placeName } : {}),
    ...(backdropImage ? { backdropImage } : {}),
    round: Math.max(1, Math.floor(num(v.round, 1))),
    activeIndex,
    status: STATUSES.has(v.status as BattleStatus) ? (v.status as BattleStatus) : 'active',
    queue,
    economy: cleanEconomy(v.economy),
    logs: (Array.isArray(v.logs) ? v.logs : []).map(cleanLog).filter((l): l is BattleLogEntry => l !== null).slice(-60),
    ...(snapshot ? { snapshot } : {}),
    ...(victorySummary ? { victorySummary } : {})
  }
}
