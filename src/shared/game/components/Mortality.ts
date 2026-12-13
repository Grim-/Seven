import { Component, GameEntity, registerComponent, type Catalog, type ComponentDef, type EntityRecord, type TooltipRow } from '../core'
import { PART_VITALS } from '../partGroups'

export type DeathBehaviour = 'persist' | 'decay' | 'vanish'

export interface ResolvedMortality {
  onDeath: DeathBehaviour
  decayMinutes: number
  clearOnMapLeave: boolean
  lootable: boolean
  resurrectable: boolean
}

export const DEFAULT_NPC_MORTALITY_DEF: ComponentDef = {
  type: 'mortality',
  onDeath: 'persist',
  decayMinutes: 0,
  clearOnMapLeave: false,
  lootable: true,
  resurrectable: true
}

export const DEFAULT_CREATURE_MORTALITY_DEF: ComponentDef = {
  type: 'mortality',
  onDeath: 'decay',
  decayMinutes: 30,
  clearOnMapLeave: true,
  lootable: true,
  resurrectable: false
}

/**
 * Pure data-defined ECS component governing what happens to an NPC or Creature
 * after death (persist in-world, decay after in-world time / map leave, or vanish).
 */
export class Mortality extends Component {
  static readonly type: string = 'mortality'
  static readonly LABEL: string = 'Mortality'
  static readonly ICON: string = 'Skull'
  static readonly GROUP = PART_VITALS
  static readonly DESCRIPTION: string =
    'Controls corpse persistence, automatic decay timing, map-leave cleanup, lootability, and resurrection eligibility after death.'
  static readonly PARAMS = {
    onDeath: {
      kind: 'choice' as const,
      default: 'persist',
      choices: ['persist', 'decay', 'vanish'],
      description: 'persist keeps the fallen body in-world; decay clears it after decayMinutes or map leave; vanish removes it immediately after combat.'
    },
    decayMinutes: {
      kind: 'number' as const,
      min: 0,
      max: 10080,
      default: 30,
      description: 'In-world clock minutes before a decaying body clears from the map.'
    },
    clearOnMapLeave: {
      kind: 'flag' as const,
      default: false,
      description: 'When true and onDeath is decay, leaving the map clears this body immediately.'
    },
    lootable: {
      kind: 'flag' as const,
      default: true,
      description: 'Whether the fallen body can be looted.'
    },
    resurrectable: {
      kind: 'flag' as const,
      default: true,
      description: 'Whether story or spell resurrection can bring this character back.'
    }
  }

  get onDeath(): DeathBehaviour {
    const raw = String(this.params.onDeath || 'persist')
    if (raw === 'decay' || raw === 'vanish') return raw
    return 'persist'
  }

  get decayMinutes(): number {
    const n = Number(this.params.decayMinutes)
    return Number.isFinite(n) ? Math.max(0, n) : 30
  }

  get clearOnMapLeave(): boolean {
    return Boolean(this.params.clearOnMapLeave)
  }

  get lootable(): boolean {
    return Boolean(this.params.lootable)
  }

  get resurrectable(): boolean {
    return Boolean(this.params.resurrectable)
  }

  resolved(): ResolvedMortality {
    return {
      onDeath: this.onDeath,
      decayMinutes: this.decayMinutes,
      clearOnMapLeave: this.clearOnMapLeave,
      lootable: this.lootable,
      resurrectable: this.resurrectable
    }
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [
      {
        label: 'After Death',
        value:
          this.onDeath === 'persist'
            ? 'Remains in world'
            : this.onDeath === 'vanish'
              ? 'Vanishes immediately'
              : `Decays after ${this.decayMinutes} min${this.clearOnMapLeave ? ' or on leave' : ''}`
      }
    ]
    if (!this.resurrectable) rows.push({ label: 'Revival', value: 'Cannot be resurrected' })
    return rows
  }
}

registerComponent(Mortality)

/**
 * Resolves effective mortality rules for any actor record.
 * Reads an explicit `Mortality` ECS component first; falls back cleanly to
 * decaying spawner creatures vs. persisting named story NPCs for legacy saves.
 */
export function resolveMortality(
  record: EntityRecord | null | undefined,
  catalog: Catalog | null | undefined,
  opts: { isSpawnedCreature: boolean }
): ResolvedMortality {
  if (record && catalog) {
    const comp = GameEntity.fromRecord(record, catalog).comp(Mortality)
    if (comp) return comp.resolved()
  }
  const rawComp = record?.comps?.find((c) => c.type === Mortality.type)
  if (rawComp) {
    const p = rawComp.params ?? {}
    const onDeathRaw = String(p.onDeath || 'persist')
    const onDeath: DeathBehaviour = onDeathRaw === 'decay' || onDeathRaw === 'vanish' ? onDeathRaw : 'persist'
    const decayNum = Number(p.decayMinutes)
    return {
      onDeath,
      decayMinutes: Number.isFinite(decayNum) ? Math.max(0, decayNum) : 30,
      clearOnMapLeave: Boolean(p.clearOnMapLeave),
      lootable: p.lootable !== false,
      resurrectable: p.resurrectable !== false
    }
  }
  if (opts.isSpawnedCreature) {
    return {
      onDeath: 'decay',
      decayMinutes: 30,
      clearOnMapLeave: true,
      lootable: true,
      resurrectable: false
    }
  }
  return {
    onDeath: 'persist',
    decayMinutes: 0,
    clearOnMapLeave: false,
    lootable: true,
    resurrectable: true
  }
}
