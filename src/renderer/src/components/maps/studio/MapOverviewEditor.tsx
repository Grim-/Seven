import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ArrowLeft, Crosshair, FlipHorizontal2, Maximize2, Plus, RotateCw, Sparkles, Trash2, X } from 'lucide-react'
import { materialOfCode } from '@shared/extensions/mapGen/materials'
import { transformMap, transformedSize } from '@shared/graphTypes'
import { mapGraphResult } from '@shared/mapGen/nodes/result'
import type { HeldMap } from '@shared/mapLayers'
import { COLLISION_CHUNK, keysSpan, readChunkKey } from '@shared/mapLayers/chunk'
import { canDeleteChunk, contiguousChunkNeighbors, stampChunkPlan } from '@shared/mapLayers/chunkGridEdit'
import { overviewLevels } from '@shared/mapLayers/overview'
import { spaceArea, type MapSpace } from '@shared/maps'
import type { Bounds, Point } from '@shared/shapes'
import { cn } from '../../../lib/cn'
import { useEscapeLayer } from '../../../lib/escape'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { Button, openMenu } from '../../ui'
import { ViewArea, ViewZoom } from '../../space/viewZoom'
import { FarMapPicture } from '../FarMapPicture'
import { OverviewPictures } from '../OverviewPictures'
import { graphTileset } from '../generator/graphTileset'
import { useMapGenPerfSettings } from '../generator/mapGenPerfSettings'
import { useMapGenRun } from '../generator/useMapGenRun'
import { recipeUseOf } from '../generator/recipeUse'
import { HeldStamp } from '../tools/HeldStamp'
import type { GenerateStampPlacement, MapGenerateHost } from '../tools/MapTool'

interface OverviewCamera {
  /** World pixel at viewport center. */
  cx: number
  cy: number
  /** Screen pixels per world pixel. */
  scale: number
}

const cornerAt = (col: number, row: number, width: number, height: number) => ({
  column: col - Math.floor(width / 2),
  row: row - Math.floor(height / 2)
})

const isTypingTarget = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)

/**
 * Full-canvas Map Layout editor strictly for Map Studio and World Studio (never Play View):
 * - Renders the entire multi-section map zoomed out via baked `OverviewPictures`.
 * - Draws section borders, delete `×` buttons, and `+` edge slots in crisp 1:1 screen space
 *   without blocking panning anywhere over the map.
 * - While stamping, moves the stamp footprint directly via DOM refs (zero hover re-renders),
 *   hides outer `+` buttons so stamping into any contiguous new section is unobstructed, and
 *   supports panning via right-drag, middle-drag, Space+drag, or Alt+drag.
 */
export function MapOverviewEditor({
  held,
  space,
  activeChunks,
  emptyChunks,
  onAddChunk,
  onDeleteChunk,
  onPruneEmpty,
  onJumpToPoint,
  onExit,
  generateHost,
  stampOpts,
  onPatchStamp,
  onOpenGenerator
}: {
  held: HeldMap
  space: MapSpace
  activeChunks: readonly string[]
  emptyChunks: readonly string[]
  onAddChunk: (cx: number, cy: number) => void
  onDeleteChunk: (key: string) => void
  onPruneEmpty: () => void
  onJumpToPoint: (point: Point) => void
  onExit: () => void
  generateHost: MapGenerateHost
  stampOpts: GenerateStampPlacement | null
  onPatchStamp: (patch: Partial<Omit<GenerateStampPlacement, 'made'> & { made: GenerateStampPlacement['made'] | null }>) => void
  onOpenGenerator: () => void
}) {
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null)
  const [vpSize, setVpSize] = useState({ w: 800, h: 600 })
  const [cam, setCam] = useState<OverviewCamera>({ cx: 0, cy: 0, scale: 0.05 })
  const [panning, setPanning] = useState(false)
  const [spaceHeld, setSpaceHeld] = useState(false)
  const [busy, setBusy] = useState(false)
  const [chunkPlan, setChunkPlan] = useState<ReturnType<typeof stampChunkPlan> | null>(null)

  const camRef = useRef(cam)
  camRef.current = cam
  const vpSizeRef = useRef(vpSize)
  vpSizeRef.current = vpSize
  const hoverCellRef = useRef<{ col: number; row: number } | null>(null)
  const planKeyRef = useRef<string>('')
  const stampWorldRef = useRef<HTMLDivElement | null>(null)
  const stampScreenRef = useRef<HTMLDivElement | null>(null)
  const panOrigin = useRef<{ x: number; y: number; cx: number; cy: number; button: number; moved: boolean } | null>(null)
  const suppressContextRef = useRef(false)

  const tile = space.tile
  const area = spaceArea(space)
  const chunkW = COLLISION_CHUNK * tile.w
  const chunkH = COLLISION_CHUNK * tile.h
  const emptySet = useMemo(() => new Set(emptyChunks), [emptyChunks])
  const neighbors = useMemo(() => contiguousChunkNeighbors(activeChunks), [activeChunks])

  const contentBounds: Bounds = useMemo(() => {
    const span = keysSpan(activeChunks) ?? area
    const padCols = COLLISION_CHUNK
    return {
      x: (span.column - padCols) * tile.w,
      y: (span.row - padCols) * tile.h,
      w: (span.columns + padCols * 2) * tile.w,
      h: (span.rows + padCols * 2) * tile.h
    }
  }, [activeChunks, area, tile.w, tile.h])

  const fitView = useCallback(() => {
    const pad = 56
    const availW = Math.max(120, vpSize.w - pad * 2)
    const availH = Math.max(120, vpSize.h - pad * 2)
    const scale = Math.max(0.004, Math.min(1, Math.min(availW / contentBounds.w, availH / contentBounds.h)))
    setCam({
      cx: contentBounds.x + contentBounds.w / 2,
      cy: contentBounds.y + contentBounds.h / 2,
      scale
    })
  }, [vpSize.w, vpSize.h, contentBounds])

  useEffect(() => {
    if (!viewport) return
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect
      if (r && r.width > 0 && r.height > 0) setVpSize({ w: r.width, h: r.height })
    })
    ro.observe(viewport)
    return () => ro.disconnect()
  }, [viewport])

  const fittedOnce = useRef(false)
  useEffect(() => {
    if (!fittedOnce.current && vpSize.w > 100 && vpSize.h > 100) {
      fittedOnce.current = true
      fitView()
    }
  }, [vpSize.w, vpSize.h, fitView])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTypingTarget(e.target)) {
        e.preventDefault()
        setSpaceHeld(true)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceHeld(false)
    }
    const onBlur = () => setSpaceHeld(false)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  useEffect(() => {
    if (!viewport) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = viewport.getBoundingClientRect()
      const mx = e.clientX - (rect.left + rect.width / 2)
      const my = e.clientY - (rect.top + rect.height / 2)
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18
      setCam((prev) => {
        const nextScale = Math.max(0.003, Math.min(2, prev.scale * factor))
        const wx = prev.cx + mx / prev.scale
        const wy = prev.cy + my / prev.scale
        return {
          cx: wx - mx / nextScale,
          cy: wy - my / nextScale,
          scale: nextScale
        }
      })
    }
    viewport.addEventListener('wheel', onWheel, { passive: false })
    return () => viewport.removeEventListener('wheel', onWheel)
  }, [viewport])

  // Armed stamp preview evaluation
  const made = stampOpts?.made ?? null
  useEscapeLayer(true, () => (made ? onPatchStamp({ made: null }) : onExit()))
  const graph = made?.graph ?? null
  const isStampMake = Boolean(graph && recipeUseOf(graph) === 'make')
  const perf = useMapGenPerfSettings()
  const preview = useMapGenRun(isStampMake && graph ? graph : null, {
    maxSide: perf.draftMaxSide,
    subject: space.id
  })
  const result = useMemo(() => (graph && preview.run ? mapGraphResult(graph, preview.run) : null), [graph, preview.run])
  const baseDim = result?.own?.full ?? result?.own ?? graph ?? { width: 64, height: 64 }
  const footprint = useMemo(
    () => (stampOpts && isStampMake ? transformedSize(baseDim.width, baseDim.height, stampOpts) : null),
    [stampOpts, isStampMake, baseDim.width, baseDim.height]
  )
  const shownStamp = useMemo(() => {
    if (!result || !stampOpts || !isStampMake) return null
    const base = transformMap(result.map, stampOpts)
    if (!stampOpts.ignoreWater) return base
    const tiles = base.tiles.slice()
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i] > 0 && materialOfCode(tiles[i])?.tags.includes('liquid')) tiles[i] = 0
    }
    return { ...base, tiles }
  }, [result, stampOpts, isStampMake])

  /** Directly updates DOM positions of the stamp canvas and screen-space outline with zero React re-renders. */
  const syncStampDom = useCallback(() => {
    const cell = hoverCellRef.current
    const worldEl = stampWorldRef.current
    const screenEl = stampScreenRef.current
    if (!isStampMake || !cell || !footprint) {
      if (worldEl) worldEl.style.display = 'none'
      if (screenEl) screenEl.style.display = 'none'
      return
    }
    const at = cornerAt(cell.col, cell.row, footprint.width, footprint.height)
    if (worldEl) {
      worldEl.style.display = 'block'
      worldEl.style.left = `${(at.column + footprint.width / 2) * tile.w}px`
      worldEl.style.top = `${(at.row + footprint.height / 2) * tile.h}px`
    }
    if (screenEl) {
      const c = camRef.current
      const vp = vpSizeRef.current
      screenEl.style.display = 'flex'
      screenEl.style.left = `${(at.column * tile.w - c.cx) * c.scale + vp.w / 2}px`
      screenEl.style.top = `${(at.row * tile.h - c.cy) * c.scale + vp.h / 2}px`
      screenEl.style.width = `${footprint.width * tile.w * c.scale}px`
      screenEl.style.height = `${footprint.height * tile.h * c.scale}px`
    }
  }, [isStampMake, footprint, tile.w, tile.h])

  /** Recomputes contiguous section impact only when the set of added sections actually changes. */
  const syncSectionPlan = useCallback(
    (col: number, row: number) => {
      if (!isStampMake || !footprint) {
        if (planKeyRef.current) {
          planKeyRef.current = ''
          setChunkPlan(null)
        }
        return
      }
      const at = cornerAt(col, row, footprint.width, footprint.height)
      const plan = stampChunkPlan(activeChunks, {
        column: at.column,
        row: at.row,
        columns: footprint.width,
        rows: footprint.height
      })
      const sig = `${plan.contiguous ? '1' : '0'}|${plan.addedChunks.join(',')}`
      if (sig !== planKeyRef.current) {
        planKeyRef.current = sig
        setChunkPlan(plan)
      }
    },
    [isStampMake, footprint, activeChunks]
  )

  // When a stamp is first armed, show it immediately centered in the viewport so it is never invisible.
  useLayoutEffect(() => {
    if (!isStampMake || !footprint) {
      hoverCellRef.current = null
      planKeyRef.current = ''
      setChunkPlan(null)
      syncStampDom()
      return
    }
    if (!hoverCellRef.current) {
      hoverCellRef.current = {
        col: Math.floor(camRef.current.cx / tile.w),
        row: Math.floor(camRef.current.cy / tile.h)
      }
    }
    syncSectionPlan(hoverCellRef.current.col, hoverCellRef.current.row)
    syncStampDom()
  }, [isStampMake, footprint, cam, vpSize, shownStamp, syncSectionPlan, syncStampDom, tile.w, tile.h])

  /** Converts a world-space rect into exact 1:1 screen pixels inside the viewport. */
  const worldToScreenRect = (wx: number, wy: number, ww: number, wh: number) => ({
    left: (wx - cam.cx) * cam.scale + vpSize.w / 2,
    top: (wy - cam.cy) * cam.scale + vpSize.h / 2,
    width: ww * cam.scale,
    height: wh * cam.scale
  })

  const screenToWorld = (clientX: number, clientY: number): Point | null => {
    if (!viewport) return null
    const r = viewport.getBoundingClientRect()
    const c = camRef.current
    return {
      x: c.cx + (clientX - (r.left + r.width / 2)) / c.scale,
      y: c.cy + (clientY - (r.top + r.height / 2)) / c.scale
    }
  }

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Right-drag pans (even while stamping!); quick right-click without drag drops the stamp on pointerup.
    if (e.button === 2) {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      suppressContextRef.current = false
      panOrigin.current = { x: e.clientX, y: e.clientY, cx: cam.cx, cy: cam.cy, button: 2, moved: false }
      return
    }
    // Middle-drag, Space+drag, Alt+drag, or left-drag when not stamping all pan smoothly everywhere.
    if (e.button === 1 || (e.button === 0 && (!isStampMake || e.altKey || spaceHeld))) {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      setPanning(true)
      panOrigin.current = { x: e.clientX, y: e.clientY, cx: cam.cx, cy: cam.cy, button: e.button, moved: true }
      return
    }
    // Left-click while stamping places the stamp at the cursor (anywhere contiguous, including into new sections).
    if (e.button === 0 && isStampMake && made && graph && stampOpts && footprint && !busy) {
      const world = screenToWorld(e.clientX, e.clientY)
      if (!world) return
      const col = Math.floor(world.x / tile.w)
      const row = Math.floor(world.y / tile.h)
      const at = cornerAt(col, row, footprint.width, footprint.height)
      const plan = stampChunkPlan(activeChunks, { column: at.column, row: at.row, columns: footprint.width, rows: footprint.height })
      if (!plan.contiguous) {
        toast.info('Disconnected stamp', 'Overlap or touch at least one existing map section so the map stays connected.')
        return
      }
      setBusy(true)
      const work = (made.tileset ? Promise.resolve(made.tileset) : graphTileset(generateHost.current(), graph)).then((drawWith) =>
        generateHost.apply({
          graph,
          at,
          transform: { scale: stampOpts.scale, turns: stampOpts.turns, flip: stampOpts.flip },
          ...(stampOpts.ignoreWater ? { ignoreWater: true } : {}),
          label: `Place ${made.label}`,
          ...(drawWith ? { tileset: drawWith } : {})
        })
      )
      work.catch(failed(`Could not place ${made.label}`)).finally(() => setBusy(false))
    }
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const orig = panOrigin.current
    if (orig) {
      const dx = e.clientX - orig.x
      const dy = e.clientY - orig.y
      if (!orig.moved && Math.hypot(dx, dy) > 4) {
        orig.moved = true
        setPanning(true)
      }
      if (orig.moved) {
        setCam((prev) => ({
          ...prev,
          cx: orig.cx - dx / prev.scale,
          cy: orig.cy - dy / prev.scale
        }))
      }
      return
    }
    if (isStampMake) {
      const world = screenToWorld(e.clientX, e.clientY)
      if (!world) return
      const col = Math.floor(world.x / tile.w)
      const row = Math.floor(world.y / tile.h)
      const prev = hoverCellRef.current
      if (prev?.col !== col || prev?.row !== row) {
        hoverCellRef.current = { col, row }
        syncStampDom()
        syncSectionPlan(col, row)
      }
    }
  }

  const handlePointerUp = () => {
    const orig = panOrigin.current
    panOrigin.current = null
    setPanning(false)
    if (orig?.button === 2) {
      if (orig.moved) {
        suppressContextRef.current = true
      } else if (made) {
        suppressContextRef.current = true
        onPatchStamp({ made: null })
      }
    }
  }

  const viewBounds: Bounds = useMemo(
    () => ({
      x: cam.cx - vpSize.w / (2 * cam.scale),
      y: cam.cy - vpSize.h / (2 * cam.scale),
      w: vpSize.w / cam.scale,
      h: vpSize.h / cam.scale
    }),
    [cam, vpSize]
  )
  const maxLevel = Math.max(0, overviewLevels(area) - 1)
  const level = Math.min(maxLevel, Math.max(0, Math.round(Math.log2(Math.max(1, 1 / (cam.scale * 4))))))
  const disconnected = Boolean(chunkPlan && !chunkPlan.contiguous)
  const addedCount = chunkPlan?.addedChunks.length ?? 0

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-bg select-none">
      {/* Compact floating bar, under the studio's own top bar */}
      <div className="pointer-events-none absolute inset-x-3 top-14 z-30 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2 border border-line/60 tone-panel-90 px-2.5 py-1 shadow-md backdrop-blur-sm">
          <Button size="sm" variant="secondary" icon={<ArrowLeft className="h-3 w-3" />} onClick={onExit} title="Close Map Layout (Esc or right-click)">
            Tile View
          </Button>
          <span className="font-label text-[10px] font-semibold caps-14 text-accent">Map Layout</span>
          <span className="font-data text-[10px] text-dim">
            {activeChunks.length} section{activeChunks.length === 1 ? '' : 's'}
          </span>
          {emptyChunks.length > 0 && (
            <Button
              size="sm"
              variant="danger"
              icon={<Trash2 className="h-3 w-3" />}
              onClick={onPruneEmpty}
              title="Remove all empty map sections and tighten map bounds"
            >
              Remove {emptyChunks.length} empty
            </Button>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 border border-line/60 tone-panel-90 px-2 py-1 shadow-md backdrop-blur-sm">
          {isStampMake && made && stampOpts ? (
            <>
              <span className="max-w-44 truncate font-ui text-[11px] font-semibold text-accent">
                Stamp: {made.label} ({footprint?.width}×{footprint?.height})
              </span>
              <Button
                size="sm"
                variant="ghost"
                icon={<RotateCw className="h-3 w-3" />}
                onClick={() => onPatchStamp({ turns: (stampOpts.turns + 1) % 4 })}
                title="Rotate 90°"
              />
              <Button
                size="sm"
                variant="ghost"
                icon={<FlipHorizontal2 className="h-3 w-3" />}
                onClick={() => onPatchStamp({ flip: !stampOpts.flip })}
                title="Mirror"
              />
              <Button
                size="sm"
                variant="ghost"
                icon={<X className="h-3 w-3" />}
                onClick={() => onPatchStamp({ made: null })}
                title="Drop stamp (Right-click)"
              />
              <span className="h-3.5 w-px bg-line/50" />
            </>
          ) : (
            <Button size="sm" variant="ghost" icon={<Sparkles className="h-3 w-3" />} onClick={onOpenGenerator} title="Pick a generator to stamp here">
              Stamp…
            </Button>
          )}
          <span className="font-data text-[10px] tabular-nums text-dim">{Math.round(cam.scale * 100)}%</span>
          <Button size="sm" variant="ghost" icon={<Maximize2 className="h-3 w-3" />} onClick={fitView} title="Fit entire map">
            Fit
          </Button>
        </div>
      </div>

      {/* Live stamp section-impact banner at bottom-center while a stamp is armed */}
      {isStampMake && made && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 z-30 -translate-x-1/2">
          <div
            className={cn(
              'border px-3 py-1 font-data text-[11px] shadow-md backdrop-blur-sm',
              disconnected
                ? 'border-alert bg-alert/15 text-alert'
                : addedCount > 0
                  ? 'border-tint-cyan tone-panel-95 text-tint-cyan'
                  : 'border-accent/70 tone-panel-95 text-ink'
            )}
          >
            {disconnected
              ? 'Disconnected — move stamp to touch or overlap an existing section'
              : addedCount > 0
                ? `Adds ${addedCount} new section${addedCount === 1 ? '' : 's'} · Right-drag or Space+drag to pan`
                : `Click to stamp (${footprint?.width}×${footprint?.height}) · Right-drag or Space+drag to pan · Right-click to drop`}
          </div>
        </div>
      )}

      {/* Interactive zoomed-out layout viewport */}
      <div
        ref={setViewport}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={(e) => {
          e.preventDefault()
          // The end of a right-drag, or of the right-click that dropped the stamp, is not one that leaves.
          if (!made && !suppressContextRef.current) onExit()
          suppressContextRef.current = false
        }}
        className={cn(
          'relative flex-1 overflow-hidden',
          panning ? 'cursor-grabbing' : spaceHeld || !isStampMake ? 'cursor-grab' : 'cursor-crosshair'
        )}
      >
        {/* World-space layer: baked overview imagery + live stamp canvas */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 origin-top-left"
          style={{
            transform: `scale(${cam.scale}) translate(${-cam.cx}px, ${-cam.cy}px)`
          }}
        >
          <ViewZoom.Provider value={cam.scale}>
            <ViewArea.Provider value={viewBounds}>
              <OverviewPictures held={held} space={space.space} level={level} />
              <FarMapPicture map={space} />
            </ViewArea.Provider>
          </ViewZoom.Provider>

          {/* Directly DOM-positioned stamp canvas (zero React re-renders on hover) */}
          <div ref={stampWorldRef} className="pointer-events-none absolute z-20" style={{ display: 'none' }}>
            {isStampMake && shownStamp && footprint && <HeldStamp map={shownStamp} tileW={tile.w} tileH={tile.h} cells={footprint} />}
          </div>
        </div>

        {/* Crisp 1:1 Screen-Space Section Grid UI — interior is ALWAYS pointer-events-none so panning never jams */}
        <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
          {activeChunks.map((key) => {
            const parsed = readChunkKey(key)
            if (!parsed) return null
            const [cx, cy] = parsed
            const rect = worldToScreenRect(cx * chunkW, cy * chunkH, chunkW, chunkH)
            if (rect.left + rect.width < -40 || rect.top + rect.height < -40 || rect.left > vpSize.w + 40 || rect.top > vpSize.h + 40) {
              return null
            }
            const deletable = canDeleteChunk(activeChunks, key)
            const isEmpty = emptySet.has(key)
            const showControls = rect.width >= 56 && rect.height >= 44
            return (
              <div
                key={key}
                style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
                className={cn(
                  'pointer-events-none absolute border',
                  isEmpty ? 'border-dashed border-warn/65 bg-warn/[0.06]' : 'border-line/65'
                )}
              >
                {showControls && (
                  <div className="flex items-center justify-between gap-1 p-1">
                    <span
                      onDoubleClick={
                        !isStampMake
                          ? (e) => {
                              e.stopPropagation()
                              onJumpToPoint({ x: (cx + 0.5) * chunkW, y: (cy + 0.5) * chunkH })
                              onExit()
                            }
                          : undefined
                      }
                      onContextMenu={
                        !isStampMake
                          ? (e) => {
                              e.preventDefault()
                              e.stopPropagation()
                              openMenu(e, `Section (${cx}, ${cy})`, [
                                {
                                  label: 'Jump here in Tile View',
                                  icon: <Crosshair />,
                                  onSelect: () => {
                                    onJumpToPoint({ x: (cx + 0.5) * chunkW, y: (cy + 0.5) * chunkH })
                                    onExit()
                                  }
                                },
                                {
                                  label: 'Remove section',
                                  icon: <Trash2 />,
                                  danger: true,
                                  disabled: !deletable,
                                  hint: deletable ? 'Deletes terrain and data in this section' : 'Map sections must stay connected',
                                  onSelect: () => onDeleteChunk(key)
                                }
                              ])
                            }
                          : undefined
                      }
                      title={!isStampMake ? 'Double-click to jump here · Right-click for section actions' : undefined}
                      className={cn(
                        'border border-line/50 tone-panel-90 px-1.5 py-0.5 font-data text-[10px] font-semibold text-ink/90 shadow-sm',
                        !isStampMake ? 'pointer-events-auto hover:border-accent' : 'pointer-events-none'
                      )}
                    >
                      {cx},{cy}
                      {isEmpty && <span className="ml-1 text-warn">empty</span>}
                    </span>
                    {!isStampMake && deletable && (
                      <button
                        type="button"
                        title={`Remove section (${cx}, ${cy})`}
                        onPointerDown={(e) => {
                          if (e.button === 0) e.stopPropagation()
                        }}
                        onClick={(e) => {
                          e.stopPropagation()
                          onDeleteChunk(key)
                        }}
                        className="pointer-events-auto flex h-6 w-6 shrink-0 items-center justify-center border border-line/60 tone-panel-90 text-dim shadow-sm transition-colors hover:border-alert hover:bg-alert/20 hover:text-alert cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })}

          {/* Contiguous edge `+` slots — ONLY interactive when NOT stamping so stamping into new sections is completely unobstructed */}
          {!isStampMake &&
            neighbors.map(({ cx, cy, key }) => {
              const rect = worldToScreenRect(cx * chunkW, cy * chunkH, chunkW, chunkH)
              if (rect.left + rect.width < -40 || rect.top + rect.height < -40 || rect.left > vpSize.w + 40 || rect.top > vpSize.h + 40) {
                return null
              }
              return (
                <button
                  key={`add:${key}`}
                  type="button"
                  style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
                  onPointerDown={(e) => {
                    if (e.button === 0) e.stopPropagation()
                  }}
                  onClick={(e) => {
                    e.stopPropagation()
                    onAddChunk(cx, cy)
                  }}
                  title={`Add map section at (${cx}, ${cy})`}
                  className="shell-add pointer-events-auto absolute flex items-center justify-center tone-well-30 transition-colors hover:bg-accent/12 cursor-pointer"
                >
                  {rect.width >= 44 && rect.height >= 36 && (
                    <span className="flex items-center gap-1 border border-line/50 tone-panel-85 px-2 py-1 font-label text-[10px] font-semibold caps-8 text-ink shadow-sm">
                      <Plus className="h-3.5 w-3.5 text-accent" />
                      {rect.width >= 88 && <span>{cx},{cy}</span>}
                    </span>
                  )}
                </button>
              )
            })}

          {/* While stamping, show passive dashed previews ONLY for sections that the stamp will expand into */}
          {isStampMake &&
            (chunkPlan?.addedChunks ?? []).map((key) => {
              const parsed = readChunkKey(key)
              if (!parsed) return null
              const [cx, cy] = parsed
              const rect = worldToScreenRect(cx * chunkW, cy * chunkH, chunkW, chunkH)
              return (
                <div
                  key={`stamp-new:${key}`}
                  style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
                  className={cn(
                    'pointer-events-none absolute flex items-center justify-center border border-dashed',
                    disconnected ? 'border-alert bg-alert/15 text-alert' : 'border-tint-cyan bg-tint-cyan/15 text-tint-cyan'
                  )}
                >
                  {rect.width >= 56 && (
                    <span className="border border-current tone-panel-90 px-1.5 py-0.5 font-label text-[9.5px] font-semibold caps-8">
                      {disconnected ? 'Gap' : `+${cx},${cy}`}
                    </span>
                  )}
                </div>
              )
            })}

          {/* Crisp 2px directly DOM-positioned stamp outline + status badge (always visible immediately) */}
          <div
            ref={stampScreenRef}
            style={{ display: 'none' }}
            className={cn(
              'pointer-events-none absolute items-start justify-start border-2',
              disconnected
                ? 'border-alert bg-alert/15'
                : addedCount > 0
                  ? 'border-tint-cyan bg-tint-cyan/10'
                  : 'border-accent bg-accent/10'
            )}
          >
            {isStampMake && made && footprint && (
              <span
                className={cn(
                  'm-1 border px-1.5 py-0.5 font-data text-[10px] font-semibold shadow-sm backdrop-blur-sm',
                  disconnected
                    ? 'border-alert tone-panel-95 text-alert'
                    : addedCount > 0
                      ? 'border-tint-cyan tone-panel-95 text-tint-cyan'
                      : 'border-accent tone-panel-95 text-ink'
                )}
              >
                {busy
                  ? 'Placing…'
                  : preview.running && !shownStamp
                    ? `${made.label} (${footprint.width}×${footprint.height}) · Previewing…`
                    : `${made.label} (${footprint.width}×${footprint.height})`}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
