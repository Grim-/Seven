import { useRef, useState, type MouseEvent } from 'react'
import { FolderOpen, Plus, Trash2 } from 'lucide-react'
import { shapeBounds, type Point, type Shape, type ShapeForm, type ShapeKind, type Size } from '@shared/shapes'
import { Button, askText, openMenu } from '../ui'
import { ShapeEditor } from './ShapeEditor'

type Zones = Record<string, ShapeForm>

export function useZoneTools(shapes: Zones, onChange: (shapes: Zones) => void, size: Size) {
  const [drawingShape, setDrawingShape] = useState<{ kind: ShapeKind; from?: Point } | null>(null)
  const [drawingTempShape, setDrawingTempShape] = useState<Shape | null>(null)
  const drawingTempShapeRef = useRef<Shape | null>(null)
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null)
  const selectedShapeForm = selectedShapeId ? shapes[selectedShapeId] : null

  function draw(kind: ShapeKind, from?: Point) {
    drawingTempShapeRef.current = null
    setDrawingTempShape(null)
    setSelectedShapeId(null)
    setDrawingShape({ kind, from })
  }

  function rename(id: string) {
    askText('Rename Zone Designator', 'Name', id, async name => {
      const key = name.trim()
      if (!key || key === id) return
      if (Object.hasOwn(shapes, key)) throw new Error('Zone name already in use.')
      const next = { ...shapes, [key]: shapes[id] }
      delete next[id]
      onChange(next)
      if (selectedShapeId === id) setSelectedShapeId(key)
    })
  }

  function remove(id: string) {
    const next = { ...shapes }
    delete next[id]
    onChange(next)
    if (selectedShapeId === id) setSelectedShapeId(null)
  }

  const shapeMenu = (e: MouseEvent, id: string) => openMenu(e, id, [
    { label: 'Rename Zone Designator', icon: <FolderOpen />, onSelect: () => rename(id) },
    { label: 'Delete Zone Designator', icon: <Trash2 />, danger: true, onSelect: () => remove(id) }
  ])

  const inspector = selectedShapeId && selectedShapeForm && (
    <div className="flex flex-col gap-3 p-3 text-[12px]">
      <div className="flex items-center justify-between border-b border-line/40 pb-2">
        <div>
          <div className="font-label text-[10px] font-bold caps-8 text-accent">Zone Designator</div>
          <div className="text-[14px] font-bold text-ink">{selectedShapeId}</div>
        </div>
        <span className="border border-line/50 tone-well-40 px-1.5 py-0.5 font-data text-[10px] caps text-dim">
          {selectedShapeForm.kind}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5 font-data text-[11px]">
        <div className="border border-line/45 tone-well-40 px-2.5 py-1.5">
          <div className="font-label text-[9px] caps-8 text-faint">Footprint</div>
          <div className="text-ink">
            {Math.round(shapeBounds(selectedShapeForm).w)}×{Math.round(shapeBounds(selectedShapeForm).h)} px
          </div>
        </div>
        <div className="border border-line/45 tone-well-40 px-2.5 py-1.5">
          <div className="font-label text-[9px] caps-8 text-faint">Origin</div>
          <div className="text-ink">
            ({Math.round(shapeBounds(selectedShapeForm).x)}, {Math.round(shapeBounds(selectedShapeForm).y)})
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="secondary" onClick={() => rename(selectedShapeId)}>Rename</Button>
        <Button size="sm" variant="secondary" icon={<Plus />} onClick={() => draw('box')}>Draw Another</Button>
        <Button size="sm" variant="ghost" className="text-alert" onClick={() => remove(selectedShapeId)}>Delete</Button>
      </div>
    </div>
  )
  const overlay = (drawingShape || selectedShapeForm) && (
    <ShapeEditor size={size} selected={selectedShapeId} onSelect={setSelectedShapeId}
      drawing={drawingShape?.kind ?? null} from={drawingShape?.from}
      shapes={drawingShape ? (drawingTempShape ? [drawingTempShape] : []) :
        selectedShapeId && selectedShapeForm ? [{ id: selectedShapeId, label: selectedShapeId, form: selectedShapeForm }] : []}
      onChange={list => {
        if (drawingShape) {
          drawingTempShapeRef.current = list[list.length - 1] ?? null
          setDrawingTempShape(drawingTempShapeRef.current)
        } else if (selectedShapeId && list[0]) onChange({ ...shapes, [selectedShapeId]: list[0].form })
      }}
      onDrawn={id => {
        const finished = drawingTempShapeRef.current
        drawingTempShapeRef.current = null
        setDrawingTempShape(null)
        setDrawingShape(null)
        setSelectedShapeId(null)
        if (!id || !finished) return
        askText('New Zone Designator', 'Name', 'Zone ' + (Object.keys(shapes).length + 1), async name => {
          const key = name.trim()
          if (!key || Object.hasOwn(shapes, key)) throw new Error('Choose a unique zone name.')
          onChange({ ...shapes, [key]: finished.form })
          setSelectedShapeId(key)
        })
      }}
      newLabel="New Zone" passThrough onMenu={shapeMenu} className="absolute left-0 top-0">
      <div style={{ width: size.w, height: size.h }} />
    </ShapeEditor>
  )
  const tools = <>
    <Button size="sm" onClick={() => draw('box')}>Box Zone</Button>
    <Button size="sm" onClick={() => draw('outline')}>Polygon Zone</Button>
  </>
  return { tools, overlay, inspector, draw, shapeMenu, selectedShapeId, select: setSelectedShapeId }
}
