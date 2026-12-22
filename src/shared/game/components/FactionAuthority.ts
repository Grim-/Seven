import type { Authority } from '../interfaces/Authority'
import { Component, GameEntity, registerComponent, type Catalog, type EntityRecord, type TooltipRow } from '../core'

export type FactionAuthorityRank = 'envoy' | 'officer' | 'steward' | 'leader'
export type FactionAuthorityPower = 'decrees' | 'garrisons' | 'training' | 'diplomacy' | 'projects'

export const AUTHORITY_RANKS: FactionAuthorityRank[] = ['envoy', 'officer', 'steward', 'leader']
export const AUTHORITY_POWERS: FactionAuthorityPower[] = ['decrees', 'garrisons', 'training', 'diplomacy', 'projects']

const RANK_ORDER: Record<FactionAuthorityRank, number> = {
  envoy: 1,
  officer: 2,
  steward: 3,
  leader: 4
}

export function authorityRankAtLeast(actual: FactionAuthorityRank, required: FactionAuthorityRank): boolean {
  return RANK_ORDER[actual] >= RANK_ORDER[required]
}

export interface ResolvedFactionAuthority {
  factionId: string
  title: string
  rank: FactionAuthorityRank
  powers: FactionAuthorityPower[]
}

/**
 * Pure data-defined ECS component attached to a Character granting earned story authority
 * inside a Faction (Watch Captain, Steward, Guildmaster, Crusade Commander, Sovereign).
 * Unlocks interacting with `command_table` stations/items and stepping into `MetaNarrativeView`
 * as that Faction's opposing Figurehead.
 */
export class FactionAuthority extends Component implements Authority<ResolvedFactionAuthority> {
  static readonly type: string = 'faction_authority'
  static readonly LABEL: string = 'Faction Authority'
  static readonly ICON: string = 'Crown'
  static readonly DESCRIPTION: string =
    'Grants earned governance authority inside a Faction (decrees, garrisons, training, diplomacy) and lets the character act as a Meta-Narrative Figurehead.'
  static readonly PARAMS = {
    factionId: {
      kind: 'worldFaction' as const,
      default: '',
      description: 'World Faction ID this authority applies to.'
    },
    title: {
      kind: 'text' as const,
      default: 'Commander',
      description: 'Earned title shown on the Command Table and Meta-Narrative nameplate (e.g. Watch Captain, Steward, Commander).'
    },
    rank: {
      kind: 'choice' as const,
      default: 'officer',
      choices: ['envoy', 'officer', 'steward', 'leader'],
      description: 'Hierarchy rank gating high-level command stations and decrees.'
    },
    powers: {
      kind: 'list' as const,
      of: {
        kind: 'choice' as const,
        default: 'decrees',
        choices: ['decrees', 'garrisons', 'training', 'diplomacy', 'projects'],
        description: 'Governance domain.'
      },
      default: ['decrees', 'garrisons', 'training', 'diplomacy', 'projects'] as string[],
      description: 'Specific Command Table powers granted by this office.'
    }
  }

  get factionId(): string {
    return String(this.params.factionId || '').trim()
  }

  get title(): string {
    return String(this.params.title || 'Commander').trim()
  }

  get rank(): FactionAuthorityRank {
    const raw = String(this.params.rank || 'officer') as FactionAuthorityRank
    return AUTHORITY_RANKS.includes(raw) ? raw : 'officer'
  }

  get powers(): FactionAuthorityPower[] {
    const raw = this.params.powers
    if (!Array.isArray(raw)) return [...AUTHORITY_POWERS]
    const clean = raw
      .map((p) => String(p).trim() as FactionAuthorityPower)
      .filter((p) => AUTHORITY_POWERS.includes(p))
    return clean.length ? clean : [...AUTHORITY_POWERS]
  }

  resolved(): ResolvedFactionAuthority {
    return {
      factionId: this.factionId,
      title: this.title,
      rank: this.rank,
      powers: this.powers
    }
  }

  tooltipRows(): TooltipRow[] {
    return [
      { label: 'Office', value: this.title },
      { label: 'Faction', value: this.factionId || 'Unbound' },
      { label: 'Rank', value: this.rank }
    ]
  }
}

registerComponent(FactionAuthority)

/**
 * Extracts all `faction_authority` ECS components held by an actor record (zero hardcoded sniffing).
 */
export function resolveFactionAuthorities(
  record: EntityRecord | null | undefined,
  catalog?: Catalog | null
): ResolvedFactionAuthority[] {
  if (!record) return []
  if (catalog) {
    const ent = GameEntity.fromRecord(record, catalog)
    const comps = ent.comps.filter((c): c is FactionAuthority => c instanceof FactionAuthority)
    if (comps.length) return comps.map((c) => c.resolved()).filter((a) => Boolean(a.factionId))
  }
  return (record.comps ?? [])
    .filter((c) => c.type === FactionAuthority.type)
    .map((c): ResolvedFactionAuthority => {
      const p = c.params ?? {}
      const rawRank = String(p.rank || 'officer') as FactionAuthorityRank
      const rank: FactionAuthorityRank = AUTHORITY_RANKS.includes(rawRank) ? rawRank : 'officer'
      const rawPowers = Array.isArray(p.powers)
        ? p.powers.map((x) => String(x).trim() as FactionAuthorityPower).filter((x) => AUTHORITY_POWERS.includes(x))
        : [...AUTHORITY_POWERS]
      return {
        factionId: String(p.factionId || '').trim(),
        title: String(p.title || 'Commander').trim(),
        rank,
        powers: rawPowers.length ? rawPowers : [...AUTHORITY_POWERS]
      }
    })
    .filter((a) => Boolean(a.factionId))
}

/**
 * Finds the highest matching `faction_authority` satisfying optional faction and minimum rank requirements.
 */
export function matchingFactionAuthority(
  record: EntityRecord | null | undefined,
  catalog: Catalog | null | undefined,
  opts: { factionId?: string; requiredRank?: FactionAuthorityRank; requiredPower?: FactionAuthorityPower } = {}
): ResolvedFactionAuthority | null {
  const all = resolveFactionAuthorities(record, catalog)
  const filtered = all.filter((a) => {
    if (opts.factionId && a.factionId !== opts.factionId) return false
    if (opts.requiredRank && !authorityRankAtLeast(a.rank, opts.requiredRank)) return false
    if (opts.requiredPower && !a.powers.includes(opts.requiredPower)) return false
    return true
  })
  if (!filtered.length) return null
  return filtered.sort((a, b) => RANK_ORDER[b.rank] - RANK_ORDER[a.rank])[0]
}
