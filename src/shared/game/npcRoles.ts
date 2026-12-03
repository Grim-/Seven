import type { Catalog, EntityRecord } from './core'
import { recordHealth } from './components'

export type NpcRoleKind = 'talkable' | 'merchant' | 'innkeeper' | 'quest_giver' | 'trainer' | 'event_hook'

export interface TalkableRole {
  enabled: boolean
  greeting?: string
  voiceNote?: string
  /** Allows creatures (non-humanoids) to be spoken with directly without Speak with Animals. */
  allowWhenCreature?: boolean
}

export interface MerchantRole {
  enabled: boolean
  shopTitle?: string
  tableId?: string
  staticStock?: string[]
  buyRate?: number
  sellRate?: number
  haggleDc?: number
  intro?: string
  /** Optional painted interior / stall backdrop asset ID displayed full-bleed in the Shop stage. */
  backdropImage?: string
}

export interface InnkeeperRole {
  enabled: boolean
  innName?: string
  costGold?: number
  setsRespawn?: boolean
  wellRestedBuff?: string
  rumours?: string[]
}

export interface QuestGiverRole {
  enabled: boolean
  boardTitle?: string
  notice?: string
}

export interface TrainerRole {
  enabled: boolean
  specialty?: string
  teachesClasses?: string[]
  teachesAbilities?: string[]
  costGold?: number
}

export interface EventHookRole {
  enabled: boolean
  eventId?: string
  onTalkFlag?: string
  onDeathFlag?: string
  onDeathEventId?: string
  onResurrectFlag?: string
  onResurrectEventId?: string
}

/**
 * Composable, assignable NPC roles. Any mortal NPC (or creature) can hold any combination
 * of these roles. When the NPC falls (dies), all live service roles automatically suspend
 * until the character is resurrected.
 */
export interface NpcRoles {
  talkable?: TalkableRole
  merchant?: MerchantRole
  innkeeper?: InnkeeperRole
  questGiver?: QuestGiverRole
  trainer?: TrainerRole
  eventHook?: EventHookRole
}

export interface NpcRoleBadge {
  kind: NpcRoleKind
  label: string
  suspended: boolean
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const strList = (v: unknown): string[] | undefined => {
  if (!Array.isArray(v)) return undefined
  const out = [...new Set(v.map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean))]
  return out.length ? out : undefined
}

export function cleanNpcRoles(raw: unknown): NpcRoles | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const r = raw as Record<string, unknown>
  const out: NpcRoles = {}

  if (r.talkable && typeof r.talkable === 'object') {
    const t = obj(r.talkable)
    out.talkable = {
      enabled: t.enabled !== false,
      ...(str(t.greeting) ? { greeting: str(t.greeting) } : {}),
      ...(str(t.voiceNote) ? { voiceNote: str(t.voiceNote) } : {}),
      ...(t.allowWhenCreature === true ? { allowWhenCreature: true } : {})
    }
  }

  if (r.merchant && typeof r.merchant === 'object') {
    const m = obj(r.merchant)
    const buyRate = num(m.buyRate)
    const sellRate = num(m.sellRate)
    const haggleDc = num(m.haggleDc)
    const staticStock = strList(m.staticStock)
    out.merchant = {
      enabled: m.enabled === true,
      ...(str(m.shopTitle) ? { shopTitle: str(m.shopTitle) } : {}),
      ...(str(m.tableId) ? { tableId: str(m.tableId) } : {}),
      ...(staticStock ? { staticStock } : {}),
      ...(buyRate !== undefined ? { buyRate: Math.max(0.1, buyRate) } : {}),
      ...(sellRate !== undefined ? { sellRate: Math.max(0, sellRate) } : {}),
      ...(haggleDc !== undefined ? { haggleDc: Math.max(1, Math.round(haggleDc)) } : {}),
      ...(str(m.intro) ? { intro: str(m.intro) } : {}),
      ...(str(m.backdropImage) ? { backdropImage: str(m.backdropImage) } : {})
    }
  }

  if (r.innkeeper && typeof r.innkeeper === 'object') {
    const i = obj(r.innkeeper)
    const costGold = num(i.costGold)
    const rumours = strList(i.rumours)
    out.innkeeper = {
      enabled: i.enabled === true,
      ...(str(i.innName) ? { innName: str(i.innName) } : {}),
      ...(costGold !== undefined ? { costGold: Math.max(0, Math.round(costGold)) } : {}),
      ...(i.setsRespawn !== undefined ? { setsRespawn: Boolean(i.setsRespawn) } : {}),
      ...(str(i.wellRestedBuff) ? { wellRestedBuff: str(i.wellRestedBuff) } : {}),
      ...(rumours ? { rumours } : {})
    }
  }

  if (r.questGiver && typeof r.questGiver === 'object') {
    const q = obj(r.questGiver)
    out.questGiver = {
      enabled: q.enabled === true,
      ...(str(q.boardTitle) ? { boardTitle: str(q.boardTitle) } : {}),
      ...(str(q.notice) ? { notice: str(q.notice) } : {})
    }
  }

  if (r.trainer && typeof r.trainer === 'object') {
    const tr = obj(r.trainer)
    const costGold = num(tr.costGold)
    const teachesClasses = strList(tr.teachesClasses)
    const teachesAbilities = strList(tr.teachesAbilities)
    out.trainer = {
      enabled: tr.enabled === true,
      ...(str(tr.specialty) ? { specialty: str(tr.specialty) } : {}),
      ...(teachesClasses ? { teachesClasses } : {}),
      ...(teachesAbilities ? { teachesAbilities } : {}),
      ...(costGold !== undefined ? { costGold: Math.max(0, Math.round(costGold)) } : {})
    }
  }

  if (r.eventHook && typeof r.eventHook === 'object') {
    const ev = obj(r.eventHook)
    out.eventHook = {
      enabled: ev.enabled === true,
      ...(str(ev.eventId) ? { eventId: str(ev.eventId) } : {}),
      ...(str(ev.onTalkFlag) ? { onTalkFlag: str(ev.onTalkFlag) } : {}),
      ...(str(ev.onDeathFlag) ? { onDeathFlag: str(ev.onDeathFlag) } : {}),
      ...(str(ev.onDeathEventId) ? { onDeathEventId: str(ev.onDeathEventId) } : {}),
      ...(str(ev.onResurrectFlag) ? { onResurrectFlag: str(ev.onResurrectFlag) } : {}),
      ...(str(ev.onResurrectEventId) ? { onResurrectEventId: str(ev.onResurrectEventId) } : {})
    }
  }

  return Object.keys(out).length > 0 ? out : undefined
}

export interface MortalNpcLike {
  title?: string
  dead?: boolean
  roles?: NpcRoles
  lootTableId?: string | null
  script?: { isQuestNpc?: boolean } | null
  game?: EntityRecord | null
}

/**
 * Determines whether an NPC is currently alive.
 * Explicit `dead: true` always marks them fallen; otherwise checks live game HP if present.
 */
export function isNpcAlive(
  npc: MortalNpcLike | null | undefined,
  gameOverride?: EntityRecord | null,
  catalog?: Catalog | null
): boolean {
  if (npc?.dead === true) return false
  const rec = gameOverride ?? npc?.game ?? null
  if (rec && catalog) {
    const hp = recordHealth(rec, catalog)
    if (hp && hp.max > 0 && hp.cur <= 0) return false
  }
  return true
}

/**
 * Resolves effective NPC roles by combining explicit `npc.roles` with legacy fields
 * (`lootTableId`, `script.isQuestNpc`) so existing worlds gain composable roles automatically.
 */
export function effectiveNpcRoles(npc: MortalNpcLike | null | undefined, isCreature = false): NpcRoles {
  const base = npc?.roles ?? {}
  const merchantEnabled = base.merchant ? base.merchant.enabled : Boolean(npc?.lootTableId)
  const merchantTableId = base.merchant?.tableId || npc?.lootTableId || undefined
  const questEnabled = base.questGiver ? base.questGiver.enabled : Boolean(npc?.script?.isQuestNpc)
  const talkableEnabled = base.talkable ? base.talkable.enabled : !isCreature

  return {
    talkable: {
      ...base.talkable,
      enabled: talkableEnabled
    },
    ...(merchantEnabled || merchantTableId
      ? {
          merchant: {
            ...base.merchant,
            enabled: merchantEnabled,
            ...(merchantTableId ? { tableId: merchantTableId } : {})
          }
        }
      : {}),
    ...(base.innkeeper?.enabled ? { innkeeper: base.innkeeper } : {}),
    ...(questEnabled ? { questGiver: { ...base.questGiver, enabled: true } } : {}),
    ...(base.trainer?.enabled ? { trainer: base.trainer } : {}),
    ...(base.eventHook?.enabled ? { eventHook: base.eventHook } : {})
  }
}

export function roleBadgesOf(npc: MortalNpcLike | null | undefined, alive: boolean, isCreature = false): NpcRoleBadge[] {
  const r = effectiveNpcRoles(npc, isCreature)
  const badges: NpcRoleBadge[] = []
  if (r.merchant?.enabled) badges.push({ kind: 'merchant', label: 'Merchant', suspended: !alive })
  if (r.innkeeper?.enabled) badges.push({ kind: 'innkeeper', label: 'Innkeeper', suspended: !alive })
  if (r.questGiver?.enabled) badges.push({ kind: 'quest_giver', label: 'Quest Giver', suspended: !alive })
  if (r.trainer?.enabled) badges.push({ kind: 'trainer', label: 'Trainer', suspended: !alive })
  if (r.eventHook?.enabled) badges.push({ kind: 'event_hook', label: 'Event Hook', suspended: !alive })
  return badges
}
