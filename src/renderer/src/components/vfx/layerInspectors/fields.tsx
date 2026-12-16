import type { ReactNode } from 'react'
import type { VfxBlendMode, VfxLayerDef, VfxLayerTriggerEvent } from '@shared/vfx'
import { ScrubNumber, Segmented } from '../../ui'

/** Patches the inspected layer: `label` names the undo step, calls sharing `mergeKey` merge into one. */
export type PatchVfxLayer = (patch: Partial<VfxLayerDef>, label?: string, mergeKey?: string) => void

export const TRIGGER_EVENT_OPTIONS: { value: VfxLayerTriggerEvent; label: string }[] = [
  { value: 'onSpawn', label: 'Spawn' },
  { value: 'onTravel', label: 'Travel' },
  { value: 'onImpact', label: 'Impact' },
  { value: 'onEnd', label: 'End' }
]

export const BLEND_OPTIONS: { value: VfxBlendMode; label: string }[] = [
  { value: 'add', label: 'Add' },
  { value: 'screen', label: 'Screen' },
  { value: 'normal', label: 'Normal' },
  { value: 'multiply', label: 'Mult' }
]

/** A small caption over one control. */
export function CompactField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate font-label text-[8.5px] caps-8 text-dim">{label}</span>
      {children}
    </div>
  )
}

/** A scrub number that can be shown greyed out. */
export function NumInput({
  value,
  min = 0,
  max = 1000,
  step = 1,
  disabled = false,
  onChange,
  className
}: {
  value: number
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  onChange: (v: number) => void
  className?: string
}) {
  return (
    <div className={disabled ? 'pointer-events-none opacity-45' : undefined}>
      <ScrubNumber value={value} min={min} max={max} step={step} onChange={onChange} className={className} />
    </div>
  )
}

/** Picks which prefab event starts the layer (clears an After-layer link). */
export function LayerTriggerField({ layer, patch, label = 'Trigger' }: { layer: VfxLayerDef; patch: PatchVfxLayer; label?: string }) {
  return (
    <CompactField label={label}>
      <Segmented
        value={layer.triggerEvent ?? 'onSpawn'}
        options={TRIGGER_EVENT_OPTIONS}
        onChange={(v) => patch({ triggerEvent: v as VfxLayerTriggerEvent, afterLayerId: undefined, detached: undefined })}
      />
    </CompactField>
  )
}

/** A scrolling inspector body: the shared Trigger / Blend / Delay fields, then the kind's own fields. */
export function LayerInspectorBody({ layer, patch, children }: { layer: VfxLayerDef; patch: PatchVfxLayer; children?: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3">
      <LayerBasicsFields layer={layer} patch={patch} />
      {children}
    </div>
  )
}

/** Trigger, blend and start delay: what every layer has. */
export function LayerBasicsFields({ layer, patch }: { layer: VfxLayerDef; patch: PatchVfxLayer }) {
  return (
    <>
      <LayerTriggerField layer={layer} patch={patch} />
      <div className="grid grid-cols-[1fr_92px] gap-2">
        <CompactField label="Blend">
          <Segmented value={layer.blendMode ?? 'add'} options={BLEND_OPTIONS} onChange={(v) => patch({ blendMode: v as VfxBlendMode })} />
        </CompactField>
        <CompactField label="Delay (ms)">
          <NumInput
            value={layer.startDelayMs ?? 0}
            min={0}
            max={15000}
            step={20}
            onChange={(v) => patch({ startDelayMs: Math.round(v) }, 'Delay', `l:${layer.id}:delay`)}
          />
        </CompactField>
      </div>
    </>
  )
}
