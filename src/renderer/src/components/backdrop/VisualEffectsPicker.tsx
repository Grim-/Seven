import { useState } from 'react'
import { Play, X } from 'lucide-react'
import {
  VISUAL_EFFECT_GROUPS,
  visualEffectDef,
  visualEffectGroupOf,
  visualEffectsByGroup,
  type VisualEffectGroup,
  type VisualEffectInstance
} from '@shared/visualEffects'
import { cn } from '../../lib/cn'
import { NamedIcon } from '../ui'
import { EffectParamRow } from './EffectParamRow'
import { effectDisplay, effectSourceViewsInGroup } from './effectSources'
import './sources/all'

/**
 * Shared Visual Effects Picker. Stacks any number of continuous effects (Atmosphere, Lighting, Lens) and
 * one-shot Impacts. Every effect's settings come from its def (`EffectParamRow`), so new effects need no UI work.
 *
 * `group` locks it to one group (no group tabs; settings always shown) while leaving the other groups'
 * effects in `effects` untouched — so one effects list can be edited from a separate panel per group.
 */
export function VisualEffectsPicker({
  effects,
  onChange,
  onPreviewImpact,
  compact = false,
  paramsInline = false,
  group: lockedGroup,
  className
}: {
  effects: readonly VisualEffectInstance[]
  onChange: (next: VisualEffectInstance[]) => void
  onPreviewImpact?: (effect: VisualEffectInstance) => void
  compact?: boolean
  /** Show every active effect's full settings instead of click-to-reveal chips. */
  paramsInline?: boolean
  /** Edit only this group's effects. */
  group?: VisualEffectGroup
  className?: string
}) {
  const [tabGroup, setTabGroup] = useState<VisualEffectGroup>('atmosphere')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const group = lockedGroup ?? tabGroup
  const inline = paramsInline || Boolean(lockedGroup)

  const shown = lockedGroup ? effects.filter((e) => visualEffectGroupOf(e.id) === lockedGroup) : [...effects]
  const others = lockedGroup ? effects.filter((e) => visualEffectGroupOf(e.id) !== lockedGroup) : []
  const activeById = new Map(shown.map((e) => [e.id, e]))
  const defs = visualEffectsByGroup(group)
  const selectedInst = selectedId ? (activeById.get(selectedId) ?? null) : null

  const commit = (next: VisualEffectInstance[]) => onChange([...others, ...next])

  const toggleEffect = (id: string) => {
    if (activeById.has(id)) {
      commit(shown.filter((e) => e.id !== id))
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
    commit([...shown, nextInst])
    setSelectedId(def.id)
    if (def.mode === 'oneshot') onPreviewImpact?.(nextInst)
  }

  const removeEffect = (id: string) => {
    commit(shown.filter((e) => e.id !== id))
    if (selectedId === id) setSelectedId(null)
  }

  const patchEffect = (id: string, patch: Partial<VisualEffectInstance>) => {
    commit(
      shown.map((e) => {
        if (e.id !== id) return e
        const next: VisualEffectInstance = { ...e, ...patch }
        for (const key of Object.keys(next) as (keyof VisualEffectInstance)[]) if (next[key] === undefined) delete next[key]
        return next
      })
    )
  }

  const rowFor = (inst: VisualEffectInstance) => (
    <EffectParamRow
      key={inst.id}
      inst={inst}
      onPatch={(patch) => patchEffect(inst.id, patch)}
      onRemove={() => removeEffect(inst.id)}
      onReplay={onPreviewImpact ? () => onPreviewImpact(inst) : undefined}
    />
  )

  const countInGroup = (g: VisualEffectGroup): number => shown.filter((e) => visualEffectGroupOf(e.id) === g).length

  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      {inline && shown.length > 0 && (
        <div className="flex flex-col border border-line/45 tone-well-60">{shown.map(rowFor)}</div>
      )}

      {!inline && shown.length > 0 && (
        <div className="flex flex-col gap-2 border border-line/45 tone-well-60 p-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {shown.map((inst) => {
              const def = visualEffectDef(inst.id)
              const { label, icon } = effectDisplay(inst.id)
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
                  <NamedIcon name={icon} className="h-3 w-3 shrink-0" />
                  <button
                    type="button"
                    onClick={() => setSelectedId(isSelected ? null : inst.id)}
                    className="inline-flex items-center gap-1 cursor-pointer"
                    title="Click to tune this effect"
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
            {shown.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  commit([])
                  setSelectedId(null)
                }}
                className="ml-auto font-ui text-[10.5px] text-dim hover:text-alert cursor-pointer"
              >
                Clear all
              </button>
            )}
          </div>
          {selectedInst && <div className="border border-line/35">{rowFor(selectedInst)}</div>}
        </div>
      )}

      {!lockedGroup && (
        <div className="flex items-center gap-1 border-b border-line/40 pb-1">
          {VISUAL_EFFECT_GROUPS.map((g) => {
            const active = group === g.id
            const count = countInGroup(g.id)
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setTabGroup(g.id)}
                title={g.description}
                className={cn(
                  'inline-flex items-center gap-1.5 border px-2.5 py-1 font-ui text-[11px] font-semibold transition-colors cursor-pointer',
                  active ? 'border-accent bg-accent/15 text-ink' : 'border-transparent text-dim hover:border-line/50 hover:text-ink'
                )}
              >
                <span>{g.label}</span>
                {count > 0 && <span className="font-data text-[10px] text-accent">{count}</span>}
              </button>
            )
          })}
        </div>
      )}

      {!effectSourceViewsInGroup(group).some((v) => v.ownsGroupTiles) && (
      <div className={cn('grid gap-1.5', compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4')}>
        {defs.map((def) => {
          const isOn = activeById.has(def.id)
          return (
            <button
              key={def.id}
              type="button"
              onClick={() => toggleEffect(def.id)}
              title={def.description}
              className={cn(
                'group relative flex flex-col gap-1.5 overflow-hidden border p-2 text-left transition-colors cursor-pointer',
                isOn ? 'border-accent bg-accent/12 text-ink' : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
              )}
            >
              <div
                className="h-1.5 w-full"
                style={{
                  background: `linear-gradient(90deg, color-mix(in srgb, var(${def.swatchVar}) ${isOn ? 85 : 52}%, transparent), color-mix(in srgb, var(${def.swatchVar}) 14%, transparent))`
                }}
              />
              <div className="flex items-center gap-1.5">
                <NamedIcon
                  name={def.icon}
                  className={cn('h-3.5 w-3.5 shrink-0', isOn ? 'text-accent' : 'text-dim group-hover:text-ink')}
                />
                <span className="truncate font-ui text-[11.5px] font-semibold text-ink">{def.label}</span>
              </div>
              {!compact && <span className="line-clamp-1 font-ui text-[10px] text-faint">{def.description}</span>}
            </button>
          )
        })}
      </div>
      )}

      {effectSourceViewsInGroup(group).map(
        (view) =>
          view.PickerSection && (
            <view.PickerSection
              key={view.prefix}
              activeIds={new Set(activeById.keys())}
              active={shown}
              onAdd={(inst) => {
                if (activeById.has(inst.id)) return
                commit([...shown, inst])
                setSelectedId(inst.id)
              }}
              onRemove={removeEffect}
              compact={compact}
            />
          )
      )}
    </div>
  )
}
