import { useMemo, useState } from 'react'
import { Flame, Move, Palette, Wind } from 'lucide-react'
import type { VfxBlendMode, VfxCurveStop } from '@shared/vfx'
import { cn } from '../../../../lib/cn'
import { useExtensions } from '../../../../lib/useExtensions'
import { vfxBehaviorRegistry, type ParticleBehavior } from '../../../../vfx/behaviors'
import { vfxSpawnShapeRegistry } from '../../../../vfx/shapes'
import { ExtensionSchemaInspector } from '../../../canvasEditor/ExtensionSchemaInspector'
import { BrowsePick, RangeSlider, Segmented, ShellTabs, Toggle, type BrowseOption } from '../../../ui'
import { VfxColorField, VfxColorStopsEditor } from '../../VfxColorField'
import { VfxSpritePicker } from '../../VfxSpritePicker'
import { BLEND_OPTIONS, CompactField, LayerTriggerField, NumInput } from '../fields'
import { registerVfxLayerInspector, type VfxLayerInspectorProps } from '../registry'

type EmitterTab = 'emit' | 'motion' | 'look' | 'behaviors'

const SIM_SPACE_OPTIONS = [
  { value: 'world', label: 'World (Trails)' },
  { value: 'local', label: 'Local (Follows)' }
]

const SIZE_CURVE_PRESETS: readonly { label: string; stops: VfxCurveStop[] }[] = [
  { label: 'Constant', stops: [{ t: 0, value: 1 }, { t: 1, value: 1 }] },
  { label: 'Shrink', stops: [{ t: 0, value: 1.1 }, { t: 1, value: 0.15 }] },
  { label: 'Grow', stops: [{ t: 0, value: 0.45 }, { t: 1, value: 1.9 }] },
  { label: 'Pulse', stops: [{ t: 0, value: 0.4 }, { t: 0.35, value: 1.25 }, { t: 1, value: 0.1 }] }
]

function ParticleEmitterInspector({ layer, patch }: VfxLayerInspectorProps) {
  const [tab, setTab] = useState<EmitterTab>('emit')
  const registeredShapes = useExtensions(vfxSpawnShapeRegistry)
  const registeredBehaviors = useExtensions(vfxBehaviorRegistry)
  const shapeKind = layer.shape?.kind ?? 'point'
  const shapeOptions = useMemo<BrowseOption[]>(
    () => registeredShapes.map((s) => ({ value: s.kind, label: s.label, group: s.group ?? 'Emitter Volume', note: s.description })),
    [registeredShapes]
  )
  const shapeDef = registeredShapes.find((s) => s.kind === shapeKind)

  const toggleBehavior = (spec: ParticleBehavior) => {
    const cur = layer.behaviors ?? []
    const next = cur.some((b) => b.kind === spec.kind)
      ? cur.filter((b) => b.kind !== spec.kind)
      : [...cur, { kind: spec.kind, params: { ...(spec.defaultParams ?? {}) } }]
    patch({ behaviors: next }, `Toggle ${spec.label}`)
  }
  const patchBehaviorParams = (kind: string, values: Record<string, unknown>) => {
    const next = (layer.behaviors ?? []).map((b) => (b.kind === kind ? { ...b, params: { ...b.params, ...values } } : b))
    patch({ behaviors: next }, `Edit ${kind}`, `l:${layer.id}:b:${kind}:${Object.keys(values).join(',')}`)
  }

  return (
    <>
      <ShellTabs<EmitterTab>
        value={tab}
        onChange={setTab}
        className="shrink-0 px-2 pt-1.5"
        options={[
          { value: 'emit', label: 'Emit', icon: <Flame /> },
          { value: 'motion', label: 'Motion', icon: <Move /> },
          { value: 'look', label: 'Look', icon: <Palette /> },
          { value: 'behaviors', label: 'Forces', icon: <Wind />, count: layer.behaviors?.length ?? 0 }
        ]}
      />
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3">
        {tab === 'emit' && (
          <>
            <CompactField label="Particle Sprite / Tilesheet Tile">
              <VfxSpritePicker
                sprite={layer.sprite ?? 'soft_orb'}
                customAssetId={layer.customAssetId}
                customTileCrop={layer.customTileCrop}
                onChange={(sel) => patch({ sprite: sel.sprite, customAssetId: sel.customAssetId, customTileCrop: sel.customTileCrop }, 'Change sprite')}
              />
            </CompactField>
            <LayerTriggerField layer={layer} patch={patch} label="Trigger Event" />
            <CompactField label="Blend Mode">
              <Segmented value={layer.blendMode ?? 'add'} options={BLEND_OPTIONS} onChange={(v) => patch({ blendMode: v as VfxBlendMode })} />
            </CompactField>
            <CompactField label="Simulation Space">
              <Segmented
                value={layer.simulationSpace ?? 'world'}
                options={SIM_SPACE_OPTIONS}
                onChange={(v) => patch({ simulationSpace: v as 'world' | 'local' })}
              />
            </CompactField>

            <div className="grid grid-cols-3 gap-1.5">
              <CompactField label="Rate (/sec)">
                <NumInput value={layer.ratePerSec ?? 24} min={0} max={600} step={2} onChange={(v) => patch({ ratePerSec: v }, 'Rate', `l:${layer.id}:rate`)} />
              </CompactField>
              <CompactField label="Max Pts">
                <NumInput
                  value={layer.maxParticles ?? 240}
                  min={1}
                  max={1500}
                  step={10}
                  onChange={(v) => patch({ maxParticles: Math.round(v) }, 'Max pts', `l:${layer.id}:max`)}
                />
              </CompactField>
              <CompactField label="Delay (ms)">
                <NumInput
                  value={layer.startDelayMs ?? 0}
                  min={0}
                  max={30000}
                  step={25}
                  onChange={(v) => patch({ startDelayMs: Math.round(v) }, 'Delay', `l:${layer.id}:delay`)}
                />
              </CompactField>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <CompactField label="Burst Count">
                <NumInput
                  value={layer.bursts?.[0]?.count ?? 0}
                  min={0}
                  max={400}
                  step={2}
                  onChange={(n) =>
                    patch(
                      { bursts: n > 0 ? [{ timeMs: layer.bursts?.[0]?.timeMs ?? 0, count: Math.round(n) }] : undefined },
                      'Burst count',
                      `l:${layer.id}:burst`
                    )
                  }
                />
              </CompactField>
              <CompactField label="Burst At (ms)">
                <NumInput
                  value={layer.bursts?.[0]?.timeMs ?? 0}
                  min={0}
                  max={10000}
                  step={25}
                  disabled={!layer.bursts?.length}
                  onChange={(t) =>
                    patch({ bursts: [{ timeMs: Math.round(t), count: layer.bursts?.[0]?.count ?? 12 }] }, 'Burst timing', `l:${layer.id}:btime`)
                  }
                />
              </CompactField>
              <CompactField label="Dur (0=auto)">
                <NumInput
                  value={layer.durationMs ?? 0}
                  min={0}
                  max={30000}
                  step={50}
                  onChange={(v) => patch({ durationMs: Math.round(v) }, 'Layer dur', `l:${layer.id}:dur`)}
                />
              </CompactField>
            </div>

            <div className="flex flex-col gap-2 border-t border-line/35 pt-2">
              <CompactField label="Spawn Shape">
                <BrowsePick
                  value={shapeKind}
                  options={shapeOptions}
                  placeholder="Spawn shape…"
                  onChange={(v) => {
                    if (!v) return
                    const def = registeredShapes.find((s) => s.kind === v)
                    patch({ shape: { ...(def?.defaultParams ?? {}), ...(layer.shape ?? {}), kind: v } })
                  }}
                  popoverClassName="w-[min(22rem,90vw)] p-2"
                />
              </CompactField>
              {shapeDef?.params?.length ? (
                <ExtensionSchemaInspector
                  flat
                  fields={shapeDef.params}
                  values={(layer.shape ?? {}) as Record<string, unknown>}
                  onChange={(values) =>
                    patch(
                      { shape: { ...(layer.shape ?? { kind: shapeKind }), ...values, kind: shapeKind } },
                      `Shape ${shapeDef.label}`,
                      `l:${layer.id}:sh:${Object.keys(values).join(',')}`
                    )
                  }
                />
              ) : null}
            </div>
          </>
        )}

        {tab === 'motion' && (
          <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
            <div className="border border-line/40 tone-well-45 p-2">
              <RangeSlider
                label="Size"
                unit="px"
                value={[Math.round(layer.sizeMin ?? 6), Math.round(layer.sizeMax ?? 20)]}
                defaultValue={[6, 20]}
                min={1}
                max={180}
                onChange={([lo, hi]) => patch({ sizeMin: lo, sizeMax: hi }, 'Size range', `l:${layer.id}:sz`)}
              />
            </div>
            <div className="border border-line/40 tone-well-45 p-2">
              <RangeSlider
                label="Speed"
                unit="px/s"
                value={[Math.round(layer.speedMin ?? 20), Math.round(layer.speedMax ?? 160)]}
                defaultValue={[20, 160]}
                min={0}
                max={1200}
                step={5}
                onChange={([lo, hi]) => patch({ speedMin: lo, speedMax: hi }, 'Speed range', `l:${layer.id}:sp`)}
              />
            </div>
            <div className="border border-line/40 tone-well-45 p-2">
              <RangeSlider
                label="Lifetime"
                unit="ms"
                value={[Math.round(layer.lifeMinMs ?? 300), Math.round(layer.lifeMaxMs ?? 900)]}
                defaultValue={[300, 900]}
                min={50}
                max={6000}
                step={50}
                onChange={([lo, hi]) => patch({ lifeMinMs: lo, lifeMaxMs: hi }, 'Life range', `l:${layer.id}:lf`)}
              />
            </div>
            <div className="border border-line/40 tone-well-45 p-2">
              <RangeSlider
                label="Emit Angle"
                unit="°"
                value={[Math.round(layer.angleMinDeg ?? 0), Math.round(layer.angleMaxDeg ?? 360)]}
                defaultValue={[0, 360]}
                min={-180}
                max={360}
                step={5}
                onChange={([lo, hi]) => patch({ angleMinDeg: lo, angleMaxDeg: hi }, 'Angle range', `l:${layer.id}:ang`)}
              />
            </div>
          </div>
        )}

        {tab === 'look' && (
          <>
            <VfxColorField
              label="Base Tint Color"
              value={layer.color ?? 'accent'}
              onChange={(color) =>
                patch({
                  color,
                  colorStops: [
                    { t: 0, color: layer.colorStops?.[0]?.color ?? 'ink', alpha: layer.colorStops?.[0]?.alpha ?? 0.95 },
                    { t: 0.45, color, alpha: layer.colorStops?.[1]?.alpha ?? 0.85 },
                    { t: 1, color, alpha: layer.colorStops?.[2]?.alpha ?? 0 }
                  ]
                })
              }
            />
            <div className="border-t border-line/35 pt-2">
              <VfxColorStopsEditor
                fallbackColor={layer.color ?? 'accent'}
                stops={layer.colorStops}
                onChange={(colorStops) => patch({ colorStops }, 'Color gradient', `l:${layer.id}:cs`)}
              />
            </div>
            <div className="flex flex-col gap-1 border-t border-line/35 pt-2">
              <span className="font-label text-[9px] caps-8 text-dim">Size Over Lifetime Curve</span>
              <div className="grid grid-cols-4 gap-1">
                {SIZE_CURVE_PRESETS.map((pr) => (
                  <button
                    key={pr.label}
                    type="button"
                    onClick={() => patch({ sizeCurve: pr.stops }, `Size curve: ${pr.label}`)}
                    className="h-7 border border-line/50 tone-well-60 font-ui text-[10px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
                  >
                    {pr.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === 'behaviors' && (
          <div className="grid grid-cols-1 gap-2 @sm:grid-cols-2">
            {registeredBehaviors.map((spec) => {
              const active = layer.behaviors?.find((x) => x.kind === spec.kind)
              return (
                <div
                  key={spec.kind}
                  title={spec.description}
                  className={cn('flex flex-col gap-1.5 border p-2 transition-colors', active ? 'border-accent/65 tone-panel-70' : 'border-line/40 tone-well-45')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn('font-ui text-[11px] font-semibold', active ? 'text-accent' : 'text-dim')}>{spec.label}</span>
                    <Toggle checked={Boolean(active)} onChange={() => toggleBehavior(spec)} />
                  </div>
                  {active && spec.params && spec.params.length > 0 && (
                    <ExtensionSchemaInspector flat fields={spec.params} values={active.params} onChange={(values) => patchBehaviorParams(spec.kind, values)} />
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </>
  )
}

registerVfxLayerInspector({ id: 'particle_emitter', component: ParticleEmitterInspector }, 'builtin')
