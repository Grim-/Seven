import { useState, type DragEvent } from 'react'
import { childLayers, groupsIn, moveInto, withChildren, type MapLayer } from '@shared/maps'

export type DropSpot = 'into' | 'before' | 'after'

export interface LayerDrag {
  /** What a row being dragged over would take, if dropped now. */
  spotOn: (id: string) => DropSpot | null
  /** Drag handlers for a row; `holds` says it takes layers inside it. */
  rowProps: (layer: MapLayer, holds: boolean) => {
    draggable: true
    onDragStart: (e: DragEvent) => void
    onDragOver: (e: DragEvent) => void
    onDragLeave: () => void
    onDrop: (e: DragEvent) => void
    onDragEnd: () => void
  }
}

/** Dragging layer rows to reorder them or put them in groups; `picked` rows go together when one of them is dragged. */
export function useLayerDrag(layers: MapLayer[], picked: ReadonlySet<string>, onChange: (layers: MapLayer[]) => void): LayerDrag {
  const [dragged, setDragged] = useState<string[]>([])
  const [over, setOver] = useState<{ id: string; spot: DropSpot } | null>(null)

  const end = () => {
    setDragged([])
    setOver(null)
  }

  const drop = (target: { id: string; spot: DropSpot }) => {
    let next = layers
    if (target.spot === 'into') {
      for (const id of dragged) if (id !== target.id) next = moveInto(next, id, target.id)
    } else {
      const group = groupsIn(layers).find((g) => childLayers(g)?.some((c) => c.id === target.id))?.id ?? null
      for (const id of dragged) if (id !== target.id) next = moveInto(next, id, group)
      const moving = new Set(dragged)
      const reorder = (list: MapLayer[]): MapLayer[] => {
        if (!list.some((l) => l.id === target.id)) return list.map((l) => (childLayers(l) ? withChildren(l, reorder(childLayers(l) ?? [])) : l))
        const rest = list.filter((l) => !moving.has(l.id))
        const at = rest.findIndex((l) => l.id === target.id) + (target.spot === 'after' ? 1 : 0)
        return [...rest.slice(0, at), ...list.filter((l) => moving.has(l.id)), ...rest.slice(at)]
      }
      next = reorder(next)
    }
    onChange(next)
  }

  return {
    spotOn: (id) => (over?.id === id ? over.spot : null),
    rowProps: (layer, holds) => ({
      draggable: true,
      onDragStart: (e) => {
        e.stopPropagation()
        const ids = picked.has(layer.id) ? [...picked] : [layer.id]
        setDragged(ids)
        e.dataTransfer.setData('text/plain', layer.id)
        e.dataTransfer.effectAllowed = 'move'
      },
      onDragOver: (e) => {
        if (!dragged.length || dragged.includes(layer.id)) return
        e.preventDefault()
        e.stopPropagation()
        const box = e.currentTarget.getBoundingClientRect()
        const y = (e.clientY - box.top) / box.height
        const spot: DropSpot = holds && y > 0.25 && y < 0.75 ? 'into' : y < 0.5 ? 'before' : 'after'
        if (over?.id !== layer.id || over.spot !== spot) setOver({ id: layer.id, spot })
      },
      onDragLeave: () => setOver((o) => (o?.id === layer.id ? null : o)),
      onDrop: (e) => {
        e.preventDefault()
        e.stopPropagation()
        if (over && !dragged.includes(layer.id)) drop(over)
        end()
      },
      onDragEnd: end
    })
  }
}
