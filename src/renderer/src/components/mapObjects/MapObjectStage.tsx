import { useMemo, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { Crosshair, EyeOff, Images, Maximize, RotateCcw, Trash2 } from 'lucide-react'
import { frameLines, withBoxLines } from '@shared/boxEdit'
import type { StoredMapObject } from '@shared/game/mapObjects'
import type { ComponentDef } from '@shared/game/core/registry'
import { cleanInteractionPoints } from '@shared/game/core/params'
import { footprintBox, footprintRect, offsetFromCentre, pointOnPicture } from '@shared/game/mapObjectFootprint'
import { objectLook, type CollisionTypeId, type ObjectStateRule } from '@shared/maps'
import type { Bounds, Point, Size } from '@shared/shapes'
import { cn } from '../../lib/cn'
import type { UndoableSetter } from '../../lib/commandHistory'
import { useEscapeLayer } from '../../lib/escape'
import { failed } from '../../lib/notify'
import { ANY_STATE, deleteKeys, keySpec, registerKeybindGroup, registerKeybinds, useKeyActions } from '../../store/keybinds'
import { usePointActions } from '../game/InteractionPoints'
import { useCollisionTypes } from '../game/useCollisionTypes'
import { footprintFits, useOpaqueBounds } from '../maps/footprintFits'
import { MAP_CELL } from '../maps/mapNewSource'
import { MapPicture } from '../pictures/MapPicture'
import { boxPlace, spotOver } from '../space/boxFrame'
import { EditableBox } from '../space/EditableBox'
import { Viewport } from '../space/Viewport'
import { Popover, StageChip, StageChips, openMenu, type MenuItem } from '../ui'
import { naturalSize, usePictureChoices, type PickedLook } from './usePictureChoices'

registerKeybindGroup({ id: 'mapObject', title: 'Map object studio', order: 63 })
registerKeybinds([
  { id: 'mapObject.footprint', group: 'mapObject', label: 'Draw the footprint', hint: 'Draws or stops drawing the object’s collision footprint.', defaultSpec: keySpec('C') },
  { id: 'mapObject.point', group: 'mapObject', label: 'Place interaction points', hint: 'Places or stops placing interaction points.', defaultSpec: keySpec('I') },
  { id: 'mapObject.player', group: 'mapObject', label: 'Try it as the player', hint: 'Walks the player around the object.', defaultSpec: keySpec('P') }
])

const POINT_HIT = 12
const PAD_TILES = 2
const PICTURE_HANDLES = ['e', 's', 'se'] as const

/** What a click on the stage does: pick things, draw the footprint, or drop a point. */
export type StageMode = 'select' | 'footprint' | 'point' | 'player'

export type PickedObjectPart = 'picture' | 'footprint' | number | null

const between = (a: Point, b: Point): Bounds => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  w: Math.abs(a.x - b.x),
  h: Math.abs(a.y - b.y)
})

interface Props {
  object: StoredMapObject
  /** The state being edited; null edits the base look. */
  state: ObjectStateRule | null
  onState: (patch: Partial<ObjectStateRule>, label: string) => void
  mode: StageMode
  onMode: (mode: StageMode) => void
  picked: PickedObjectPart
  onPick: (picked: PickedObjectPart) => void
  showGrid?: boolean
  set: UndoableSetter<StoredMapObject>
}

/**
 * Full-viewport pannable, zoomable interactive stage for Map Object Studio on `Viewport` + `EditableBox`.
 * Wheel/pinch zooms around the cursor, drag empty grid space to pan, `+ / − / Fit` in the corner, and
 * counter-scaled markers & `StageChips` stay crisp at every zoom level.
 */
export function MapObjectStage({
  object,
  state,
  onState,
  mode,
  onMode,
  picked,
  onPick,
  showGrid = true,
  set
}: Props) {
  const gridRef = useRef<HTMLDivElement>(null)
  const drawing = useRef<Point | null>(null)
  const [drawn, setDrawn] = useState<Bounds | null>(null)
  const size = object.size
  const points = useMemo(() => cleanInteractionPoints(object.interactionPoints), [object.interactionPoints])
  const actions = usePointActions(object.comps)

  const look = objectLook({ image: object.image, collision: object.collision, opacity: 1, visible: true }, state)
  const image = look.image
  const collision = look.collision

  const art = useOpaqueBounds(image)
  const picture: Bounds = { x: 0, y: 0, ...size }
  const footprint = drawn ?? footprintRect(object.collisionBox, size)
  const footprintSnap = useMemo(
    () => withBoxLines(frameLines({ x: 0, y: 0, ...size }), art ? [footprintRect(art, size)] : []),
    [art, size]
  )

  const pad = MAP_CELL * PAD_TILES
  const cols = Math.max(1, Math.ceil(size.w / MAP_CELL)) + PAD_TILES * 2
  const rows = Math.max(1, Math.ceil(size.h / MAP_CELL)) + PAD_TILES * 2
  const grid: Bounds = { x: -pad, y: -pad, w: cols * MAP_CELL, h: rows * MAP_CELL }
  const tileLines = useMemo(
    () => ({
      x: Array.from({ length: cols + 1 }, (_, i) => (i - PAD_TILES) * MAP_CELL),
      y: Array.from({ length: rows + 1 }, (_, i) => (i - PAD_TILES) * MAP_CELL)
    }),
    [cols, rows]
  )

  const setFootprint = (rect: Bounds | undefined, label: string) =>
    set((o) => ({ ...o, collisionBox: rect ? footprintBox(rect, o.size) : undefined }), label)
  const collisionTypes = useCollisionTypes()
  const setCollision = (next: CollisionTypeId) =>
    state ? onState({ collision: next }, 'State collision') : set((o) => ({ ...o, collision: next }), 'Collision')
  const setPoints = (next: ComponentDef[], label: string) => set((o) => ({ ...o, interactionPoints: next }), label)
  const addPoint = (spot: Point) => {
    const next = [...points, { type: 'interactionPoint', action: '', ...offsetFromCentre(spot, size) }]
    setPoints(next, 'Add point')
    onPick(next.length - 1)
  }
  const deletePoint = (index: number) => {
    onPick(null)
    setPoints(points.filter((_, i) => i !== index), 'Delete point')
  }
  const applyLook = (pick: PickedLook | null) =>
    state
      ? onState({ image: pick?.image || undefined }, 'State picture')
      : set(
          (o) => ({ ...o, image: pick?.image ?? '', size: pick?.size ?? o.size, graphicSource: pick?.source }),
          pick ? 'Pick picture' : 'Clear picture'
        )
  const pictures = usePictureChoices(object, image, applyLook)
  const ownSize = () =>
    void naturalSize(object.image, object.graphicSource)
      .then((own) => set((o) => ({ ...o, size: own }), "Picture's own size"))
      .catch(failed("Could not read the picture's size"))

  const at = (e: { clientX: number; clientY: number }): Point =>
    gridRef.current ? spotOver(gridRef.current, grid, e) : { x: 0, y: 0 }

  const pct = (p: Point) => ({
    left: `${((p.x - grid.x) / grid.w) * 100}%`,
    top: `${((p.y - grid.y) / grid.h) * 100}%`
  })

  useEscapeLayer(mode !== 'select' || picked !== null, () => (mode !== 'select' ? onMode('select') : onPick(null)))
  useKeyActions([
    { id: 'mapObject.footprint', state: ANY_STATE, run: () => onMode(mode === 'footprint' ? 'select' : 'footprint') },
    { id: 'mapObject.point', state: ANY_STATE, run: () => onMode(mode === 'point' ? 'select' : 'point') },
    { id: 'mapObject.player', state: ANY_STATE, run: () => onMode('player') },
    ...deleteKeys(typeof picked === 'number' ? () => deletePoint(picked) : null)
  ])

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.stopPropagation()
    if (mode === 'point') {
      addPoint(at(e))
      onMode('select')
      return
    }
    if (mode !== 'footprint') return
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
    const clamped: Bounds = {
      x: Math.max(0, Math.min(size.w - 2, rect.x)),
      y: Math.max(0, Math.min(size.h - 2, rect.y)),
      w: Math.min(size.w - Math.max(0, rect.x), rect.w),
      h: Math.min(size.h - Math.max(0, rect.y), rect.h)
    }
    if (clamped.w > 2 && clamped.h > 2) setFootprint(clamped, 'Draw footprint')
    onPick('footprint')
    onMode('select')
  }

  const fits = footprintFits(image, object.collisionBox, (box) => set((o) => ({ ...o, collisionBox: box }), 'Fit footprint'))
  const collisionItems: MenuItem[] = collisionTypes.map((c) => ({
    label: c.label,
    hint: c.value === collision ? 'On' : undefined,
    onSelect: () => setCollision(c.value)
  }))
  const pictureItems: MenuItem[] = [
    ...pictures.items,
    ...(state
      ? [
          {
            label: 'Use the base picture',
            icon: <RotateCcw className="h-3.5 w-3.5" />,
            disabled: !state.image,
            onSelect: () => onState({ image: undefined }, 'State picture')
          }
        ]
      : [{ label: "Picture's own size", icon: <Maximize className="h-3.5 w-3.5" />, disabled: !object.image, onSelect: ownSize }])
  ]
  const pointItems = (index: number): MenuItem[] => [
    { label: 'Delete point', icon: <Trash2 className="h-3.5 w-3.5" />, hint: 'Del', danger: true, onSelect: () => deletePoint(index) }
  ]
  const openStageMenu = (e: MouseEvent, where: Point) =>
    openMenu(e, object.name || 'Map Object', [
      { label: 'Add point here', icon: <Crosshair className="h-3.5 w-3.5" />, onSelect: () => addPoint(where) },
      { separator: true, label: '' },
      ...fits,
      { separator: true, label: '' },
      ...pictureItems
    ])

  const inert = mode !== 'select' ? 'pointer-events-none' : undefined

  /** Counter-scaled floating chips anchored 8 screen pixels above `box` regardless of Viewport zoom. */
  const chipsAt = (box: Bounds, children: ReactNode) => (
    <div
      data-hit
      style={{
        ...pct({ x: box.x + box.w / 2, y: box.y }),
        transform: 'scale(calc(1 / var(--zoom, 1))) translate(-50%, calc(-100% - 8px))',
        transformOrigin: '0 0'
      }}
      className="absolute z-30"
    >
      <StageChips className="w-max max-w-[60vw]">{children}</StageChips>
    </div>
  )

  return (
    <div className="relative flex h-full min-h-0 w-full flex-1 overflow-hidden">
      {pictures.picker}
      <Viewport
        bounds={grid}
        subject={object.id}
        place={`mapObject.${object.id}`}
        zoomOnDoubleClick
        onBlank={() => onPick(null)}
        onBlankMenu={openStageMenu}
        className="h-full w-full flex-1 tone-well-30"
      >
        <div ref={gridRef} style={boxPlace(grid)} className="absolute select-none border border-line/35 tone-panel-35">
          <StageGrid cols={cols} rows={rows} showGrid={showGrid} pictureSize={size} />

          {mode !== 'select' && (
            <div
              data-hit
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onContextMenu={(e) => {
                e.preventDefault()
                onMode('select')
              }}
              className="absolute inset-0 z-20 cursor-crosshair touch-none"
            />
          )}

          <EditableBox
            box={picture}
            extent={{ w: grid.w, h: grid.h }}
            origin={{ x: grid.x, y: grid.y }}
            selected={picked === 'picture' && !state}
            movable={false}
            handles={PICTURE_HANDLES}
            options={{ min: 4, keepAspect: true }}
            snap={tileLines}
            onSelect={() => onPick('picture')}
            onCommit={(b) => set((o) => ({ ...o, size: { w: Math.round(b.w), h: Math.round(b.h) } }), 'Resize picture')}
            onMenu={(e) => openMenu(e, state ? `${state.name || 'State'} picture` : 'Picture', pictureItems)}
            title="Click for picture options · drag right, bottom or corner handle to resize (Shift frees aspect ratio)"
            className={cn('tone-well-50', picked === 'picture' ? 'outline outline-1 outline-accent' : 'outline outline-1 outline-line/60', inert)}
          >
            <div
              className="pointer-events-none absolute inset-0"
              style={{ opacity: look.visible ? look.opacity : 0.22 }}
            >
              {image ? (
                <MapPicture image={image} alt={object.name} className="h-full w-full object-fill" />
              ) : (
                <span className="flex h-full items-center justify-center font-label text-[9px] caps text-faint">
                  Click to pick art
                </span>
              )}
            </div>

            {!look.visible && (
              <div
                style={{
                  transform: 'scale(calc(1 / var(--zoom, 1))) translate(-50%, -50%)',
                  transformOrigin: '0 0'
                }}
                className="pointer-events-none absolute left-1/2 top-1/2 flex items-center gap-1 border border-warn/60 bg-bg/90 px-2 py-0.5 font-label text-[9.5px] font-bold caps-5 text-warn"
              >
                <EyeOff className="h-3 w-3" /> Hidden in state
              </div>
            )}

            {Boolean(collision) && (
              <EditableBox
                box={footprint}
                extent={size}
                selected={picked === 'footprint'}
                options={{ within: picture, min: 2 }}
                snap={footprintSnap}
                onSelect={() => onPick('footprint')}
                onCommit={(b) => setFootprint(b, 'Shape footprint')}
                onMenu={(e) => openMenu(e, 'Footprint', [...collisionItems, { separator: true, label: '' }, ...fits])}
                title="Footprint: drag to move · handles to shape (snaps to drawn art; Alt places freely)"
                className={cn(
                  'border-2 border-dashed',
                  collision === 'passable' ? 'border-tint-cyan/70 bg-tint-cyan/12' : 'border-alert bg-alert/20',
                  inert
                )}
              />
            )}
          </EditableBox>

          {points.map((p, i) => {
            const spot = pointOnPicture({ x: Number(p.x ?? 0), y: Number(p.y ?? 0) }, size)
            const isPicked = picked === i
            return (
              <EditableBox
                key={i}
                box={{ x: spot.x - POINT_HIT / 2, y: spot.y - POINT_HIT / 2, w: POINT_HIT, h: POINT_HIT }}
                extent={{ w: grid.w, h: grid.h }}
                origin={{ x: grid.x, y: grid.y }}
                handles={[]}
                snap={tileLines}
                onSelect={() => onPick(i)}
                onCommit={(b) =>
                  setPoints(
                    points.map((q, j) =>
                      j === i ? { ...q, ...offsetFromCentre({ x: b.x + POINT_HIT / 2, y: b.y + POINT_HIT / 2 }, size) } : q
                    ),
                    'Move point'
                  )
                }
                onMenu={(e) => openMenu(e, String(p.action || 'Point'), pointItems(i))}
                title={`${String(p.action || 'Any action')} (${Number(p.x ?? 0)}, ${Number(p.y ?? 0)}px): drag to move · Del to delete`}
                className={cn('flex items-center justify-center', inert)}
              >
                <span
                  style={{ transform: 'scale(calc(1 / var(--zoom, 1))) rotate(45deg)' }}
                  className={cn(
                    'pointer-events-none block h-2.5 w-2.5 border-2 border-accent shadow-panel transition-colors',
                    isPicked ? 'bg-accent' : 'bg-bg/85'
                  )}
                />
              </EditableBox>
            )
          })}

          {picked === 'picture' &&
            chipsAt(
              picture,
              <>
                <StageChip
                  icon={<Images />}
                  label={state ? `${state.name || 'State'} art` : 'Picture'}
                  title="Change picture"
                  onClick={(e) => openMenu(e, 'Picture', pictureItems)}
                />
                {state ? (
                  <StageChip
                    icon={<RotateCcw />}
                    label="Base picture"
                    disabled={!state.image}
                    title="Use the base picture in this state"
                    onClick={() => onState({ image: undefined }, 'State picture')}
                  />
                ) : (
                  <>
                    <StageChip icon={<Maximize />} label="Own size" disabled={!object.image} title="Reset to natural pixel dimensions" onClick={ownSize} />
                    <StageChip label={`${size.w} × ${size.h}px`} title="Drag right/bottom/corner handle or use Dimensions in the Object slate" />
                  </>
                )}
              </>
            )}

          {picked === 'footprint' &&
            chipsAt(
              footprint,
              <>
                {collisionTypes.map((c) => (
                  <StageChip key={c.value || 'none'} label={c.label} on={collision === c.value} solid title={c.note} onClick={() => setCollision(c.value)} />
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
                return { x: spot.x, y: spot.y, w: 0, h: 0 }
              })(),
              <>
                <Popover
                  side="bottom"
                  align="center"
                  className="w-56 p-2"
                  trigger={
                    <StageChip
                      icon={<Crosshair />}
                      label={String(points[picked].action || 'Any action')}
                      on={Boolean(points[picked].action)}
                      title="What this point is for"
                    />
                  }
                >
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
                <StageChip
                  label={`${Number(points[picked].x ?? 0) >= 0 ? '+' : ''}${Number(points[picked].x ?? 0)}, ${Number(points[picked].y ?? 0) >= 0 ? '+' : ''}${Number(points[picked].y ?? 0)}`}
                  title="Offset from object center in pixels"
                />
                <StageChip icon={<Trash2 />} danger title="Delete point [Del]" onClick={() => deletePoint(picked)} />
              </>
            )}
        </div>
      </Viewport>
    </div>
  )
}

/** Tile lines (`32×32px`) surrounding the picture with center-axis guides so footprints and offsets read against real map tiles. */
function StageGrid({
  cols,
  rows,
  showGrid,
  pictureSize
}: {
  cols: number
  rows: number
  showGrid: boolean
  pictureSize: Size
}) {
  const w = cols * MAP_CELL
  const h = rows * MAP_CELL
  const ox = PAD_TILES * MAP_CELL
  const oy = PAD_TILES * MAP_CELL
  const cx = ox + pictureSize.w / 2
  const cy = oy + pictureSize.h / 2
  const tileLines = showGrid
    ? [
        ...Array.from({ length: cols + 1 }, (_, i) => `M${i * MAP_CELL} 0V${h}`),
        ...Array.from({ length: rows + 1 }, (_, i) => `M0 ${i * MAP_CELL}H${w}`)
      ].join('')
    : ''

  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
    >
      {showGrid && <path d={tileLines} fill="none" className="stroke-line/35" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
      <path
        d={`M${cx} 0V${h}M0 ${cy}H${w}`}
        fill="none"
        className="stroke-accent/20"
        strokeDasharray="3 3"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
