import { useMemo } from 'react'
import { RotateCcw } from 'lucide-react'
import { propertyInput, type GraphProperty, type PropertyOverrides } from '@shared/graphTypes'
import { cn } from '../../lib/cn'
import { InlinePortEditor, hasPortEditor } from '../nodeGraph/portEditors'

export interface BoardPropertyOverridesProps {
  /** Exposed (or all) `GraphProperty` definitions from the target board / mutator graph. */
  properties: readonly GraphProperty[] | undefined
  /** Overrides stored at this call site (only keys explicitly customized are present). */
  overrides: PropertyOverrides | undefined
  /** Optional inherited overrides from a parent template (e.g. Map Object template → placed instance). */
  inheritedOverrides?: PropertyOverrides
  /** Label for the inherited source when resetting (defaults to `'graph default'`). */
  inheritedLabel?: string
  onChange: (next: PropertyOverrides | undefined) => void
  className?: string
}

/**
 * Shared typed property-override form for Logic Boards, Storyboards, and Map Mutators.
 * Renders every `exposed` property using its registered rich port editor (Damage Type, VFX, Dice Roll,
 * Number, etc.) with live fallback to `inheritedOverrides` → graph default and 1-click Reset.
 */
export function BoardPropertyOverrides({
  properties,
  overrides,
  inheritedOverrides,
  inheritedLabel = 'graph default',
  onChange,
  className
}: BoardPropertyOverridesProps) {
  const exposed = useMemo(
    () => (properties ?? []).filter((p) => p.exposed),
    [properties]
  )

  if (exposed.length === 0) return null

  const setKey = (id: string, value: unknown) => {
    const next: PropertyOverrides = { ...(overrides ?? {}), [id]: value }
    onChange(next)
  }

  const resetKey = (id: string) => {
    if (!overrides || !(id in overrides)) return
    const next = { ...overrides }
    delete next[id]
    onChange(Object.keys(next).length > 0 ? next : undefined)
  }

  const groups = new Map<string, GraphProperty[]>()
  for (const prop of exposed) {
    const heading = prop.section?.trim() || ''
    const list = groups.get(heading)
    if (list) list.push(prop)
    else groups.set(heading, [prop])
  }

  return (
    <div className={cn('flex flex-col gap-2 border-t border-line/35 pt-2 font-ui', className)}>
      {[...groups.entries()].map(([heading, props]) => (
        <div key={heading || '_default'} className="flex flex-col gap-1.5">
          {heading && (
            <span className="font-label text-[9px] font-bold caps-8 text-dim">{heading}</span>
          )}
          {props.map((prop) => {
            const spec = propertyInput(prop)
            if (!hasPortEditor(spec)) return null
            const isOverridden = Boolean(overrides && prop.id in overrides && overrides[prop.id] !== undefined)
            const inheritedVal = inheritedOverrides?.[prop.id]
            const effectiveValue = isOverridden
              ? overrides![prop.id]
              : inheritedVal !== undefined
                ? inheritedVal
                : prop.value

            return (
              <div
                key={prop.id}
                className={cn(
                  'flex flex-col gap-1 border px-2 py-1.5',
                  isOverridden
                    ? 'border-accent/45 bg-accent/6'
                    : 'border-line/35 tone-well-40'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className={cn(
                        'h-1.5 w-1.5 shrink-0',
                        isOverridden ? 'bg-accent' : 'bg-line/70'
                      )}
                      title={isOverridden ? 'Custom override on this instance' : `Using ${inheritedLabel}`}
                    />
                    <span className="truncate text-[11px] font-medium text-ink" title={prop.hint}>
                      {prop.name}
                    </span>
                  </div>
                  {isOverridden ? (
                    <button
                      type="button"
                      onClick={() => resetKey(prop.id)}
                      title={`Reset "${prop.name}" back to ${inheritedLabel}`}
                      className="inline-flex shrink-0 items-center gap-0.5 text-[10px] text-dim hover:text-accent cursor-pointer"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      <span>Reset</span>
                    </button>
                  ) : (
                    <span className="shrink-0 font-label text-[9px] text-faint">default</span>
                  )}
                </div>
                <InlinePortEditor
                  wide
                  spec={spec}
                  value={effectiveValue}
                  onChange={(raw) => setKey(prop.id, raw)}
                />
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
