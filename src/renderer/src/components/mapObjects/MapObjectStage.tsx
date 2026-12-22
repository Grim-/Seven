import { useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { Crosshair, Images, Maximize, RotateCcw, Trash2 } from 'lucide-react'
import { frameLines, withBoxLines } from '@shared/boxEdit'
import type { StoredMapObject } from '@shared/game/mapObjects'
import type { ComponentDef } from '@shared/game/core/registry'
import { cleanInteractionPoints } from '@shared/game/core/params'
import { footprintBox, footprintRect, offsetFromCentre, pointOnPicture } from '@shared/game/mapObjectFootprint'
import type { ObjectStateRule, PropCollision } from '@shared/maps'
import type { Bounds, Point } from '@shared/shapes'
import { cn } from '../../lib/cn'
import type { UndoableSetter } from '../../lib/commandHistory'
import { isEditableKeyboardTarget } from '../../lib/commandHistory'
import { failed } from '../../lib/notify'
import { usePointActions } from '../game/InteractionPoints'
import { COLLISION_CHOICES } from '../maps/collisionChoices'
import { footprintFits, useOpaqueBounds } from '../maps/footprintFits'
import { MAP_CELL } from '../maps/mapNewSource'
import { MapPicture } from '../pictures/MapPicture'
import { EditableBox } from '../space/EditableBox'
import { Popover, StageChip, StageChips, openMenu, type MenuItem } from '../ui'
import { naturalSize, usePictureChoices, type PickedLook } from './usePictureChoices'

const POINT_SIZE = 8
const PICTURE_HANDLES = ['e', 's', 'se'] as const

/** What a click on the stage does: pick things, draw the footprint, or drop a point. */
export type StageMode = 'select' | 'footprint' | 'point'

type Picked = 'picture' | 'footprint' | number | null

const between = (a: Point, b: Point): Bounds => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) })

interface Props {
  object: StoredMapObject
  /** The state being edited; null edits the base look. */
  state: ObjectStateRule | null
  onState: (patch: Partial<ObjectStateRule>, label: string) => void
  mode: StageMode
  onMode: (mode: StageMode) => void
  set: UndoableSetter<StoredMapObject>
}

/**
 * The object on its tile grid, fitted to the space it has. Click the picture, its footprint or a point and
 * that thing's chips appear on it; with a state picked, picture and collision edits go to that state.
 */
export function MapObjectStage({ object, state, onState, mode, onMode, set }: Props) {
  const gridRef = useRef<HTMLDivElement>(null)
  const drawing = useRef<Point | null>(null)
  const [picked, setPicked] = useState<Picked>(null)
  const [drawn, setDrawn] = useState<Bounds | null>(null)
  const size = object.size
  const points = useMemo(() => cleanInteractionPoints(object.interactionPoints), [object.interactionPoints])
  const actions = usePointActions(object.comps)
  const art = useOpaqueBounds(object.image)
  const picture: Bounds = { x: 0, y: 0, ...size }
  const footprint = drawn ?? footprintRect(object.collisionBox, size)
  const footprintSnap = useMemo(() => withBoxLines(frameLines({ x: 0, y: 0, ...size }), art ? [footprintRect(art, size)] : []), [art, size])
  const cols = Math.ceil(size.w / MAP_CELL) + 2
  const rows = Math.ceil(size.h / MAP_CELL) + 2
  const grid: Bounds = { x: -MAP_CELL, y: -MAP_CELL, w: cols * MAP_CELL, h: rows * MAP_CELL }
  const tileLines = useMemo(() => ({ x: Array.from({ length: cols + 1 }, (_, i) => (i - 1) * MAP_CELL), y: Array.from({ length: rows + 1 }, (_, i) => (i - 1) * MAP_CELL) }), [cols, rows])

  const image = state?.image || object.image
  const collision = state?.collision ?? object.collision
  const setFootprint = (rect: Bounds | undefined, label: string) => set((o) => ({ ...o, collisionBox: rect ? footprintBox(rect, o.size) : undefined }), label)
  const setCollision = (next: PropCollision) => (state ? onState({ collision: next }, 'State collision') : set((o) => ({ ...o, collision: next }), 'Collision'))
  const setPoints = (next: ComponentDef[], label: string) => set((o) => ({ ...o, interactionPoints: next }), label)
  const addPoint = (spot: Point) => setPoints([...points, { type: 'interactionPoint', action: '', ...offsetFromCentre(spot, size) }], 'Add point')
  const deletePoint = (index: number) => {
    setPicked(null)
    setPoints(points.filter((_, i) => i !== index), 'Delete point')
  }
  const look = (pick: PickedLook | null) =>
    state
      ? onState({ image: pick?.image || undefined }, 'State picture')
      : set((o) => ({ ...o, image: pick?.image ?? '', size: pick?.size ?? o.size, graphicSource: pick?.source }), pick ? 'Pick picture' : 'Clear picture')
  const pictures = usePictureChoices(object, image, look)
  const ownSize = () =>
    void naturalSize(object.image, object.graphicSource)
      .then((own) => set((o) => ({ ...o, size: own }), "Picture's own size"))
      .catch(failed("Could not read the picture's size"))

  /** A pointer position in picture pixels (the picture's top-left is 0, 0). */
  const at = (e: { clientX: number; clientY: number }): Point => {
    const r = gridRef.current?.getBoundingClientRect()
    if (!r || r.width <= 0 || r.height <= 0) return { x: 0, y: 0 }
    return { x: grid.x + ((e.clientX - r.left) / r.width) * grid.w, y: grid.y + ((e.clientY - r.top) / r.height) * grid.h }
  }
  const pct = (p: Point) => ({ left: `${((p.x - grid.x) / grid.w) * 100}%`, top: `${((p.y - grid.y) / grid.h) * 100}%` })

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isEditableKeyboardTarget(e.target)) return
      const k = e.key.toLowerCase()
      if (k === 'escape' && mode !== 'select') onMode('select')
      else if (k === 'escape' && picked !== null) setPicked(null)
      else if (k === 'c') onMode(mode === 'footprint' ? 'select' : 'footprint')
      else if (k === 'i') onMode(mode === 'point' ? 'select' : 'point')
      else if (e.key === 'Delete' && typeof picked === 'number') deletePoint(picked)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    if (mode === 'point') {
      addPoint(at(e))
      return onMode('select')
    }
    if (mode !== 'footprint') return setPicked(null)
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = at(e)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (drawing.current) setDrawn(between(drawing.current, at(e)))
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (!drawing.current) return
    const rect = between(drawing.current, at(e))
    drawing.current = null
    setDrawn(null)
    if (rect.w > 2 && rect.h > 2) setFootprint(rect, 'Draw footprint')
    setPicked('footprint')
    onMode('select')
  }

  const fits = footprintFits(object.image, object.collisionBox, (box) => set((o) => ({ ...o, collisionBox: box }), 'Fit footprint'))
  const collisionItems: MenuItem[] = COLLISION_CHOICES.map((c) => ({ label: c.label, hint: c.value === collision ? 'On' : undefined, onSelect: () => setCollision(c.value) }))
  const pictureItems: MenuItem[] = [
    ...pictures.items,
    ...(state ? [{ label: 'Use the base picture', icon: <RotateCcw className="h-3.5 w-3.5" />, disabled: !state.image, onSelect: () => onState({ image: undefined }, 'State picture') }] : []),
    ...(state ? [] : [{ label: "Picture's own size", icon: <Maximize className="h-3.5 w-3.5" />, disabled: !object.image, onSelect: ownSize }])
  ]
  const pointItems = (index: number): MenuItem[] => [{ label: 'Delete point', icon: <Trash2 className="h-3.5 w-3.5" />, hint: 'Del', danger: true, onSelect: () => deletePoint(index) }]
  const stageMenu = (e: MouseEvent) => {
    e.preventDefault()
    const where = at(e)
    openMenu(e, object.name, [{ label: 'Add point here', icon: <Crosshair className="h-3.5 w-3.5" />, onSelect: () => addPoint(where) }, { separator: true, label: '' }, ...fits])
  }
  const inert = mode !== 'select' ? 'pointer-events-none' : undefined
  const chipsAt = (box: Bounds, children: ReactNode) => (
    <div style={pct({ x: box.x + box.w / 2, y: box.y })} className="absolute -translate-x-1/2 -translate-y-[calc(100%+6px)]">
      <StageChips className="w-max max-w-[60vw]">{children}</StageChips>
    </div>
  )

  return (
    <div className="flex h-full min-h-0 w-full items-center justify-center p-10 [container-type:size]">
      {pictures.picker}
      <div
        ref={gridRef}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onContextMenu={stageMenu}
        style={{ aspectRatio: `${grid.w} / ${grid.h}`, ['--grid-ratio' as string]: grid.w / grid.h }}
        className={cn('relative w-[min(100cqw,calc(100cqh*var(--grid-ratio)))] touch-none select-none', mode !== 'select' && 'cursor-crosshair')}
      >
        <TileGrid cols={cols} rows={rows} />
        <EditableBox
          box={picture}
          extent={grid}
          origin={grid}
          selected={picked === 'picture' && !state}
          movable={false}
          handles={PICTURE_HANDLES}
          options={{ min: 4, keepAspect: true }}
          snap={tileLines}
          onSelect={() => setPicked('picture')}
          onCommit={(b) => set((o) => ({ ...o, size: { w: Math.round(b.w), h: Math.round(b.h) } }), 'Resize picture')}
          onMenu={(e) => openMenu(e, state ? `${state.name} picture` : 'Picture', pictureItems)}
          title="Click for its picture · drag its right or bottom edge to resize (Shift frees the shape)"
          className={cn('tone-well-40', picked === 'picture' && 'outline outline-1 outline-accent', inert)}
        >
          <div className="pointer-events-none absolute inset-0" style={{ opacity: state?.opacity }}>
            {image ? <MapPicture image={image} alt={object.name} className="h-full w-full object-fill" /> : <span className="flex h-full items-center justify-center font-label text-[9px] caps text-faint">No picture</span>}
          </div>
          <EditableBox
            box={footprint}
            extent={size}
            selected={picked === 'footprint'}
            options={{ within: picture, min: 2 }}
            snap={footprintSnap}
            onSelect={() => setPicked('footprint')}
            onCommit={(b) => setFootprint(b, 'Shape footprint')}
            onMenu={(e) => openMenu(e, 'Footprint', [...collisionItems, { separator: true, label: '' }, ...fits])}
            title="Footprint: click for collision · drag to move, handles to shape (snaps to the art; Alt places freely)"
            className={cn('border-2 border-dashed', collision === 'passable' ? 'border-tint-cyan/60 bg-tint-cyan/10' : 'border-alert bg-alert/20', inert)}
          />
        </EditableBox>
        {points.map((p, i) => {
          const spot = pointOnPicture({ x: Number(p.x ?? 0), y: Number(p.y ?? 0) }, size)
          return (
            <EditableBox
              key={i}
              box={{ x: spot.x - POINT_SIZE / 2, y: spot.y - POINT_SIZE / 2, w: POINT_SIZE, h: POINT_SIZE }}
              extent={grid}
              origin={grid}
              handles={[]}
              snap={tileLines}
              onSelect={() => setPicked(i)}
              onCommit={(b) => setPoints(points.map((q, j) => (j === i ? { ...q, ...offsetFromCentre({ x: b.x + POINT_SIZE / 2, y: b.y + POINT_SIZE / 2 }, size) } : q)), 'Move point')}
              onMenu={(e) => openMenu(e, String(p.action || 'Point'), pointItems(i))}
              title={`${String(p.action || 'Any action')}: click for its action · drag to move · Del to delete`}
              className={cn('min-h-2.5 min-w-2.5 rotate-45 border-2 border-accent', picked === i ? 'bg-accent' : 'bg-accent/40', inert)}
            />
          )
        })}

        {picked === 'picture' &&
          chipsAt(
            picture,
            <>
              <StageChip icon={<Images />} label={state ? `${state.name} picture` : 'Picture'} title="Change the picture" onClick={(e) => openMenu(e, 'Picture', pictureItems)} />
              {state ? (
                <StageChip icon={<RotateCcw />} label="Base picture" disabled={!state.image} title="Show the base picture in this state" onClick={() => onState({ image: undefined }, 'State picture')} />
              ) : (
                <>
                  <StageChip icon={<Maximize />} label="Own size" disabled={!object.image} title="Back to the picture's own size" onClick={ownSize} />
                  <StageChip label={`${size.w} × ${size.h}`} title="Drag the right or bottom edge to resize" />
                </>
              )}
            </>
          )}

        {picked === 'footprint' &&
          chipsAt(
            footprint,
            <>
              {COLLISION_CHOICES.map((c) => (
                <StageChip key={c.value} label={c.label} on={collision === c.value} solid title={c.hint} onClick={() => setCollision(c.value)} />
              ))}
              <span className="w-1" />
              {fits.map((f) => (
                <StageChip key={f.label} icon={f.icon} label={f.label} disabled={f.disabled} onClick={() => f.onSelect?.()} />
              ))}
            </>
          )}

        {typeof picked === 'number' &&
          points[picked] &&
          chipsAt(
            (() => {
              const spot = pointOnPicture({ x: Number(points[picked].x ?? 0), y: Number(points[picked].y ?? 0) }, size)
              return { x: spot.x, y: spot.y - POINT_SIZE, w: 0, h: 0 }
            })(),
            <>
              <Popover side="bottom" align="center" className="w-56 p-2" trigger={<StageChip icon={<Crosshair />} label={String(points[picked].action || 'Any action')} on={Boolean(points[picked].action)} title="What this point is for" />}>
                {(close) => (
                  <StageChips className="justify-start">
                    {['', ...actions].map((a) => (
                      <StageChip
                        key={a || 'any'}
                        label={a || 'Any action'}
                        on={String(points[picked].action ?? '') === a}
                        solid
                        onClick={() => {
                          setPoints(points.map((q, j) => (j === picked ? { ...q, action: a } : q)), 'Point action')
                          close()
                        }}
                      />
                    ))}
                  </StageChips>
                )}
              </Popover>
              <StageChip icon={<Trash2 />} danger title="Delete point [Del]" onClick={() => deletePoint(picked)} />
            </>
          )}
      </div>
    </div>
  )
}

/** Tile lines one cell beyond the picture on every side, so the footprint reads against real tiles. */
function TileGrid({ cols, rows }: { cols: number; rows: number }) {
  const lines = [...Array.from({ length: cols + 1 }, (_, i) => `M${i} 0V${rows}`), ...Array.from({ length: rows + 1 }, (_, i) => `M0 ${i}H${cols}`)].join('')
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="none">
      <path d={lines} fill="none" className="stroke-line/40" strokeWidth={1} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
