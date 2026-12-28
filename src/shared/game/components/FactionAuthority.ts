import type { Authority } from '../interfaces/Authority'
import { factionRank, rankAtLeast, type StoredFaction } from '../factions'
import { Component, GameEntity, registerComponent, type Catalog, type EntityRecord, type TooltipRow } from '../core'

export type FactionAuthorityPower = 'decrees' | 'garrisons' | 'training' | 'diplomacy' | 'projects'

export const AUTHORITY_POWERS: FactionAuthorityPower[] = ['decrees', 'garrisons', 'training', 'diplomacy', 'projects']

export interface ResolvedFactionAuthority {
  factionId: string
  title: string
  /** A rank id on the faction's own ladder. */
  rank: string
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
    'Earned standing inside a faction: its rank, its office and the powers it holds. Lets the character command from the faction\'s war tables and speak for it at summits.'
  static readonly PARAMS = {
    factionId: {
      kind: 'worldFaction' as const,
      default: '',
      description: 'The faction this authority is in.'
    },
    title: {
      kind: 'text' as const,
      default: 'Commander',
      description: 'Title of this office (Watch Captain, Steward, Commander). Without one, its rank\'s name is used.'
    },
    rank: {
      kind: 'factionRank' as const,
      faction: 'factionId',
      default: '',
      description: 'Rank on the faction\'s ladder, gating command stations and decrees.'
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
    return String(this.params.title ?? '').trim()
  }

  get rank(): string {
    return String(this.params.rank ?? '').trim()
  }

  get powers(): FactionAuthorityPower[] {
    const raw = this.params.powers
    return Array.isArray(raw) ? raw.map((p) => String(p).trim() as FactionAuthorityPower).filter((p) => AUTHORITY_POWERS.includes(p)) : []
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
      ...(this.title ? [{ label: 'Office', value: this.title }] : []),
      { label: 'Faction', value: this.factionId },
      { label: 'Rank', value: this.rank }
    ]
  }
}

registerComponent(FactionAuthority)

/**
 * Extracts all `faction_authority` ECS components held by an actor record (zero hardcoded sniffing).
 */
export function resolveFactionAuthorities(record: EntityRecord | null | undefined, catalog: Catalog): ResolvedFactionAuthority[] {
  if (!record) return []
  return GameEntity.fromRecord(record, catalog)
    .comps.filter((c): c is FactionAuthority => c instanceof FactionAuthority)
    .map((c) => c.resolved())
    .filter((a) => Boolean(a.factionId))
}

/**
 * The actor's highest authority in this faction, by its ladder, that meets the rank and power asked for.
 */
export function matchingFactionAuthority(
  record: EntityRecord | null | undefined,
  catalog: Catalog,
  faction: StoredFaction,
  opts: { atLeastRank?: string; requiredPower?: FactionAuthorityPower } = {}
): ResolvedFactionAuthority | null {
  const level = (a: ResolvedFactionAuthority): number => factionRank(faction, a.rank)?.level ?? Number.NEGATIVE_INFINITY
  const filtered = resolveFactionAuthorities(record, catalog).filter((a) => {
    if (a.factionId !== faction.id) return false
    if (opts.atLeastRank && !rankAtLeast(faction, a.rank, opts.atLeastRank)) return false
    if (opts.requiredPower && !a.powers.includes(opts.requiredPower)) return false
    return true
  })
  if (!filtered.length) return null
  const best = filtered.sort((a, b) => level(b) - level(a))[0]
  return { ...best, title: best.title || factionRank(faction, best.rank)?.name || '' }
}
