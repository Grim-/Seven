import { useState, type ReactNode } from 'react'
import {
  CloudRain,
  Compass,
  Crown,
  Flame,
  Footprints,
  Hammer,
  Lock,
  MapPin,
  PackageOpen,
  Plus,
  Puzzle,
  Radio,
  ShieldCheck,
  Sparkles,
  Swords,
  Trash2
} from 'lucide-react'
import {
  CampSite,
  CommandTable,
  Communicator,
  Container,
  Destructible,
  Flammable,
  Lockable,
  PlaceMapPortal,
  PlaceScene,
  ZoneAtmosphere,
  ZoneAura,
  ZoneEncounters,
  ZonePuzzle,
  ZoneSafety,
  ZoneTerrain
} from '@shared/game/components'
import { componentClass, resolveParams, type ComponentDef, type ParamSpec } from '@shared/game/core'
import { BrowsePick } from '../ui'

export type EcsInspectorScope = 'region' | 'place' | 'object'

interface PaletteItem {
  type: string
  label: string
  icon: ReactNode
}

const REGION_PALETTE: PaletteItem[] = [
  { type: ZoneSafety.type, label: 'Zone Safety', icon: <ShieldCheck className="h-3.5 w-3.5 text-ok" /> },
  { type: ZoneEncounters.type, label: 'Zone Encounters', icon: <Swords className="h-3.5 w-3.5 text-alert" /> },
  { type: ZoneTerrain.type, label: 'Zone Terrain', icon: <Footprints className="h-3.5 w-3.5 text-warn" /> },
  { type: ZoneAura.type, label: 'Zone Aura', icon: <Sparkles className="h-3.5 w-3.5 text-secondary-ink" /> },
  { type: ZoneAtmosphere.type, label: 'Zone Atmosphere', icon: <CloudRain className="h-3.5 w-3.5 text-tint-cyan" /> },
  { type: ZonePuzzle.type, label: 'Zone Puzzle', icon: <Puzzle className="h-3.5 w-3.5 text-accent" /> }
]

const PLACE_PALETTE: PaletteItem[] = [
  { type: PlaceScene.type, label: 'Place Scene', icon: <Compass className="h-3.5 w-3.5 text-accent" /> },
  { type: PlaceMapPortal.type, label: 'Map Portal', icon: <MapPin className="h-3.5 w-3.5 text-tint-cyan" /> },
  { type: CampSite.type, label: 'Camp Site', icon: <Flame className="h-3.5 w-3.5 text-warn" /> },
  { type: Container.type, label: 'Container', icon: <PackageOpen className="h-3.5 w-3.5 text-accent" /> },
  { type: CommandTable.type, label: 'Command Table', icon: <Crown className="h-3.5 w-3.5 text-warn" /> },
  ...REGION_PALETTE
]

const OBJECT_PALETTE: PaletteItem[] = [
  { type: Container.type, label: 'Container', icon: <PackageOpen className="h-3.5 w-3.5 text-accent" /> },
  { type: Lockable.type, label: 'Lockable', icon: <Lock className="h-3.5 w-3.5 text-warn" /> },
  { type: Flammable.type, label: 'Flammable', icon: <Flame className="h-3.5 w-3.5 text-alert" /> },
  { type: Destructible.type, label: 'Destructible', icon: <Hammer className="h-3.5 w-3.5 text-warn" /> },
  { type: CampSite.type, label: 'Camp Site', icon: <Flame className="h-3.5 w-3.5 text-ok" /> },
  { type: Communicator.type, label: 'Communicator', icon: <Radio className="h-3.5 w-3.5 text-tint-cyan" /> },
  { type: CommandTable.type, label: 'Command Table', icon: <Crown className="h-3.5 w-3.5 text-warn" /> }
]

function paletteFor(scope: EcsInspectorScope): PaletteItem[] {
  if (scope === 'region') return REGION_PALETTE
  if (scope === 'place') return PLACE_PALETTE
  return OBJECT_PALETTE
}

/**
 * Pure visual ECS Component inspector for Regions, Places, and Map Objects.
 * Auto-renders typed controls from each registered Component's `PARAMS` schema
 * (zero raw JSON, zero raw `<select>`, zero hardcoded special cases).
 */
export function ZoneCompsEditor({
  scope,
  comps,
  onChange
}: {
  scope: EcsInspectorScope
  comps: ComponentDef[]
  onChange: (next: ComponentDef[]) => void
}) {
  const [picking, setPicking] = useState(false)
  const palette = paletteFor(scope)

  const addComponent = (type: string) => {
    const Cls = componentClass(type)
    const defaults = Cls ? resolveParams(Cls.PARAMS, {}) : {}
    onChange([...comps, { type, ...defaults }])
    setPicking(false)
  }

  const updateParam = (index: number, key: string, value: unknown) => {
    const next = comps.map((c, i) => (i === index ? { ...c, [key]: value } : c))
    onChange(next)
  }

  const removeComp = (index: number) => {
    onChange(comps.filter((_, i) => i !== index))
  }

  const renderField = (index: number, key: string, spec: ParamSpec, rawValue: unknown) => {
    const label = spec.label || key.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase())
    const val = rawValue !== undefined ? rawValue : spec.default

    if (spec.kind === 'flag') {
      return (
        <label key={key} title={spec.description} className="flex items-center justify-between gap-2 text-[11.5px] text-ink cursor-pointer">
          <span className="truncate">{label}</span>
          <input
            type="checkbox"
            checked={Boolean(val)}
            onChange={(e) => updateParam(index, key, e.target.checked)}
          />
        </label>
      )
    }

    if (spec.kind === 'choice' && spec.choices?.length) {
      return (
        <div key={key} className="flex flex-col gap-0.5">
          <span className="text-[10.5px] text-dim">{label}</span>
          <BrowsePick
            value={String(val ?? spec.default ?? '')}
            options={spec.choices.map((ch) => ({ value: ch, label: spec.labels?.[ch] ?? ch, group: label }))}
            placeholder={label}
            clearable={false}
            onChange={(v) => v !== null && updateParam(index, key, v)}
          />
        </div>
      )
    }

    if (spec.kind === 'number' || spec.kind === 'duration') {
      return (
        <div key={key} className="flex items-center justify-between gap-2">
          <span className="truncate text-[11px] text-dim" title={spec.description}>{label}</span>
          <input
            type="number"
            min={spec.min}
            max={spec.max}
            step={spec.max !== undefined && spec.max <= 5 ? 0.1 : 1}
            value={typeof val === 'number' ? val : Number(spec.default ?? 0)}
            onChange={(e) => {
              const n = Number(e.target.value)
              if (Number.isFinite(n)) updateParam(index, key, n)
            }}
            className="h-7 w-24 border border-line/55 tone-well-80 px-2 text-right font-data text-[11.5px] text-ink focus:border-accent focus:outline-none"
          />
        </div>
      )
    }

    if (spec.kind === 'list') {
      const textVal = Array.isArray(val) ? val.join(', ') : ''
      return (
        <div key={key} className="flex flex-col gap-0.5">
          <span className="text-[10.5px] text-dim" title={spec.description}>{label} (comma-separated)</span>
          <input
            value={textVal}
            onChange={(e) =>
              updateParam(
                index,
                key,
                e.target.value
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              )
            }
            placeholder="e.g. fire, oil"
            className="h-7 border border-line/55 tone-well-80 px-2 text-[11.5px] text-ink focus:border-accent focus:outline-none"
          />
        </div>
      )
    }

    if (spec.long) {
      return (
        <div key={key} className="flex flex-col gap-0.5">
          <span className="text-[10.5px] text-dim">{label}</span>
          <textarea
            rows={2}
            value={String(val ?? '')}
            onChange={(e) => updateParam(index, key, e.target.value)}
            placeholder={spec.description}
            className="resize-y border border-line/55 tone-well-80 p-1.5 text-[11.5px] text-ink focus:border-accent focus:outline-none"
          />
        </div>
      )
    }

    return (
      <div key={key} className="flex flex-col gap-0.5">
        <span className="text-[10.5px] text-dim" title={spec.description}>{label}</span>
        <input
          value={String(val ?? '')}
          onChange={(e) => updateParam(index, key, e.target.value)}
          placeholder={spec.description}
          className="h-7 border border-line/55 tone-well-80 px-2 text-[11.5px] text-ink focus:border-accent focus:outline-none"
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <span className="font-label text-[10px] font-bold caps-8 text-accent-soft">
          ECS Components ({comps.length})
        </span>
        <button
          type="button"
          onClick={() => setPicking((v) => !v)}
          className="shell-slate flex h-7 items-center gap-1 border-l-2 border-l-accent px-2.5 text-[11px] font-semibold text-ink hover:text-accent cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          {picking ? 'Close Palette' : 'Add Component'}
        </button>
      </div>

      {/* Visual Picture/Icon Component Picker Palette */}
      {picking && (
        <div className="grid grid-cols-2 gap-1.5 border border-accent/40 tone-panel-80 p-2">
          {palette.map((item) => {
            const Cls = componentClass(item.type)
            return (
              <button
                key={item.type}
                type="button"
                onClick={() => addComponent(item.type)}
                className="shell-slate flex items-start gap-2 border-l-2 border-l-accent/60 p-2 text-left transition-all hover:-translate-y-0.5 hover:border-l-accent cursor-pointer"
              >
                <span className="mt-0.5 shrink-0">{item.icon}</span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-display text-[11.5px] font-bold text-ink">{item.label}</span>
                  {Cls?.DESCRIPTION && (
                    <span className="line-clamp-2 text-[10px] leading-snug text-dim">{Cls.DESCRIPTION}</span>
                  )}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {/* Attached Component Cards */}
      {comps.length === 0 ? (
        <div className="border border-dashed border-line/50 p-3 text-center text-[11.5px] text-dim">
          No ECS components attached yet. Add components to define safety, terrain, auras, portals, containers, locks, or interactivity.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {comps.map((comp, idx) => {
            const Cls = componentClass(comp.type)
            const meta = palette.find((p) => p.type === comp.type)
            const params = Cls?.PARAMS ?? {}
            return (
              <div key={`${comp.type}-${idx}`} className="shell-slate flex flex-col gap-2 border-l-2 border-l-accent/70 p-2.5">
                <div className="flex items-center justify-between gap-2 border-b border-line/30 pb-1.5">
                  <div className="flex items-center gap-1.5">
                    {meta?.icon ?? <Sparkles className="h-3.5 w-3.5 text-accent" />}
                    <span className="font-display text-[12px] font-bold text-ink">
                      {meta?.label || comp.type}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeComp(idx)}
                    title="Remove component"
                    className="text-dim hover:text-alert cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex flex-col gap-1.5">
                  {Object.entries(params).map(([key, spec]) =>
                    renderField(idx, key, spec, (comp as Record<string, unknown>)[key])
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
