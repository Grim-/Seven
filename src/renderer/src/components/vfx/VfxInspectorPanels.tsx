import { useMemo, useState } from 'react'
import { Flame, Move, Palette, Sparkles, Wind } from 'lucide-react'
import type {
  VfxBlendMode,
  VfxCategory,
  VfxCurveStop,
  VfxLayerDef,
  VfxLayerTriggerEvent,
  VfxPrefab,
  VfxSpace,
  VfxSubEmitterEvent,
  VfxSubEmitterRef
} from '@shared/vfx'
import { cn } from '../../lib/cn'
import { useData } from '../../store/data'
import { AudioAssetTilePicker, useAudioPreview } from '../shell/AudioCuePanel'
import { BrowsePick, Input, MinMaxSlider, NumberField, Segmented, ShellTabs, Toggle, type BrowseOption } from '../ui'
import { VfxColorField, VfxColorStopsEditor } from './VfxColorField'
import { VfxSpritePicker } from './VfxSpritePicker'

const CATEGORY_OPTIONS: BrowseOption[] = [
  { value: 'spell', label: 'Spell', group: 'Category', note: 'Castable abilities, projectiles & bursts' },
  { value: 'combat', label: 'Combat', group: 'Category', note: 'Slashes, hits, sparks & impacts' },
  { value: 'weather', label: 'Weather', group: 'Category', note: 'Rain, snow, storms & atmospheric drift' },
  { value: 'ambient', label: 'Ambient', group: 'Category', note: 'Dust motes, embers, fireflies & fog' },
  { value: 'prop', label: 'Prop', group: 'Category', note: 'Torches, braziers, portals & object VFX' },
  { value: 'screen', label: 'Screen', group: 'Category', note: 'Full-viewport overlays & cues' }
]

const SPACE_OPTIONS: { value: VfxSpace; label: string }[] = [
  { value: 'world', label: 'World' },
  { value: 'projectile', label: 'Projectile' },
  { value: 'screen', label: 'Screen' }
]

const BLEND_OPTIONS: { value: VfxBlendMode; label: string }[] = [
  { value: 'add', label: 'Add' },
  { value: 'screen', label: 'Screen' },
  { value: 'normal', label: 'Normal' },
  { value: 'multiply', label: 'Mult' }
]

const SHAPE_OPTIONS: BrowseOption[] = [
  { value: 'point', label: 'Point', group: 'Emitter Volume', note: 'Emit from a single origin point' },
  { value: 'circle_ring', label: 'Circle / Ring', group: 'Emitter Volume', note: 'Radial disc or hollow ring' },
  { value: 'box', label: 'Box', group: 'Emitter Volume', note: 'Rectangular area around origin' },
  { value: 'line', label: 'Line', group: 'Emitter Volume', note: 'Linear segment along emitter width' },
  { value: 'screen_edge', label: 'Screen Edge', group: 'Viewport', note: 'Spawn across a viewport edge (rain/snow)' },
  { value: 'viewport_fill', label: 'Full Viewport', group: 'Viewport', note: 'Fill the entire visible viewport' }
]

const EDGE_OPTIONS = [
  { value: 'top', label: 'Top' },
  { value: 'bottom', label: 'Bottom' },
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' }
]

const MOTION_OPTIONS: BrowseOption[] = [
  { value: '', label: 'Stationary (None)', group: 'Trajectory', note: 'Stays anchored at spawn origin' },
  { value: 'linear', label: 'Linear Projectile', group: 'Trajectory', note: 'Direct travel from caster to target' },
  { value: 'arc', label: 'Arcing / Lobbed', group: 'Trajectory', note: 'Parabolic lob with configurable height' },
  { value: 'beam', label: 'Jagged Beam / Bolt', group: 'Trajectory', note: 'Instant or surging bolt path' },
  { value: 'orbit', label: 'Orbiting', group: 'Trajectory', note: 'Continuous orbit around anchor' }
]

const SIM_SPACE_OPTIONS = [
  { value: 'world', label: 'World (Trails)' },
  { value: 'local', label: 'Local (Follows)' }
]

const TRIGGER_EVENT_OPTIONS: { value: VfxLayerTriggerEvent; label: string }[] = [
  { value: 'onSpawn', label: 'Spawn' },
  { value: 'onTravel', label: 'Travel' },
  { value: 'onImpact', label: 'Impact' },
  { value: 'onEnd', label: 'End' }
]

const SUB_EVENT_OPTIONS: BrowseOption[] = [
  { value: 'onSpawn', label: 'On Spawn', group: 'Lifecycle', note: 'Fires immediately when parent starts' },
  { value: 'onTravel', label: 'While Travelling', group: 'Lifecycle', note: 'Spawns along the motion path at interval' },
  { value: 'onImpact', label: 'On Impact', group: 'Lifecycle', note: 'Triggers upon reaching target' },
  { value: 'onParticleDeath', label: 'On Particle Death', group: 'Lifecycle', note: 'Spawns when an emitter particle expires' },
  { value: 'onEnd', label: 'On End', group: 'Lifecycle', note: 'Fires when parent finishes playing' }
]

const IMPACT_OPTIONS = [
  { value: 'shake_light', label: 'Shake (Light)' },
  { value: 'shake_heavy', label: 'Shake (Heavy)' },
  { value: 'flash_white', label: 'White Flash' },
  { value: 'flash_red', label: 'Crimson Hit' },
  { value: 'lightning', label: 'Lightning' },
  { value: 'zoom_punch', label: 'Zoom Punch' },
  { value: 'chromatic_hit', label: 'Chromatic Hit' }
]

const SIZE_CURVE_PRESETS: readonly { label: string; stops: VfxCurveStop[] }[] = [
  { label: 'Constant', stops: [{ t: 0, value: 1 }, { t: 1, value: 1 }] },
  { label: 'Shrink', stops: [{ t: 0, value: 1.1 }, { t: 1, value: 0.15 }] },
  { label: 'Grow', stops: [{ t: 0, value: 0.45 }, { t: 1, value: 1.9 }] },
  { label: 'Pulse', stops: [{ t: 0, value: 0.4 }, { t: 0.35, value: 1.25 }, { t: 1, value: 0.1 }] }
]

interface BehaviorSpec {
  kind: string
  label: string
  defaults: Record<string, number>
  fields: { key: string; label: string; min: number; max: number; step?: number }[]
}

const BEHAVIOR_SPECS: readonly BehaviorSpec[] = [
  {
    kind: 'gravity',
    label: 'Gravity',
    defaults: { gx: 0, gy: 320 },
    fields: [
      { key: 'gx', label: 'X', min: -1200, max: 1200, step: 20 },
      { key: 'gy', label: 'Y', min: -1200, max: 1200, step: 20 }
    ]
  },
  {
    kind: 'drag',
    label: 'Drag',
    defaults: { factor: 2.2 },
    fields: [{ key: 'factor', label: 'Damping', min: 0, max: 12, step: 0.2 }]
  },
  {
    kind: 'wind_sway',
    label: 'Wind Sway',
    defaults: { amplitude: 48, frequency: 2.2 },
    fields: [
      { key: 'amplitude', label: 'Amp', min: 0, max: 300, step: 5 },
      { key: 'frequency', label: 'Freq', min: 0.2, max: 12, step: 0.2 }
    ]
  },
  {
    kind: 'turbulence',
    label: 'Turbulence',
    defaults: { strength: 90, frequency: 3 },
    fields: [
      { key: 'strength', label: 'Force', min: 0, max: 400, step: 10 },
      { key: 'frequency', label: 'Freq', min: 0.5, max: 15, step: 0.5 }
    ]
  },
  {
    kind: 'spin',
    label: 'Spin',
    defaults: { speedRad: 3.5 },
    fields: [{ key: 'speedRad', label: 'Rad/s', min: -20, max: 20, step: 0.5 }]
  },
  {
    kind: 'align_velocity',
    label: 'Align to Velocity',
    defaults: {},
    fields: []
  }
]

function CompactField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate font-label text-[8.5px] caps-8 text-dim">{label}</span>
      {children}
    </div>
  )
}

function NumInput({
  value,
  min,
  max,
  step = 1,
  disabled = false,
  onChange,
  className = 'h-7 w-full px-2'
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
      <NumberField
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(v) => {
          if (typeof v === 'number' && Number.isFinite(v)) onChange(v)
        }}
        className={className}
      />
    </div>
  )
}

type EmitterTab = 'emit' | 'motion' | 'look' | 'behaviors'
type RootTab = 'general' | 'motion'

export function VfxInspectorPanels({
  draft,
  prefabs,
  selectedLayer,
  selectedSub,
  patchDraft,
  patchLayer,
  patchSub
}: {
  draft: VfxPrefab
  prefabs: readonly VfxPrefab[]
  selectedLayer: VfxLayerDef | null
  selectedSub: VfxSubEmitterRef | null
  patchDraft: (patch: Partial<VfxPrefab>, label?: string, mergeKey?: string) => void
  patchLayer: (layerId: string, patch: Partial<VfxLayerDef>, label?: string, mergeKey?: string) => void
  patchSub: (subId: string, patch: Partial<VfxSubEmitterRef>, label?: string, mergeKey?: string) => void
}) {
  const [emitterTab, setEmitterTab] = useState<EmitterTab>('emit')
  const [rootTab, setRootTab] = useState<RootTab>('general')
  const assets = useData((s) => s.assets)
  const audioAssets = useMemo(() => assets.filter((a) => a.kind === 'audio'), [assets])
  const audioPreview = useAudioPreview()

  const prefabSelectOptions = useMemo<BrowseOption[]>(
    () =>
      prefabs.map((p) => ({
        value: p.id,
        label: p.name,
        group: p.builtin ? `Built-in · ${p.category}` : `Custom · ${p.category}`,
        note: `${p.space} · ${p.layers.length} layer${p.layers.length === 1 ? '' : 's'}`,
        leading: <Sparkles className="h-3.5 w-3.5 text-accent" />
      })),
    [prefabs]
  )

  const toggleBehavior = (layer: VfxLayerDef, spec: BehaviorSpec) => {
    const cur = layer.behaviors ?? []
    const exists = cur.some((b) => b.kind === spec.kind)
    const next = exists ? cur.filter((b) => b.kind !== spec.kind) : [...cur, { kind: spec.kind, params: { ...spec.defaults } }]
    patchLayer(layer.id, { behaviors: next }, `Toggle ${spec.label}`)
  }

  const updateBehaviorParam = (layer: VfxLayerDef, kind: string, key: string, val: number) => {
    const next = (layer.behaviors ?? []).map((b) =>
      b.kind === kind ? { ...b, params: { ...b.params, [key]: val } } : b
    )
    patchLayer(layer.id, { behaviors: next }, `Edit ${kind}`, `l:${layer.id}:b:${kind}:${key}`)
  }

  if (selectedLayer) {
    const shapeKind = selectedLayer.shape?.kind ?? 'point'
    const isEmitter = selectedLayer.kind === 'particle_emitter'

    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden font-ui text-[11px]">
        {/* Compact Layer Header Row */}
        <div className="flex shrink-0 items-center gap-2 border-b border-line/40 px-3 py-2">
          <div className="min-w-0 flex-1">
            <Input
              value={selectedLayer.name}
              onChange={(e) => patchLayer(selectedLayer.id, { name: e.target.value }, 'Rename layer', `l:${selectedLayer.id}:name`)}
              className="h-7 px-2 font-display text-[12px] font-bold"
            />
          </div>
          <Toggle
            checked={selectedLayer.enabled !== false && !selectedLayer.detached}
            onChange={(enabled) => patchLayer(selectedLayer.id, { enabled, ...(enabled ? { detached: undefined } : {}) }, 'Toggle layer')}
            label="Active"
          />
        </div>

        {/* Tabbed Particle Emitter Inspector */}
        {isEmitter ? (
          <>
            <ShellTabs<EmitterTab>
              value={emitterTab}
              onChange={setEmitterTab}
              className="shrink-0 px-2 pt-1.5"
              options={[
                { value: 'emit', label: 'Emit', icon: <Flame /> },
                { value: 'motion', label: 'Motion', icon: <Move /> },
                { value: 'look', label: 'Look', icon: <Palette /> },
                { value: 'behaviors', label: 'Forces', icon: <Wind />, count: selectedLayer.behaviors?.length ?? 0 }
              ]}
            />
            <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3">
              {emitterTab === 'emit' && (
                <>
                  <CompactField label="Particle Sprite / Tilesheet Tile">
                    <VfxSpritePicker
                      sprite={selectedLayer.sprite ?? 'soft_orb'}
                      customAssetId={selectedLayer.customAssetId}
                      customTileCrop={selectedLayer.customTileCrop}
                      onChange={(sel) =>
                        patchLayer(
                          selectedLayer.id,
                          {
                            sprite: sel.sprite,
                            customAssetId: sel.customAssetId,
                            customTileCrop: sel.customTileCrop
                          },
                          'Change sprite'
                        )
                      }
                    />
                  </CompactField>

                  <CompactField label="Trigger Event">
                    <Segmented
                      value={selectedLayer.triggerEvent ?? 'onSpawn'}
                      options={TRIGGER_EVENT_OPTIONS}
                      onChange={(v) =>
                        patchLayer(selectedLayer.id, {
                          triggerEvent: v as VfxLayerTriggerEvent,
                          afterLayerId: undefined,
                          detached: undefined
                        })
                      }
                    />
                  </CompactField>
                  <CompactField label="Blend Mode">
                    <Segmented
                      value={selectedLayer.blendMode ?? 'add'}
                      options={BLEND_OPTIONS}
                      onChange={(v) => patchLayer(selectedLayer.id, { blendMode: v as VfxBlendMode })}
                    />
                  </CompactField>

                  <CompactField label="Simulation Space">
                    <Segmented
                      value={selectedLayer.simulationSpace ?? 'world'}
                      options={SIM_SPACE_OPTIONS}
                      onChange={(v) => patchLayer(selectedLayer.id, { simulationSpace: v as 'world' | 'local' })}
                    />
                  </CompactField>

                  <div className="grid grid-cols-3 gap-1.5">
                    <CompactField label="Rate (/sec)">
                      <NumInput
                        value={selectedLayer.ratePerSec ?? 24}
                        min={0}
                        max={600}
                        step={2}
                        onChange={(v) => patchLayer(selectedLayer.id, { ratePerSec: v }, 'Rate', `l:${selectedLayer.id}:rate`)}
                      />
                    </CompactField>
                    <CompactField label="Max Pts">
                      <NumInput
                        value={selectedLayer.maxParticles ?? 240}
                        min={1}
                        max={1500}
                        step={10}
                        onChange={(v) => patchLayer(selectedLayer.id, { maxParticles: Math.round(v) }, 'Max pts', `l:${selectedLayer.id}:max`)}
                      />
                    </CompactField>
                    <CompactField label="Delay (ms)">
                      <NumInput
                        value={selectedLayer.startDelayMs ?? 0}
                        min={0}
                        max={30000}
                        step={25}
                        onChange={(v) => patchLayer(selectedLayer.id, { startDelayMs: Math.round(v) }, 'Delay', `l:${selectedLayer.id}:delay`)}
                      />
                    </CompactField>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <CompactField label="Burst Count">
                      <NumInput
                        value={selectedLayer.bursts?.[0]?.count ?? 0}
                        min={0}
                        max={400}
                        step={2}
                        onChange={(n) =>
                          patchLayer(
                            selectedLayer.id,
                            {
                              bursts:
                                n > 0
                                  ? [{ timeMs: selectedLayer.bursts?.[0]?.timeMs ?? 0, count: Math.round(n) }]
                                  : undefined
                            },
                            'Burst count',
                            `l:${selectedLayer.id}:burst`
                          )
                        }
                      />
                    </CompactField>
                    <CompactField label="Burst At (ms)">
                      <NumInput
                        value={selectedLayer.bursts?.[0]?.timeMs ?? 0}
                        min={0}
                        max={10000}
                        step={25}
                        disabled={!selectedLayer.bursts?.length}
                        onChange={(t) =>
                          patchLayer(
                            selectedLayer.id,
                            {
                              bursts: [{ timeMs: Math.round(t), count: selectedLayer.bursts?.[0]?.count ?? 12 }]
                            },
                            'Burst timing',
                            `l:${selectedLayer.id}:btime`
                          )
                        }
                      />
                    </CompactField>
                    <CompactField label="Dur (0=auto)">
                      <NumInput
                        value={selectedLayer.durationMs ?? 0}
                        min={0}
                        max={30000}
                        step={50}
                        onChange={(v) => patchLayer(selectedLayer.id, { durationMs: Math.round(v) }, 'Layer dur', `l:${selectedLayer.id}:dur`)}
                      />
                    </CompactField>
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t border-line/35 pt-2">
                    <CompactField label="Spawn Shape">
                      <BrowsePick
                        value={shapeKind}
                        options={SHAPE_OPTIONS}
                        placeholder="Spawn shape…"
                        onChange={(v) => v && patchLayer(selectedLayer.id, { shape: { ...(selectedLayer.shape ?? {}), kind: v } })}
                        popoverClassName="w-[min(22rem,90vw)] p-2"
                      />
                    </CompactField>
                    {shapeKind === 'circle_ring' && (
                      <CompactField label="Radius (px)">
                        <NumInput
                          value={selectedLayer.shape?.radius ?? 28}
                          min={0}
                          max={600}
                          step={4}
                          onChange={(r) => patchLayer(selectedLayer.id, { shape: { ...(selectedLayer.shape ?? { kind: 'circle_ring' }), radius: r } }, 'Radius', `l:${selectedLayer.id}:rad`)}
                        />
                      </CompactField>
                    )}
                    {(shapeKind === 'box' || shapeKind === 'line') && (
                      <CompactField label="Width (px)">
                        <NumInput
                          value={selectedLayer.shape?.width ?? 120}
                          min={4}
                          max={2000}
                          step={10}
                          onChange={(w) => patchLayer(selectedLayer.id, { shape: { ...(selectedLayer.shape ?? { kind: shapeKind }), width: w } }, 'Width', `l:${selectedLayer.id}:sw`)}
                        />
                      </CompactField>
                    )}
                    {shapeKind === 'screen_edge' && (
                      <CompactField label="Screen Edge">
                        <Segmented
                          value={selectedLayer.shape?.edge ?? 'top'}
                          options={EDGE_OPTIONS}
                          onChange={(edge) =>
                            patchLayer(selectedLayer.id, {
                              shape: { ...(selectedLayer.shape ?? { kind: 'screen_edge' }), edge: edge as 'top' | 'bottom' | 'left' | 'right' }
                            })
                          }
                        />
                      </CompactField>
                    )}
                  </div>
                </>
              )}

              {emitterTab === 'motion' && (
                <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
                  <div className="border border-line/40 tone-well-45 p-2">
                    <MinMaxSlider
                      label="Size"
                      unit="px"
                      minVal={Math.round(selectedLayer.sizeMin ?? 6)}
                      maxVal={Math.round(selectedLayer.sizeMax ?? 20)}
                      minLimit={1}
                      maxLimit={180}
                      onChange={(lo, hi) => patchLayer(selectedLayer.id, { sizeMin: lo, sizeMax: hi }, 'Size range', `l:${selectedLayer.id}:sz`)}
                    />
                  </div>
                  <div className="border border-line/40 tone-well-45 p-2">
                    <MinMaxSlider
                      label="Speed"
                      unit="px/s"
                      minVal={Math.round(selectedLayer.speedMin ?? 20)}
                      maxVal={Math.round(selectedLayer.speedMax ?? 160)}
                      minLimit={0}
                      maxLimit={1200}
                      step={5}
                      onChange={(lo, hi) => patchLayer(selectedLayer.id, { speedMin: lo, speedMax: hi }, 'Speed range', `l:${selectedLayer.id}:sp`)}
                    />
                  </div>
                  <div className="border border-line/40 tone-well-45 p-2">
                    <MinMaxSlider
                      label="Lifetime"
                      unit="ms"
                      minVal={Math.round(selectedLayer.lifeMinMs ?? 300)}
                      maxVal={Math.round(selectedLayer.lifeMaxMs ?? 900)}
                      minLimit={50}
                      maxLimit={6000}
                      step={50}
                      onChange={(lo, hi) => patchLayer(selectedLayer.id, { lifeMinMs: lo, lifeMaxMs: hi }, 'Life range', `l:${selectedLayer.id}:lf`)}
                    />
                  </div>
                  <div className="border border-line/40 tone-well-45 p-2">
                    <MinMaxSlider
                      label="Emit Angle"
                      unit="°"
                      minVal={Math.round(selectedLayer.angleMinDeg ?? 0)}
                      maxVal={Math.round(selectedLayer.angleMaxDeg ?? 360)}
                      minLimit={-180}
                      maxLimit={360}
                      step={5}
                      onChange={(lo, hi) => patchLayer(selectedLayer.id, { angleMinDeg: lo, angleMaxDeg: hi }, 'Angle range', `l:${selectedLayer.id}:ang`)}
                    />
                  </div>
                </div>
              )}

              {emitterTab === 'look' && (
                <>
                  <VfxColorField
                    label="Base Tint Color"
                    value={selectedLayer.color ?? 'accent'}
                    onChange={(color) =>
                      patchLayer(selectedLayer.id, {
                        color,
                        colorStops: [
                          { t: 0, color: selectedLayer.colorStops?.[0]?.color ?? 'ink', alpha: selectedLayer.colorStops?.[0]?.alpha ?? 0.95 },
                          { t: 0.45, color, alpha: selectedLayer.colorStops?.[1]?.alpha ?? 0.85 },
                          { t: 1, color, alpha: selectedLayer.colorStops?.[2]?.alpha ?? 0 }
                        ]
                      })
                    }
                  />

                  <div className="border-t border-line/35 pt-2">
                    <VfxColorStopsEditor
                      fallbackColor={selectedLayer.color ?? 'accent'}
                      stops={selectedLayer.colorStops}
                      onChange={(colorStops) => patchLayer(selectedLayer.id, { colorStops }, 'Color gradient', `l:${selectedLayer.id}:cs`)}
                    />
                  </div>

                  <div className="flex flex-col gap-1 border-t border-line/35 pt-2">
                    <span className="font-label text-[9px] caps-8 text-dim">Size Over Lifetime Curve</span>
                    <div className="grid grid-cols-4 gap-1">
                      {SIZE_CURVE_PRESETS.map((pr) => (
                        <button
                          key={pr.label}
                          type="button"
                          onClick={() => patchLayer(selectedLayer.id, { sizeCurve: pr.stops }, `Size curve: ${pr.label}`)}
                          className="h-7 border border-line/50 tone-well-60 font-ui text-[10px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
                        >
                          {pr.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {emitterTab === 'behaviors' && (
                <div className="grid grid-cols-1 gap-2 @sm:grid-cols-2">
                  {BEHAVIOR_SPECS.map((spec) => {
                    const active = selectedLayer.behaviors?.find((x) => x.kind === spec.kind)
                    return (
                      <div
                        key={spec.kind}
                        className={cn(
                          'flex flex-col gap-1.5 border p-2 transition-colors',
                          active ? 'border-accent/65 tone-panel-70' : 'border-line/40 tone-well-45'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={cn('font-ui text-[11px] font-semibold', active ? 'text-accent' : 'text-dim')}>
                            {spec.label}
                          </span>
                          <Toggle checked={Boolean(active)} onChange={() => toggleBehavior(selectedLayer, spec)} />
                        </div>
                        {active && spec.fields.length > 0 && (
                          <div className={cn('grid gap-1.5', spec.fields.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
                            {spec.fields.map((f) => (
                              <CompactField key={f.key} label={f.label}>
                                <NumInput
                                  value={Number(active.params[f.key] ?? spec.defaults[f.key] ?? 0)}
                                  min={f.min}
                                  max={f.max}
                                  step={f.step ?? 1}
                                  onChange={(v) => updateBehaviorParam(selectedLayer, spec.kind, f.key, v)}
                                  className="h-6 w-full px-1.5 text-[10.5px]"
                                />
                              </CompactField>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3">
            <CompactField label="Trigger">
              <Segmented
                value={selectedLayer.triggerEvent ?? 'onSpawn'}
                options={TRIGGER_EVENT_OPTIONS}
                onChange={(v) =>
                  patchLayer(selectedLayer.id, {
                    triggerEvent: v as VfxLayerTriggerEvent,
                    afterLayerId: undefined,
                    detached: undefined
                  })
                }
              />
            </CompactField>
            <div className="grid grid-cols-[1fr_92px] gap-2">
              <CompactField label="Blend">
                <Segmented
                  value={selectedLayer.blendMode ?? 'add'}
                  options={BLEND_OPTIONS}
                  onChange={(v) => patchLayer(selectedLayer.id, { blendMode: v as VfxBlendMode })}
                />
              </CompactField>
              <CompactField label="Delay (ms)">
                <NumInput
                  value={selectedLayer.startDelayMs ?? 0}
                  min={0}
                  max={15000}
                  step={20}
                  onChange={(v) => patchLayer(selectedLayer.id, { startDelayMs: Math.round(v) }, 'Delay', `l:${selectedLayer.id}:delay`)}
                />
              </CompactField>
            </div>

            {selectedLayer.kind === 'ribbon_trail' && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <CompactField label="Ribbon Width (px)">
                    <NumInput
                      value={selectedLayer.ribbonWidth ?? 16}
                      min={1}
                      max={120}
                      onChange={(v) => patchLayer(selectedLayer.id, { ribbonWidth: v }, 'Width', `l:${selectedLayer.id}:rw`)}
                    />
                  </CompactField>
                  <CompactField label="Samples Length">
                    <NumInput
                      value={selectedLayer.ribbonLength ?? 14}
                      min={2}
                      max={48}
                      onChange={(v) => patchLayer(selectedLayer.id, { ribbonLength: Math.round(v) }, 'Length', `l:${selectedLayer.id}:rl`)}
                    />
                  </CompactField>
                </div>
                <VfxColorField
                  label="Trail Color"
                  value={selectedLayer.ribbonColor ?? selectedLayer.color ?? 'accent'}
                  onChange={(ribbonColor) => patchLayer(selectedLayer.id, { ribbonColor })}
                />
              </>
            )}

            {selectedLayer.kind === 'light_glow' && (
              <>
                <div className="grid grid-cols-3 gap-1.5">
                  <CompactField label="Radius (px)">
                    <NumInput
                      value={selectedLayer.lightRadius ?? 110}
                      min={8}
                      max={800}
                      step={8}
                      onChange={(v) => patchLayer(selectedLayer.id, { lightRadius: v }, 'Radius', `l:${selectedLayer.id}:lr`)}
                    />
                  </CompactField>
                  <CompactField label="Intensity (%)">
                    <NumInput
                      value={Math.round((selectedLayer.lightIntensity ?? 0.65) * 100)}
                      min={5}
                      max={150}
                      step={5}
                      onChange={(v) => patchLayer(selectedLayer.id, { lightIntensity: Math.round(v) / 100 }, 'Glow Intensity', `l:${selectedLayer.id}:li`)}
                    />
                  </CompactField>
                  <CompactField label="Flicker (%)">
                    <NumInput
                      value={Math.round((selectedLayer.lightFlicker ?? 0) * 100)}
                      min={0}
                      max={80}
                      step={2}
                      onChange={(v) => patchLayer(selectedLayer.id, { lightFlicker: Math.round(v) / 100 }, 'Flicker', `l:${selectedLayer.id}:lf`)}
                    />
                  </CompactField>
                </div>
                <VfxColorField
                  label="Light Color"
                  value={selectedLayer.lightColor ?? selectedLayer.color ?? 'accent'}
                  onChange={(lightColor) => patchLayer(selectedLayer.id, { lightColor })}
                />
              </>
            )}

            {selectedLayer.kind === 'screen_fx' && (
              <>
                <CompactField label="Impact Effect">
                  <div className="grid grid-cols-2 gap-1">
                    {IMPACT_OPTIONS.map((imp) => (
                      <button
                        key={imp.value}
                        type="button"
                        onClick={() => patchLayer(selectedLayer.id, { screenImpactId: imp.value })}
                        className={cn(
                          'h-7 border px-2 text-left font-ui text-[10.5px] font-semibold cursor-pointer',
                          (selectedLayer.screenImpactId ?? 'shake_light') === imp.value
                            ? 'border-alert bg-alert/18 text-alert'
                            : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                        )}
                      >
                        {imp.label}
                      </button>
                    ))}
                  </div>
                </CompactField>
                <CompactField label="Impact Intensity (%)">
                  <NumInput
                    value={Math.round((selectedLayer.screenIntensity ?? 0.7) * 100)}
                    min={5}
                    max={100}
                    step={5}
                    onChange={(v) => patchLayer(selectedLayer.id, { screenIntensity: Math.round(v) / 100 }, 'Impact Intensity', `l:${selectedLayer.id}:si`)}
                    className="h-7 w-28 px-2"
                  />
                </CompactField>
              </>
            )}

            {selectedLayer.kind === 'audio_cue' && (
              <>
                <CompactField label="Vault Audio Track">
                  <AudioAssetTilePicker
                    assets={audioAssets}
                    selectedId={selectedLayer.sfx?.trackId ?? null}
                    previewId={audioPreview.previewId}
                    onPreview={audioPreview.toggle}
                    onPick={(asset) =>
                      patchLayer(selectedLayer.id, {
                        sfx: { ...(selectedLayer.sfx ?? { trackId: asset.id }), trackId: asset.id }
                      })
                    }
                    onClear={() => patchLayer(selectedLayer.id, { sfx: undefined })}
                  />
                </CompactField>
                <div className="grid grid-cols-2 gap-2">
                  <CompactField label="Volume (%)">
                    <NumInput
                      value={Math.round((selectedLayer.sfx?.volume ?? 0.85) * 100)}
                      min={0}
                      max={100}
                      step={5}
                      onChange={(v) =>
                        patchLayer(selectedLayer.id, {
                          sfx: { trackId: selectedLayer.sfx?.trackId ?? '', volume: Math.round(v) / 100, delayMs: selectedLayer.sfx?.delayMs }
                        })
                      }
                    />
                  </CompactField>
                  <CompactField label="Audio Delay (ms)">
                    <NumInput
                      value={selectedLayer.sfx?.delayMs ?? 0}
                      min={0}
                      max={10000}
                      step={25}
                      onChange={(v) =>
                        patchLayer(selectedLayer.id, {
                          sfx: { trackId: selectedLayer.sfx?.trackId ?? '', volume: selectedLayer.sfx?.volume, delayMs: Math.round(v) }
                        })
                      }
                    />
                  </CompactField>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    )
  }

  if (selectedSub) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3 font-ui text-[11px]">
        <div className="grid grid-cols-2 gap-2">
          <CompactField label="Lifecycle Event">
            <BrowsePick
              value={selectedSub.event}
              options={SUB_EVENT_OPTIONS}
              placeholder="Select event…"
              onChange={(v) => v && patchSub(selectedSub.id, { event: v as VfxSubEmitterEvent, detached: undefined })}
              popoverClassName="w-[min(22rem,90vw)] p-2"
            />
          </CompactField>
          <CompactField label="Child Prefab">
            <BrowsePick
              value={selectedSub.prefabId || null}
              options={prefabSelectOptions}
              placeholder="Pick child VFX prefab…"
              onChange={(v) => v && patchSub(selectedSub.id, { prefabId: v })}
              popoverClassName="w-[min(24rem,92vw)] p-2"
            />
          </CompactField>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <CompactField label="Scale (%)">
            <NumInput
              value={Math.round((selectedSub.scale ?? 1) * 100)}
              min={10}
              max={400}
              step={10}
              onChange={(v) => patchSub(selectedSub.id, { scale: Math.round(v) / 100 }, 'Sub scale', `s:${selectedSub.id}:sc`)}
            />
          </CompactField>
          <CompactField label="Chance (%)">
            <NumInput
              value={Math.round((selectedSub.chance ?? 1) * 100)}
              min={1}
              max={100}
              step={5}
              onChange={(v) => patchSub(selectedSub.id, { chance: Math.round(v) / 100 }, 'Sub chance', `s:${selectedSub.id}:ch`)}
            />
          </CompactField>
          {selectedSub.event === 'onTravel' && (
            <CompactField label="Interval (ms)">
              <NumInput
                value={selectedSub.intervalMs ?? 120}
                min={30}
                max={3000}
                step={10}
                onChange={(v) => patchSub(selectedSub.id, { intervalMs: Math.round(v) }, 'Travel interval', `s:${selectedSub.id}:iv`)}
              />
            </CompactField>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden font-ui text-[11px]">
      <ShellTabs<RootTab>
        value={rootTab}
        onChange={setRootTab}
        className="shrink-0 px-2 pt-1.5"
        options={[
          { value: 'general', label: 'Prefab', icon: <Sparkles /> },
          { value: 'motion', label: 'Trajectory', icon: <Move /> }
        ]}
      />
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3">
        {rootTab === 'general' ? (
          <>
            <CompactField label="Prefab Name">
              <Input
                value={draft.name}
                onChange={(e) => patchDraft({ name: e.target.value }, 'Rename prefab', 'vfx:name')}
              />
            </CompactField>
            <div className="flex flex-col gap-2">
              <CompactField label="Category">
                <BrowsePick
                  value={draft.category}
                  options={CATEGORY_OPTIONS}
                  placeholder="Pick category…"
                  onChange={(v) => v && patchDraft({ category: v as VfxCategory })}
                  popoverClassName="w-[min(22rem,90vw)] p-2"
                />
              </CompactField>
              <CompactField label="Space">
                <Segmented
                  value={draft.space}
                  options={SPACE_OPTIONS}
                  onChange={(v) => patchDraft({ space: v as VfxSpace })}
                />
              </CompactField>
            </div>
            <div className="grid grid-cols-3 items-end gap-1.5">
              <div className="pb-1">
                <Toggle
                  checked={draft.looping}
                  onChange={(looping) => patchDraft({ looping, durationMs: looping ? 0 : 1200 }, 'Toggle looping')}
                  label="Looping"
                />
              </div>
              <CompactField label="Duration (ms)">
                <NumInput
                  value={draft.durationMs}
                  min={0}
                  max={60000}
                  step={50}
                  disabled={draft.looping}
                  onChange={(v) => patchDraft({ durationMs: Math.round(v) }, 'Duration', 'vfx:dur')}
                />
              </CompactField>
              <CompactField label="Warmup (ms)">
                <NumInput
                  value={draft.warmupMs ?? 0}
                  min={0}
                  max={8000}
                  step={100}
                  onChange={(v) => patchDraft({ warmupMs: v > 0 ? Math.round(v) : undefined }, 'Warmup', 'vfx:warm')}
                />
              </CompactField>
            </div>
          </>
        ) : (
          <>
            <CompactField label="Motion Driver">
              <BrowsePick
                value={draft.motion?.kind ?? ''}
                options={MOTION_OPTIONS}
                placeholder="Stationary (None)"
                onChange={(v) => patchDraft({ motion: v ? { ...(draft.motion ?? {}), kind: v } : undefined })}
                popoverClassName="w-[min(22rem,90vw)] p-2"
              />
            </CompactField>
            {draft.motion && (
              <div className="grid grid-cols-2 gap-2">
                <CompactField label="Travel Speed (px/s)">
                  <NumInput
                    value={draft.motion.speed ?? 680}
                    min={20}
                    max={4000}
                    step={20}
                    onChange={(v) => patchDraft({ motion: { ...draft.motion!, speed: v } }, 'Motion speed', 'vfx:spd')}
                  />
                </CompactField>
                {draft.motion.kind === 'arc' && (
                  <CompactField label="Arc Height (px)">
                    <NumInput
                      value={draft.motion.arcHeight ?? 90}
                      min={-400}
                      max={400}
                      step={10}
                      onChange={(v) => patchDraft({ motion: { ...draft.motion!, arcHeight: v } }, 'Arc height', 'vfx:arc')}
                    />
                  </CompactField>
                )}
                {draft.motion.kind === 'orbit' && (
                  <>
                    <CompactField label="Orbit Radius (px)">
                      <NumInput
                        value={draft.motion.orbitRadius ?? 48}
                        min={4}
                        max={600}
                        step={4}
                        onChange={(v) => patchDraft({ motion: { ...draft.motion!, orbitRadius: v } }, 'Orbit radius', 'vfx:or')}
                      />
                    </CompactField>
                    <CompactField label="Orbit Speed (rad/s)">
                      <NumInput
                        value={draft.motion.orbitSpeed ?? 4}
                        min={-20}
                        max={20}
                        step={0.5}
                        onChange={(v) => patchDraft({ motion: { ...draft.motion!, orbitSpeed: v } }, 'Orbit speed', 'vfx:os')}
                      />
                    </CompactField>
                  </>
                )}
                {draft.motion.kind === 'beam' && (
                  <CompactField label="Jitter (px)">
                    <NumInput
                      value={draft.motion.jitter ?? 14}
                      min={0}
                      max={80}
                      step={2}
                      onChange={(v) => patchDraft({ motion: { ...draft.motion!, jitter: v } }, 'Beam jitter', 'vfx:jit')}
                    />
                  </CompactField>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
