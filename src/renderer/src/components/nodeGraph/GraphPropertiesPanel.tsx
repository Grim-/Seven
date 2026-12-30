import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Plug, Plus, Trash2 } from 'lucide-react'
import { newPropertyId, type GraphDoc, type GraphProperty } from '@shared/graphTypes'
import { PictureGridButton, type PictureChoice } from '../canvasEditor/PictureGrid'
import type { MenuItem } from '../ui'
import { GraphPropertyRow } from './GraphPropertyRow'

/**
 * A graph's properties; the exposed ones are what whatever runs the graph shows and sets. Each is a row that opens to
 * its settings and is dragged onto the canvas to place it there; right-click a row for the same actions as its buttons.
 * `types` are the types the board can hold, as pictures (`propertyTypeChoices`); `reveal` opens that property (one just
 * made from a node).
 */
export function GraphPropertiesPanel({
  graph,
  types,
  reveal,
  onChange
}: {
  graph: GraphDoc
  types: readonly PictureChoice[]
  reveal?: string | null
  onChange: (next: GraphProperty[]) => void
}) {
  const list = [...(graph.properties ?? [])]
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const toggle = (id: string) => setOpen((prev) => (prev.has(id) ? new Set([...prev].filter((o) => o !== id)) : new Set([...prev, id])))
  useEffect(() => {
    if (reveal) setOpen((prev) => new Set([...prev, reveal]))
  }, [reveal])

  const patch = (id: string, change: Partial<GraphProperty>) => onChange(list.map((p) => (p.id === id ? { ...p, ...change } : p)))
  const move = (from: number, to: number) => {
    const next = [...list]
    const [p] = next.splice(from, 1)
    if (p) next.splice(to, 0, p)
    onChange(next)
  }
  const actionsOf = (p: GraphProperty, i: number): MenuItem[] => [
    { label: p.exposed ? 'Stop exposing' : 'Expose', icon: <Plug className="h-3 w-3" />, hint: 'Shown and set by whatever runs this graph', onSelect: () => patch(p.id, { exposed: p.exposed ? undefined : true }) },
    { label: 'Move up', icon: <ArrowUp className="h-3 w-3" />, disabled: i === 0, onSelect: () => move(i, i - 1) },
    { label: 'Move down', icon: <ArrowDown className="h-3 w-3" />, disabled: i === list.length - 1, onSelect: () => move(i, i + 1) },
    { label: 'Remove', icon: <Trash2 className="h-3 w-3" />, danger: true, onSelect: () => onChange(list.filter((q) => q.id !== p.id)) }
  ]
  const add = (type: string) => {
    const choice = types.find((t) => t.value === type)
    if (!choice) return
    const id = newPropertyId(graph, choice.label)
    onChange([...list, { id, name: choice.label, type }])
    setOpen((prev) => new Set([...prev, id]))
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-line/50 px-2 py-1">
        <span className="flex-1 font-ui text-[10.5px] text-faint">{list.length ? 'Drag one onto the canvas to use it' : 'None yet: add one, or right-click a value node'}</span>
        <PictureGridButton title="Add a property" icon={<Plus className="h-4 w-4" />} choices={types} value={null} onChange={add} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {list.map((p, i) => (
          <GraphPropertyRow key={p.id} property={p} types={types} open={open.has(p.id)} actions={actionsOf(p, i)} onToggle={() => toggle(p.id)} onPatch={(change) => patch(p.id, change)} />
        ))}
      </div>
    </div>
  )
}
