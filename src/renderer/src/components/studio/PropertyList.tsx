import { useMemo } from 'react'
import { graphTypeRegistry, propertyText, type GraphProperty } from '@shared/graphTypes'
import { cn } from '../../lib/cn'
import { typeColor } from '../nodeGraph/propertyTypeChoices'

function bySection(properties: readonly GraphProperty[]): [string, GraphProperty[]][] {
  const sections = new Map<string, GraphProperty[]>()
  for (const p of properties) sections.set(p.section ?? '', [...(sections.get(p.section ?? '') ?? []), p])
  return [...sections]
}

/** The properties a graph exposes, read-only: each with its type's colour and what it starts as, under its section; the hint is its tooltip. */
export function PropertyList({
  properties = [],
  nameOf,
  className
}: {
  properties?: readonly GraphProperty[]
  /** Names a stored id (`usePropertyNames`). */
  nameOf?: (id: string) => string | undefined
  className?: string
}) {
  const sections = useMemo(() => bySection(properties.filter((p) => p.exposed)), [properties])
  if (!sections.length) return null
  return (
    <div className={cn('flex flex-col gap-1.5 border-t border-line/35 pt-1.5', className)}>
      {sections.map(([section, list]) => (
        <div key={section} className="flex flex-col gap-0.5">
          {section && sections.length > 1 && <span className="font-label text-[9px] font-semibold caps-8 text-faint">{section}</span>}
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
            {list.map((p) => {
              const type = graphTypeRegistry.get(p.type)?.label ?? p.type
              const starts = propertyText(p, nameOf)
              return (
                <div key={p.id} title={[`${p.name} (${type})`, p.hint, starts && `Starts as: ${starts}`].filter(Boolean).join('\n')} className="flex min-w-0 items-center gap-1.5 text-[10.5px] leading-4">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: typeColor(p.type) }} />
                  <span className="min-w-0 flex-1 truncate text-dim">{p.name}</span>
                  <span className={cn('max-w-[50%] truncate font-data text-[10px]', starts ? 'text-ink' : 'text-faint')}>{starts || 'empty'}</span>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
