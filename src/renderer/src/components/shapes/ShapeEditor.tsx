import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { frameLines, withBoxLines } from '@shared/boxEdit'
import { EditableBox } from '../space/EditableBox'
import { EditableOutline } from '../space/EditableOutline'
import { boxForm, shapeBounds, tooSmall, type Point, type Shape, type ShapeForm, type ShapeKind, type Size } from '@shared/shapes'
import { cn } from '../../lib/cn'
import { boundsStyle } from './boundsStyle'
import { OutlinePath } from './OutlinePath'

interface Drag {
  mode: 'draw'
  id: string
  start: Point
  origin: ShapeForm
  made?: Shape
  el: Element
}

interface Props {
  size: Size
  shapes: Shape[]
  onChange: (shapes: Shape[]) => void
  selected: string | null
  onSelect: (id: string | null) => void
  drawing: ShapeKind | null
  onDrawn: (id: string | null) => void
  newLabel: string
  newId?: () => string
  from?: Point
  passThrough?: boolean
  onMenu?: (e: MouseEvent, id: string) => void
  marks?: (shape: Shape) => ReactNode
  children: ReactNode
  className?: string
}

const MIN = 0.015
const CLOSE = 0.02

const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n))

export function ShapeEditor({ size, shapes, onChange, selected, onSelect, drawing, onDrawn, newLabel, newId = () => crypto.randomUUID(), from, passThrough = false, onMenu, marks, children, className }: Props) {
  const box = useRef<HTMLSpanElement>(null)
  const drag = useRef<Drag | null>(null)
  const [pending, setPending] = useState<Point[]>([])
  const [cursor, setCursor] = useState<Point | null>(null)
  const [live, setLive] = useState<Shape | null>(null)
  const shown = live ? [...shapes.filter((s) => s.id !== live.id), live] : shapes
  const min = Math.min(size.w, size.h) * MIN

  useEffect(() => {
    setPending(drawing === 'outline' && from ? [from] : [])
  }, [drawing, from])

  useEffect(() => {
    if (!drawing) return
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setPending([])
      onDrawn(null)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [drawing, onDrawn])

  const point = (e: PointerEvent): Point => {
    const r = box.current!.getBoundingClientRect()
    return { x: clamp(((e.clientX - r.left) / r.width) * size.w, size.w), y: clamp(((e.clientY - r.top) / r.height) * size.h, size.h) }
  }
  const setForm = (id: string, form: ShapeForm) => onChange(shapes.map((s) => (s.id === id ? { ...s, form } : s)))
  const drawForm = (d: Drag, form: ShapeForm) => {
    d.made = { ...d.made!, form }
    setLive(d.made)
    onChange([...shapes.filter((s) => s.id !== d.id), d.made])
  }

  const begin = (e: PointerEvent, d: Omit<Drag, 'el'>) => {
    e.stopPropagation()
    const el = e.currentTarget as Element
    el.setPointerCapture(e.pointerId)
    drag.current = { ...d, el }
    onSelect(d.id)
  }

  const finishOutline = (all: Point[]) => {
    const points = all.filter((p, i) => i === 0 || Math.hypot(p.x - all[i - 1].x, p.y - all[i - 1].y) >= min)
    setPending([])
    if (points.length < 3) return onDrawn(null)
    const shape: Shape = { id: newId(), label: newLabel, form: { kind: 'outline', points } }
    onChange([...shapes, shape])
    onSelect(shape.id)
    onDrawn(shape.id)
  }

  const onDown = (e: PointerEvent) => {
    if (!drawing) return onSelect(null)
    if (e.button !== 0) return
    e.stopPropagation()
    const p = point(e)
    if (drawing === 'outline') {
      const first = pending[0]
      if (first && pending.length >= 3 && Math.hypot(p.x - first.x, p.y - first.y) < Math.min(size.w, size.h) * CLOSE) return finishOutline(pending)
      return setPending([...pending, p])
    }
    const shape: Shape = { id: newId(), label: newLabel, form: boxForm(p, p) }
    onChange([...shapes, shape])
    begin(e, { mode: 'draw', id: shape.id, start: p, origin: shape.form, made: shape })
  }

  const onMove = (e: PointerEvent) => {
    if (drawing === 'outline') setCursor(point(e))
    const d = drag.current
    if (!d) return
    drawForm(d, boxForm(d.start, point(e)))
  }

  const onUp = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    if (d.el.hasPointerCapture(e.pointerId)) d.el.releasePointerCapture(e.pointerId)
    drag.current = null
    setLive(null)
    if (d.mode !== 'draw') return
    if (d.made && tooSmall(d.made.form, min)) {
      onChange(shapes.filter((s) => s.id !== d.id))
      return onDrawn(null)
    }
    onDrawn(d.id)
  }

  const onDouble = (e: MouseEvent) => {
    if (drawing !== 'outline') return
    e.stopPropagation()
    finishOutline(pending)
  }

  const snapFor = (id: string) => withBoxLines(frameLines({ x: 0, y: 0, ...size }), shapes.filter((s) => s.id !== id && s.form.kind === 'box').map((s) => shapeBounds(s.form)))

  const handle = (p: Point) => ({ left: `${(p.x / size.w) * 100}%`, top: `${(p.y / size.h) * 100}%` })

  return (
    <span
      ref={box}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onDoubleClick={onDouble}
      onContextMenuCapture={
        drawing
          ? (e) => {
              e.preventDefault()
              e.stopPropagation()
              setPending([])
              onDrawn(null)
            }
          : undefined
      }
      className={cn(
        'relative inline-block select-none',
        drawing ? 'z-[24] pointer-events-auto cursor-crosshair' : cn('z-[6]', passThrough && 'pointer-events-none'),
        className
      )}
    >
      {children}
      {shown.map((s) => {
        const on = s.id === selected
        const b = shapeBounds(s.form)
        if (s.form.kind === 'box' && !(drawing && live?.id === s.id))
          return (
            <EditableBox
              key={s.id}
              box={b}
              extent={size}
              selected={on && !drawing}
              options={{ within: { x: 0, y: 0, ...size }, min }}
              snap={snapFor(s.id)}
              onSelect={() => onSelect(s.id)}
              onCommit={(next) => setForm(s.id, { kind: 'box', ...next })}
              onMenu={onMenu && ((e) => onMenu(e, s.id))}
              data-on={on || undefined}
              className={cn('shape-edit', drawing ? 'pointer-events-none' : 'pointer-events-auto')}
            >
              <span className="shape-edit-tag">{s.label}</span>
              {marks && <span className="shape-marks">{marks(s)}</span>}
            </EditableBox>
          )
        if (s.form.kind === 'outline' && !(drawing && live?.id === s.id))
          return (
            <EditableOutline
              key={s.id}
              points={s.form.points}
              extent={size}
              selected={on && !drawing}
              snap={snapFor(s.id)}
              onSelect={() => onSelect(s.id)}
              onCommit={(points) => setForm(s.id, { kind: 'outline', points })}
              onMenu={onMenu && ((e) => onMenu(e, s.id))}
              className={cn(drawing && '[&_*]:pointer-events-none!')}
              shapeClassName={cn('stroke-[3]', on ? 'fill-cyan/7 stroke-cyan' : 'fill-accent/7 stroke-accent')}
            >
              <span style={boundsStyle(b, size)} data-on={on || undefined} className="shape-edit shape-edit-outline pointer-events-none absolute">
                <span className="shape-edit-tag">{s.label}</span>
                {marks && <span className="shape-marks">{marks(s)}</span>}
              </span>
            </EditableOutline>
          )
        return (
          <span key={s.id} style={boundsStyle(b, size)} data-on={on || undefined} className="shape-edit pointer-events-none absolute">
            <span className="shape-edit-tag">{s.label}</span>
            {marks && <span className="shape-marks">{marks(s)}</span>}
          </span>
        )
      })}
      {drawing === 'outline' && pending.length > 0 && (
        <span className="pointer-events-none absolute inset-0">
          <OutlinePath points={cursor ? [...pending, cursor] : pending} bounds={{ x: 0, y: 0, ...size }} closed={false} />
          {pending.map((p, i) => (
            <span key={i} style={handle(p)} className="shape-handle shape-point" />
          ))}
        </span>
      )}
    </span>
  )
}
