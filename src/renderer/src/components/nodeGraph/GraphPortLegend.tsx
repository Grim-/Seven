import { useMemo } from 'react'
import { graphTypeRegistry, portShapeOf, type GraphNodeSpec } from '@shared/graphTypes'
import { cn } from '../../lib/cn'
import { PortSocketGlyph } from './PortSocket'
import type { GraphNodeItem, GraphPortShape, GraphPortTone } from './types'

export interface PortLegendEntry {
  label: string
  tone: GraphPortTone
  shape: GraphPortShape
  hint: string
}

/**
 * Builds the port legend automatically from the registered types actually used by an editor's node definitions
 * (or live graph nodes for editors without typed `GraphNodeSpec`s, such as Storyboards).
 */
export function buildPortLegend(opts: {
  defs?: readonly GraphNodeSpec[]
  nodes?: readonly GraphNodeItem[]
}): PortLegendEntry[] {
  const { defs, nodes } = opts
  if (defs && defs.length > 0) {
    const typeIds = new Set<string>()
    for (const def of defs) {
      for (const p of def.inputs) typeIds.add(p.type.type)
      for (const p of def.outputs) typeIds.add(p.type.type)
    }
    const families = new Map<string, { tone: GraphPortTone; shape: GraphPortShape; order: number; types: string[] }>()
    let hasCollection = false
    for (const id of typeIds) {
      const t = graphTypeRegistry.get(id)
      if (!t || !t.family) continue
      const shape = portShapeOf(t.id)
      if (shape === 'collection' || t.fieldable) hasCollection = true
      const cur = families.get(t.family)
      const tone = (t.tone ?? 'default') as GraphPortTone
      const order = t.flow === 'event' ? 0 : (t.order ?? 100)
      if (!cur) {
        families.set(t.family, { tone, shape: t.flow === 'event' ? 'flow' : 'value', order, types: [t.label] })
      } else {
        if (!cur.types.includes(t.label)) cur.types.push(t.label)
        if (order < cur.order) cur.order = order
      }
    }
    const entries: PortLegendEntry[] = [...families.entries()]
      .sort((a, b) => a[1].order - b[1].order)
      .map(([label, info]) => ({
        label,
        tone: info.tone,
        shape: info.shape,
        hint: `${label}: ${info.types.slice(0, 6).join(', ')}${info.types.length > 6 ? '…' : ''}`
      }))
    if (hasCollection) {
      entries.push({
        label: 'Group / Grid',
        tone: 'ok',
        shape: 'collection',
        hint: 'Diamond sockets carry multiple items (Character Group, Bursts) or a 2D map grid'
      })
    }
    return entries
  }

  // Fallback for flow-first boards (Storyboards): inspect rendered port shapes/tones
  const hasFlow = !nodes?.length || nodes.some((n) => n.inputs === undefined || n.outputs.some((o) => o.shape === 'flow' || o.flow === 'event'))
  const entries: PortLegendEntry[] = []
  if (hasFlow) {
    entries.push({
      label: 'Story Flow',
      tone: 'alert',
      shape: 'flow',
      hint: 'Arrow sockets connect what happens next in the scene or board'
    })
  }
  return entries
}

/**
 * Compact, data-driven port shape & colour legend shared across all four node editors.
 */
export function GraphPortLegend({
  defs,
  nodes,
  className
}: {
  defs?: readonly GraphNodeSpec[]
  nodes?: readonly GraphNodeItem[]
  className?: string
}) {
  const entries = useMemo(() => buildPortLegend({ defs, nodes }), [defs, nodes])
  if (!entries.length) return null

  return (
    <div className={cn('flex flex-wrap items-center gap-2.5 text-[10px] text-dim', className)}>
      <span className="font-label font-bold caps-8 text-faint">Sockets:</span>
      {entries.map((item) => (
        <span key={`${item.shape}:${item.label}`} title={item.hint} className="inline-flex items-center gap-1 cursor-help">
          <PortSocketGlyph shape={item.shape} tone={item.tone} />
          <span>{item.label}</span>
        </span>
      ))}
    </div>
  )
}
