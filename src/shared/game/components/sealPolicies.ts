import { GameEntity, type Catalog, type EntityRecord } from '../core'

export interface SealPolicy {
  id: string
  label: string
  description: string
  talks: boolean
  tick(record: EntityRecord, seconds: number, catalog: Catalog): EntityRecord
}

const policies = new Map<string, SealPolicy>()

export function registerSealPolicy(policy: SealPolicy): void {
  policies.set(policy.id, policy)
}

export function sealPolicies(): SealPolicy[] {
  return [...policies.values()]
}

export function sealPolicy(id: string): SealPolicy {
  return policies.get(id) ?? policies.get('frozen')!
}

const still = (record: EntityRecord): EntityRecord => record

registerSealPolicy({ id: 'frozen', label: 'Frozen', description: 'Time stops for it and it cannot be reached.', talks: false, tick: still })
registerSealPolicy({ id: 'aware', label: 'Aware', description: 'Time stops for it, but it can still be talked to through the vessel.', talks: true, tick: still })
registerSealPolicy({
  id: 'ticking',
  label: 'Living',
  description: 'It lives on inside: time passes for it and it can be talked to.',
  talks: true,
  tick(record, seconds, catalog) {
    const being = GameEntity.fromRecord(record, catalog)
    being.start()
    being.tickSim(seconds)
    return being.toRecord()
  }
})
