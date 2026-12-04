import { toId } from '../ids'
import { cleanWorldMutations, type WorldMutation } from './mutations'
import { AUTHORITY_POWERS, type FactionAuthorityPower } from './components/FactionAuthority'

export type DecreeCategory = 'garrison' | 'training' | 'diplomacy' | 'edict' | 'project'

export const DECREE_CATEGORIES: readonly DecreeCategory[] = ['garrison', 'training', 'diplomacy', 'edict', 'project']

export interface DecreeOption {
  id: string
  label: string
  summary: string
  costPower?: number
  mutations: WorldMutation[]
  outcomeNote?: string
}

export interface CouncilDecree {
  id: string
  worldId: string
  factionId: string
  title: string
  category: DecreeCategory
  petitionerName: string
  petitionerSheet?: string
  summary: string
  image?: string
  requireFlag?: string
  requiredPower?: FactionAuthorityPower
  options: DecreeOption[]
  updatedAt: number
}

export interface EnactedDecreeRecord {
  choiceId: string
  choiceLabel: string
  enactedAt: number
  enactedBy: string
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

export function cleanCouncilDecree(raw: unknown, worldId: string, fallbackId?: string): CouncilDecree | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  const title = str(v.title)
  if (!title) return null
  const id = (str(v.id) && toId(str(v.id))) || fallbackId || toId(title)
  const catRaw = str(v.category) as DecreeCategory
  const category: DecreeCategory = DECREE_CATEGORIES.includes(catRaw) ? catRaw : 'edict'
  const reqPowerRaw = str(v.requiredPower) as FactionAuthorityPower
  const requiredPower = AUTHORITY_POWERS.includes(reqPowerRaw) ? reqPowerRaw : undefined
  const options: DecreeOption[] = Array.isArray(v.options)
    ? v.options
        .map((o, idx): DecreeOption | null => {
          if (!o || typeof o !== 'object' || Array.isArray(o)) return null
          const r = o as Record<string, unknown>
          const label = str(r.label)
          if (!label) return null
          const costPower = typeof r.costPower === 'number' && Number.isFinite(r.costPower) ? Math.max(0, Math.round(r.costPower)) : undefined
          return {
            id: str(r.id) || `opt_${idx + 1}`,
            label,
            summary: str(r.summary),
            ...(costPower ? { costPower } : {}),
            mutations: cleanWorldMutations(r.mutations),
            ...(str(r.outcomeNote) ? { outcomeNote: str(r.outcomeNote) } : {})
          }
        })
        .filter((x): x is DecreeOption => x !== null)
    : []

  return {
    id,
    worldId: str(v.worldId) || worldId,
    factionId: str(v.factionId),
    title,
    category,
    petitionerName: str(v.petitionerName) || 'Council Advisor',
    ...(str(v.petitionerSheet) ? { petitionerSheet: str(v.petitionerSheet) } : {}),
    summary: str(v.summary),
    ...(str(v.image) ? { image: str(v.image) } : {}),
    ...(str(v.requireFlag) ? { requireFlag: str(v.requireFlag) } : {}),
    ...(requiredPower ? { requiredPower } : {}),
    options,
    updatedAt: typeof v.updatedAt === 'number' && Number.isFinite(v.updatedAt) ? v.updatedAt : Date.now()
  }
}

export function cleanEnactedDecrees(raw: unknown): Record<string, EnactedDecreeRecord> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const out: Record<string, EnactedDecreeRecord> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue
    const r = v as Record<string, unknown>
    const choiceId = str(r.choiceId)
    if (!choiceId) continue
    out[k] = {
      choiceId,
      choiceLabel: str(r.choiceLabel) || choiceId,
      enactedAt: typeof r.enactedAt === 'number' && Number.isFinite(r.enactedAt) ? r.enactedAt : 0,
      enactedBy: str(r.enactedBy)
    }
  }
  return Object.keys(out).length ? out : undefined
}
