import { createDefaultAudioLayer, type VfxLayerDef } from '@shared/vfx'
import { playSfx } from '../../store/audio'
import {
  registerLayerFactory,
  type VfxLayerSpec,
  type LayerRuntime,
  type LayerUpdateContext
} from './registry'

class AudioCueRuntime implements LayerRuntime {
  private fired = false
  private cancelSfx: (() => void) | null = null

  constructor(private readonly def: VfxLayerDef) {}

  update(u: LayerUpdateContext): void {
    if (this.fired || !this.def.sfx?.trackId) return
    const startDelay = this.def.startDelayMs ?? 0
    if (u.elapsedMs >= startDelay) {
      this.fired = true
      this.cancelSfx = playSfx(this.def.sfx.trackId, {
        volume: (this.def.sfx.volume ?? 1) * Math.min(1, u.intensity),
        delayMs: this.def.sfx.delayMs
      })
    }
  }

  hasAliveWork(): boolean {
    return false
  }

  dispose(): void {
    this.cancelSfx?.()
    this.cancelSfx = null
  }
}

export class AudioCueLayerFactory implements VfxLayerSpec {
  readonly id = 'audio_cue'
  readonly kind = 'audio_cue'
  readonly label = 'Audio Cue'
  readonly group = 'VFX Layers'
  readonly icon = 'Volume2'
  readonly tone = 'default' as const
  readonly description = 'Triggers a sound effect synchronized with the VFX timeline'
  readonly order = 40
  readonly outputs = [{ id: 'onEnd', label: 'On End', tone: 'default' as const }]
  newLayer(name?: string): VfxLayerDef {
    return createDefaultAudioLayer(name)
  }
  summarize(layer: VfxLayerDef): string {
    return layer.sfx?.trackId || 'Audio cue'
  }
  create(def: VfxLayerDef): LayerRuntime {
    return new AudioCueRuntime(def)
  }
}

registerLayerFactory(new AudioCueLayerFactory(), 'builtin')
