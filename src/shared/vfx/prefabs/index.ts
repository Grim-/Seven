import { registerVfxPrefab, vfxPrefabRegistry } from '../../extensions/vfx/prefabRegistry'
import type { VfxPrefab } from '../types'
import { ARCANE_PULSE_PREFAB } from './arcanePulse'
import { ASH_PREFAB } from './ash'
import { CONFETTI_BURST_PREFAB } from './confettiBurst'
import { ECLIPSE_PREFAB } from './eclipse'
import { FIREBALL_PREFAB } from './fireball'
import { FIREBALL_EXPLOSION_PREFAB } from './fireballExplosion'
import { FOG_PREFAB } from './fog'
import { FROST_SHARD_PREFAB } from './frostShard'
import { FROST_SHATTER_PREFAB } from './frostShatter'
import { HEAL_MOTES_PREFAB } from './healMotes'
import { LIGHTNING_ARC_PREFAB } from './lightningArc'
import { PETALS_PREFAB } from './petals'
import { RAIN_PREFAB } from './rain'
import { SLASH_ARC_PREFAB } from './slashArc'
import { SNOW_PREFAB } from './snow'
import { STORM_PREFAB } from './storm'
import { TORCH_FLAME_PREFAB } from './torchFlame'

export const BUILTIN_VFX_PREFABS: readonly VfxPrefab[] = [
  RAIN_PREFAB,
  STORM_PREFAB,
  SNOW_PREFAB,
  FOG_PREFAB,
  ASH_PREFAB,
  PETALS_PREFAB,
  ECLIPSE_PREFAB,
  FIREBALL_PREFAB,
  FIREBALL_EXPLOSION_PREFAB,
  FROST_SHARD_PREFAB,
  FROST_SHATTER_PREFAB,
  LIGHTNING_ARC_PREFAB,
  HEAL_MOTES_PREFAB,
  SLASH_ARC_PREFAB,
  ARCANE_PULSE_PREFAB,
  TORCH_FLAME_PREFAB,
  CONFETTI_BURST_PREFAB
]

for (const p of BUILTIN_VFX_PREFABS) {
  registerVfxPrefab(p, 'builtin')
}

const BY_ID = new Map<string, VfxPrefab>(BUILTIN_VFX_PREFABS.map((p) => [p.id, p]))

export function builtinVfxPrefab(id: string | null | undefined): VfxPrefab | null {
  const key = String(id || '').trim().toLowerCase()
  if (!key) return null
  return BY_ID.get(key) ?? vfxPrefabRegistry.get(key)?.prefab ?? null
}
