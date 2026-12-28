import { Component, registerComponent, type TooltipRow } from '../../core'

export type VfxTriggerMode = 'loop' | 'on_use' | 'on_hit' | 'on_equip' | 'on_apply'

export const MAX_MAP_VFX_EMITTERS = 32

export interface MapVfxEmitterEntry {
  key: string
  objectId: string
  prefabId: string
  x: number
  y: number
  scale: number
  intensity: number
}

/**
 * Pure data-defined ECS component binding any `VfxPrefab` to an Item, Ability, Buff,
 * Character/Creature, or Map Object (`ObjectLayerData.comps`).
 * Zero hardcoded keyword matching — authors pick any built-in or custom VFX Prefab.
 */
export class VfxEmitter extends Component {
  static readonly type: string = 'vfx.emitter'
  static readonly LABEL: string = 'VFX Emitter'
  static readonly ICON: string = 'Sparkles'
  static readonly DESCRIPTION: string =
    'Plays a visual effect (particles, trails, light, sound, camera shake) from whatever it is on: an item, ability, buff, character or map object.'
  static readonly PARAMS = {
    vfxPrefabId: {
      kind: 'entry' as const,
      entryKind: 'vfx',
      default: 'torch_flame',
      description: 'Visual effect to play.'
    },
    impactVfxId: {
      kind: 'entry' as const,
      entryKind: 'vfx',
      default: '',
      description: 'Visual effect played where it hits.'
    },
    trigger: {
      kind: 'choice' as const,
      default: 'loop',
      choices: ['loop', 'on_use', 'on_hit', 'on_equip', 'on_apply'],
      description: 'When it plays.'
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
