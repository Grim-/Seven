import { useState } from 'react'
import type { LightRig } from '@shared/visualEffects'
import { ColorRow, DraftInput } from '../../ui'
import { NumCell, StyleRow } from '../../worlds/inspector/styleControls'
import { LightRigGlow } from './LightRigGlow'

/** Edit any ambient light (a built-in like Hearth, or one of your own) with a live stage preview; Save writes it to the vault. */
export function LightRigEditor({
  initial,
  onSave,
  onCancel
}: {
  initial: LightRig
  onSave: (rig: LightRig) => void
  onCancel: () => void
}) {
  const [rig, setRig] = useState<LightRig>(initial)
  const patch = (p: Partial<LightRig>) => setRig((r) => ({ ...r, ...p }))

  return (
    <div className="flex flex-col gap-2 border border-accent/45 tone-well-60 p-2 font-ui text-[10.5px]">
      <div className="relative aspect-[16/7] overflow-hidden border border-line/45 bg-bg">
        <LightRigGlow rig={rig} intensity={Math.max(rig.intensity, 0.6)} />
        <span
          className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-ink/70"
          style={{ left: `${rig.x}%`, top: `${rig.y}%` }}
        />
      </div>
      <DraftInput value={rig.name} onValue={(name) => patch({ name })} placeholder="Light name" />
      <DraftInput value={rig.description ?? ''} onValue={(description) => patch({ description })} placeholder="Description" />
      <div className="grid grid-cols-[3.5rem_1fr] gap-x-1.5 gap-y-1.5">
        <StyleRow label="Centre">
          <ColorRow allowNone value={rig.innerColor ?? null} onChange={(c) => patch({ innerColor: c ?? undefined })} />
        </StyleRow>
        <StyleRow label="Falloff">
          <ColorRow allowNone value={rig.midColor ?? null} onChange={(c) => patch({ midColor: c ?? undefined })} />
        </StyleRow>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <NumCell label="Centre %" value={rig.innerMix} min={5} max={90} onChange={(innerMix) => patch({ innerMix })} />
        <NumCell label="Falloff %" value={rig.midMix} min={0} max={90} onChange={(midMix) => patch({ midMix })} />
        <NumCell label="X %" value={rig.x} min={0} max={100} onChange={(x) => patch({ x })} />
        <NumCell label="Y %" value={rig.y} min={0} max={100} onChange={(y) => patch({ y })} />
        <NumCell label="Width %" value={rig.spreadX} min={20} max={240} onChange={(spreadX) => patch({ spreadX })} />
        <NumCell label="Height %" value={rig.spreadY} min={20} max={240} onChange={(spreadY) => patch({ spreadY })} />
        <NumCell label="Fall at %" value={rig.falloff} min={10} max={90} onChange={(falloff) => patch({ falloff })} />
        <NumCell
          label="Strength %"
          value={Math.round(rig.intensity * 100)}
          min={5}
          max={100}
          onChange={(v) => patch({ intensity: v / 100 })}
        />
      </div>
      <div className="flex justify-end gap-1.5">
        <button
          type="button"
          onClick={onCancel}
          className="h-6 border border-line/50 px-2.5 font-semibold text-dim hover:text-ink cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!rig.name.trim()}
          onClick={() => onSave({ ...rig, name: rig.name.trim(), updatedAt: Date.now() })}
          className="h-6 border border-accent bg-accent/15 px-2.5 font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer disabled:opacity-40"
        >
          Save Light
        </button>
      </div>
    </div>
  )
}
