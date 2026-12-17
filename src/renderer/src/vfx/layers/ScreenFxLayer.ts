import { createDefaultScreenFxLayer, type VfxLayerDef } from '@shared/vfx'
import { triggerStageEffect } from '../../components/backdrop/VisualEffectsLayer'
import {
  registerLayerFactory,
  type VfxLayerSpec,
  type LayerRuntime,
  type LayerUpdateContext
} from './registry'

class ScreenFxRuntime implements LayerRuntime {
  private fired = false

  constructor(private readonly def: VfxLayerDef) {}

  update(u: LayerUpdateContext): void {
    if (this.fired || !this.def.screenImpactId) return
    const startDelay = this.def.startDelayMs ?? 0
    if (u.elapsedMs >= startDelay) {
      this.fired = true
      triggerStageEffect({
        id: this.def.screenImpactId,
        intensity: (this.def.screenIntensity ?? 0.7) * Math.min(1, u.intensity),
        ...(this.def.durationMs ? { durationMs: this.def.durationMs } : {})
      })
    }
  }

  hasAliveWork(): boolean {
    return false
  }

  dispose(): void {
    this.fired = true
  }
}

export class ScreenFxLayerFactory implements VfxLayerSpec {
  readonly id = 'screen_fx'
  readonly kind = 'screen_fx'
  readonly label = 'Screen Impact'
  readonly group = 'VFX Layers'
  readonly icon = 'Zap'
  readonly tone = 'alert' as const
  readonly description = 'Triggers a camera shake, screen flash, or chromatic impact'
  readonly order = 50
  readonly outputs = [{ id: 'onEnd', label: 'On End', tone: 'default' as const }]
  newLayer(name?: string): VfxLayerDef {
    return createDefaultScreenFxLayer(name)
  }
  summarize(layer: VfxLayerDef): string {
    return layer.screenImpactId ?? 'shake_light'
  }
  create(def: VfxLayerDef): LayerRuntime {
    return new ScreenFxRuntime(def)
  }
}

registerLayerFactory(new ScreenFxLayerFactory(), 'builtin')
