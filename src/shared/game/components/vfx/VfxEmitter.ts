import { Component, registerComponent, type TooltipRow } from '../../core'
import { PART_OBJECTS } from '../../partGroups'

export type VfxTriggerMode = 'loop' | 'on_use' | 'on_hit' | 'on_equip' | 'on_apply'

/**
 * Pure data-defined ECS component binding any `VfxPrefab` to an Item, Ability, Buff,
 * Character/Creature, or Map Object (`ObjectLayerData.comps`).
 * Zero hardcoded keyword matching — authors pick any built-in or custom VFX Prefab.
 */
export class VfxEmitter extends Component {
  static readonly type: string = 'vfx.emitter'
  static readonly LABEL: string = 'VFX Emitter'
  static readonly ICON: string = 'Sparkles'
  static readonly GROUP = PART_OBJECTS
  static readonly DESCRIPTION: string =
    'Attaches a reusable GPU VFX Prefab (particles, ribbon trail, dynamic light, SFX, camera impact) to an item, ability, buff, character, or map prop.'
  static readonly PARAMS = {
    vfxPrefabId: {
      kind: 'text' as const,
      default: 'torch_flame',
      description: 'VFX Prefab ID (e.g. torch_flame, fireball, heal_motes, arcane_pulse, or any custom prefab).'
    },
    impactVfxId: {
      kind: 'text' as const,
      default: '',
      description: 'Optional secondary VFX Prefab played on target impact.'
    },
    trigger: {
      kind: 'choice' as const,
      default: 'loop',
      choices: ['loop', 'on_use', 'on_hit', 'on_equip', 'on_apply'],
      description: 'When this VFX prefab triggers.'
    },
    scale: {
      kind: 'number' as const,
      default: 1,
      min: 0.2,
      max: 4,
      description: 'Scale multiplier for spawned particles and glow radius.'
    },
    intensity: {
      kind: 'number' as const,
      default: 1,
      min: 0.1,
      max: 2,
      description: 'Emission density and glow brightness multiplier.'
    }
  }

  get vfxPrefabId(): string {
    return String(this.params.vfxPrefabId || '').trim()
  }

  get impactVfxId(): string {
    return String(this.params.impactVfxId || '').trim()
  }

  get trigger(): VfxTriggerMode {
    const raw = String(this.params.trigger || 'loop')
    if (raw === 'on_use' || raw === 'on_hit' || raw === 'on_equip' || raw === 'on_apply') return raw
    return 'loop'
  }

  get scale(): number {
    return typeof this.params.scale === 'number' && Number.isFinite(this.params.scale) ? this.params.scale : 1
  }

  get intensity(): number {
    return typeof this.params.intensity === 'number' && Number.isFinite(this.params.intensity)
      ? this.params.intensity
      : 1
  }

  tooltipRows(): TooltipRow[] {
    if (!this.vfxPrefabId) return []
    return [
      { label: 'VFX', value: this.vfxPrefabId },
      { label: 'Trigger', value: this.trigger }
    ]
  }
}

registerComponent(VfxEmitter)
