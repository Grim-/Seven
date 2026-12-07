import { useState, type ComponentType } from 'react'
import {
  Activity,
  Aperture,
  CloudFog,
  CloudLightning,
  CloudRain,
  Droplets,
  Eye,
  Flame,
  Flower2,
  Moon,
  Play,
  Snowflake,
  Sparkles,
  Sun,
  Wind,
  X,
  Zap
} from 'lucide-react'
import {
  VISUAL_EFFECT_GROUPS,
  visualEffectDef,
  visualEffectsByGroup,
  type VisualEffectGroup,
  type VisualEffectInstance
} from '@shared/visualEffects'
import { cn } from '../../lib/cn'
import { useVfxPrefabStore } from '../../store/vfxPrefabs'
import { Slider } from '../ui'
import { VfxPicker } from '../vfx/VfxPicker'

const EFFECT_ICONS = new Map<string, ComponentType<{ className?: string }>>([
  ['rain', CloudRain],
  ['storm', CloudLightning],
  ['snow', Snowflake],
  ['fog', CloudFog],
  ['ash', Flame],
  ['petals', Flower2],
  ['eclipse', Moon],
  ['mood_hearth', Flame],
  ['mood_sanctuary', Sun],
  ['mood_blight', Droplets],
  ['mood_frost', Snowflake],
  ['mood_crimson', Moon],
  ['mood_arcane', Sparkles],
  ['mood_dusk', Sun],
  ['mood_storm', Wind],
  ['vignette', Aperture],
  ['noir', Eye],
  ['sepia', Sun],
  ['dream_blur', Sparkles],
  ['letterbox', Aperture],
  ['frost_edge', Snowflake],
  ['crimson_edge', Flame],
  ['shake_light', Activity],
  ['shake_heavy', Activity],
  ['flash_white', Zap],
  ['flash_red', Zap],
  ['lightning', CloudLightning],
  ['zoom_punch', Aperture],
  ['chromatic_hit', Sparkles]
])

/**
 * Shared Visual Effects Picker (zero dropdowns!).
 * Supports combining multiple simultaneous continuous effects (Atmosphere, Lighting, Lens)
 * plus one-shot Impact FX, with removable active chips, per-effect intensity tuning,
 * and instant one-shot impact replay preview.
 */
export function VisualEffectsPicker({
  effects,
  onChange,
  onPreviewImpact,
  compact = false,
  className
}: {
  effects: readonly VisualEffectInstance[]
  onChange: (next: VisualEffectInstance[]) => void
  onPreviewImpact?: (effect: VisualEffectInstance) => void
  compact?: boolean
  className?: string
}) {
  const [group, setGroup] = useState<VisualEffectGroup>('atmosphere')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const activeById = new Map(effects.map((e) => [e.id, e]))
  const defs = visualEffectsByGroup(group)
  const selectedInst = selectedId ? activeById.get(selectedId) ?? null : null
  const selectedDef = selectedInst ? visualEffectDef(selectedInst.id) : null

  const toggleEffect = (id: string) => {
    const existing = activeById.get(id)
    if (existing) {
      onChange(effects.filter((e) => e.id !== id))
      if (selectedId === id) setSelectedId(null)
      return
    }
    const def = visualEffectDef(id)
    if (!def) return
    const nextInst: VisualEffectInstance = {
      id: def.id,
      intensity: def.defaultIntensity,
      ...(def.defaultDurationMs ? { durationMs: def.defaultDurationMs } : {})
    }
    onChange([...effects, nextInst])
    setSelectedId(def.id)
    if (def.mode === 'oneshot') onPreviewImpact?.(nextInst)
  }

  const removeEffect = (id: string) => {
    onChange(effects.filter((e) => e.id !== id))
    if (selectedId === id) setSelectedId(null)
  }

  const updateIntensity = (id: string, intensity: number) => {
    const rounded = Math.round(intensity * 100) / 100
    const cur = effects.find((e) => e.id === id)
    if (cur && cur.intensity === rounded) return
    onChange(effects.map((e) => (e.id === id ? { ...e, intensity: rounded } : e)))
  }

  const countInGroup = (g: VisualEffectGroup): number =>
    effects.filter((e) => visualEffectDef(e.id)?.group === g).length

  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      {/* Active Effects Strip */}
      {effects.length > 0 && (
        <div className="flex flex-col gap-2 border border-line/45 tone-well-60 p-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {effects.map((inst) => {
              const isCustomVfx = inst.id.startsWith('vfx:')
              const def = isCustomVfx ? null : visualEffectDef(inst.id)
              const customPrefab = isCustomVfx ? useVfxPrefabStore.getState().resolve(inst.id.slice(4)) : null
              if (!def && !isCustomVfx) return null
              const label = def ? def.label : (customPrefab?.name ?? inst.id.slice(4))
              const swatch = def ? def.swatchVar : '--color-accent'
              const pct = Math.round((inst.intensity ?? def?.defaultIntensity ?? 1) * 100)
              const isSelected = selectedId === inst.id
              return (
                <div
                  key={inst.id}
                  className={cn(
                    'inline-flex items-center gap-1.5 border px-2 py-0.5 font-ui text-[11px] transition-colors',
                    isSelected
                      ? 'border-accent bg-accent/15 text-ink'
                      : 'border-line/55 tone-panel-80 text-dim hover:border-line hover:text-ink'
                  )}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: `var(${swatch})` }}
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedId(isSelected ? null : inst.id)}
                    className="inline-flex items-center gap-1 cursor-pointer"
                    title="Click to adjust intensity"
                  >
                    <span className="font-semibold text-ink">{label}</span>
                    <span className="font-data text-[10px] text-dim">{pct}%</span>
                  </button>
                  {def?.mode === 'oneshot' && onPreviewImpact && (
                    <button
                      type="button"
                      onClick={() => onPreviewImpact(inst)}
                      title={`Replay ${label}`}
                      className="text-accent hover:text-ink cursor-pointer"
                    >
                      <Play className="h-2.5 w-2.5 fill-current" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeEffect(inst.id)}
                    title={`Remove ${label}`}
                    className="text-dim hover:text-alert cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )
            })}
            {effects.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  onChange([])
                  setSelectedId(null)
                }}
                className="ml-auto font-ui text-[10.5px] text-dim hover:text-alert cursor-pointer"
              >
                Clear all
              </button>
            )}
          </div>

          {/* Focused Effect Intensity Control */}
          {selectedInst && selectedDef && (
            <div className="flex items-center gap-2.5 border-t border-line/35 pt-2">
              <span className="font-ui text-[11px] font-semibold text-ink shrink-0">
                {selectedDef.label}
              </span>
              <Slider
                value={Math.round((selectedInst.intensity ?? selectedDef.defaultIntensity) * 100)}
                onChange={(v) => updateIntensity(selectedInst.id, v / 100)}
                min={10}
                max={100}
              />
              <span className="w-8 text-right font-data text-[11px] text-ink shrink-0">
                {Math.round((selectedInst.intensity ?? selectedDef.defaultIntensity) * 100)}%
              </span>
              {selectedDef.mode === 'oneshot' && onPreviewImpact && (
                <button
                  type="button"
                  onClick={() => onPreviewImpact(selectedInst)}
                  className="inline-flex items-center gap-1 border border-accent/60 bg-accent/15 px-2 py-0.5 font-ui text-[10.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer shrink-0"
                >
                  <Play className="h-2.5 w-2.5 fill-current" />
                  Replay
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Group Tabs */}
      <div className="flex items-center gap-1 border-b border-line/40 pb-1">
        {VISUAL_EFFECT_GROUPS.map((g) => {
          const active = group === g.id
          const count = countInGroup(g.id)
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setGroup(g.id)}
              title={g.description}
              className={cn(
                'inline-flex items-center gap-1.5 border px-2.5 py-1 font-ui text-[11px] font-semibold transition-colors cursor-pointer',
                active
                  ? 'border-accent bg-accent/15 text-ink'
                  : 'border-transparent text-dim hover:border-line/50 hover:text-ink'
              )}
            >
              <span>{g.label}</span>
              {count > 0 && (
                <span className="font-data text-[10px] text-accent">{count}</span>
              )}
            </button>
          )
        })}
      </div>

      {/* Visual Effect Tile Grid */}
      <div
        className={cn(
          'grid gap-1.5',
          compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
        )}
      >
        {defs.map((def) => {
          const isOn = activeById.has(def.id)
          const Icon = EFFECT_ICONS.get(def.id) ?? Sparkles
          return (
            <button
              key={def.id}
              type="button"
              onClick={() => toggleEffect(def.id)}
              title={def.description}
              className={cn(
                'group relative flex flex-col gap-1.5 overflow-hidden border p-2 text-left transition-colors cursor-pointer',
                isOn
                  ? 'border-accent bg-accent/12 text-ink'
                  : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
              )}
            >
              {/* Token-tinted atmospheric preview strip */}
              <div
                className="h-1.5 w-full"
                style={{
                  background: `linear-gradient(90deg, color-mix(in srgb, var(${def.swatchVar}) ${isOn ? 85 : 52}%, transparent), color-mix(in srgb, var(${def.swatchVar}) 14%, transparent))`
                }}
              />
              <div className="flex items-center gap-1.5">
                <Icon className={cn('h-3.5 w-3.5 shrink-0', isOn ? 'text-accent' : 'text-dim group-hover:text-ink')} />
                <span className="truncate font-ui text-[11.5px] font-semibold text-ink">{def.label}</span>
              </div>
              {!compact && (
                <span className="line-clamp-1 font-ui text-[10px] text-faint">{def.description}</span>
              )}
            </button>
          )
        })}
      </div>
      {/* Custom GPU Particle VFX Prefab Adder + VFX Studio Launch */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/35 pt-2">
        <span className="font-label text-[9px] font-bold caps-8 text-accent-soft">
          Add GPU VFX Prefab
        </span>
        <VfxPicker
          value=""
          placeholder="Add custom particle prefab…"
          onChange={(prefabId) => {
            if (!prefabId) return
            const key = `vfx:${prefabId}`
            if (!activeById.has(key)) {
              onChange([...effects, { id: key, intensity: 1 }])
            }
          }}
          className="min-w-[220px] flex-1 max-w-sm"
        />
      </div>
    </div>
  )
}
