import { Play, X } from 'lucide-react'
import { visualEffectDef, type VisualEffectInstance } from '@shared/visualEffects'
import { NamedIcon, ScrubNumber } from '../ui'
import { effectDisplay, effectSourceViewOf } from './effectSources'
import './sources/all'

/**
 * One active effect with every setting it has: intensity, timing for one-shots, and the effect's own
 * `params` schema. New effects get their controls here automatically from their def.
 */
export function EffectParamRow({
  inst,
  onPatch,
  onRemove,
  onReplay
}: {
  inst: VisualEffectInstance
  onPatch: (patch: Partial<VisualEffectInstance>) => void
  onRemove: () => void
  onReplay?: () => void
}) {
  const def = visualEffectDef(inst.id)
  const sourced = def ? null : effectSourceViewOf(inst.id)
  if (!def && !sourced) return null
  const { label, icon } = effectDisplay(inst.id)
  const defaultIntensity = def?.defaultIntensity ?? sourced?.view.defaultIntensity?.(sourced.key) ?? 1
  const oneshot = def?.mode === 'oneshot'

  const setParam = (key: string, value: number, fallback: number) => {
    const next = { ...(inst.params ?? {}) }
    if (value === fallback) delete next[key]
    else next[key] = value
    onPatch({ params: Object.keys(next).length ? next : undefined })
  }

  return (
    <div className="flex flex-col gap-1.5 border-b border-line/30 px-2 py-2 last:border-b-0">
      <div className="flex items-center gap-1.5">
        <span
          className="flex h-5 w-5 shrink-0 items-center justify-center border border-line/40"
          style={{ background: `color-mix(in srgb, var(${def?.swatchVar ?? '--color-accent'}) 22%, transparent)` }}
        >
          <NamedIcon name={icon} className="h-3 w-3 text-ink" />
        </span>
        <span className="min-w-0 flex-1 truncate font-ui text-[11.5px] font-semibold text-ink" title={def?.description}>
          {label}
        </span>
        {oneshot && onReplay && (
          <button
            type="button"
            onClick={onReplay}
            title={`Replay ${label}`}
            className="flex h-6 items-center gap-1 border border-accent/55 px-1.5 font-ui text-[10px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
          >
            <Play className="h-2.5 w-2.5 fill-current" /> Replay
          </button>
        )}
        <button
          type="button"
          onClick={onRemove}
          title={`Remove ${label}`}
          className="flex h-6 w-6 items-center justify-center border border-line/45 text-dim hover:border-alert hover:text-alert cursor-pointer"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
      <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
        <ScrubNumber
          label="Intensity"
          unit="%"
          value={Math.round((inst.intensity ?? defaultIntensity) * 100)}
          min={5}
          max={100}
          defaultValue={Math.round(defaultIntensity * 100)}
          onChange={(v) => onPatch({ intensity: v / 100 })}
        />
        {oneshot && (
          <>
            <ScrubNumber
              label="Duration"
              unit="ms"
              value={inst.durationMs ?? def?.defaultDurationMs ?? 420}
              min={50}
              max={4000}
              step={10}
              defaultValue={def?.defaultDurationMs ?? 420}
              onChange={(durationMs) => onPatch({ durationMs })}
            />
            <ScrubNumber
              label="Delay"
              unit="ms"
              value={inst.delayMs ?? 0}
              min={0}
              max={5000}
              step={10}
              defaultValue={0}
              onChange={(delayMs) => onPatch({ delayMs: delayMs || undefined })}
            />
          </>
        )}
        {def?.params?.map((p) => (
          <ScrubNumber
            key={p.key}
            label={p.label}
            unit={p.unit}
            title={p.description}
            value={inst.params?.[p.key] ?? p.default}
            min={p.min}
            max={p.max}
            step={p.step}
            defaultValue={p.default}
            onChange={(v) => setParam(p.key, v, p.default)}
          />
        ))}
      </div>
    </div>
  )
}
