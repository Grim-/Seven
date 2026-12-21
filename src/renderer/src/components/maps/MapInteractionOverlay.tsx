import { useEffect, useRef, type PointerEvent } from 'react'
import type { MapData, TileLayerData, Tileset } from '@shared/maps'
import type { Point } from '@shared/shapes'
import { brushShapeOf } from '@shared/extensions/brushes'
import { resolveTilesetHandler } from '@shared/extensions/tilesets'
import { acquireAtlasImage } from '../../lib/atlasTexturePool'
import { assetUrl, useAsset } from '../../store/data'
import { rgba } from '../../lib/cssColors'
import { useRoleColours } from '../../lib/skins/useRoleColours'
import type { MapTool } from './OverlayToolbar'
import {
  canonicalSolidGidForGid,
  computeFloodFillIndices,
  computeLineBrushIndices,
  computeRectIndices,
  computeStampIndices,
  type BrushShape
} from './wangAutoTile'

export type TilePaintMode = 'brush' | 'rect' | 'line' | 'fill' | 'eyedropper' | 'stamp'

export interface ActiveTerrainStamp {
  width: number
  height: number
  mask: Uint8Array
  label?: string
}

export interface PropBrushOptions {
  scale: number
  scaleJitter: number
  rotation: number
  randomRotation: boolean
  scatter: boolean
  spacing: number
}

export interface PropPlacementSample {
  at: Point
  scale: number
  rotation: number
}

interface MapInteractionOverlayProps {
  map: MapData
  tool: MapTool
  paintMode: TilePaintMode
  useWang: boolean
  activeTilesetId?: string | null
  activeTileLayer: TileLayerData | null
  selectedGid: number
  brushSize: number
  brushShape?: BrushShape
  brushFalloff?: number
  brushDensity?: number
  activeStamp?: ActiveTerrainStamp | null
  propBrush?: PropBrushOptions
  zoom?: number
  onStrokeStart?: () => void
  onCommitTileIndices: (layerId: string, indices: number[], erase: boolean, opts?: { live?: boolean }) => void
  onSampleGid: (gid: number) => void
  onPlaceObject: (at: Point, sample?: { scale: number; rotation: number }) => void
  onPlaceObjectBatch?: (samples: PropPlacementSample[]) => void
  onPlaceSpawner?: (at: Point) => void
  onCancelTool?: () => void
}

/** Max dimension (px) of the bounded imperative preview canvas — avoids 1 GB VRAM textures on 512×512+ maps! */
const MAX_PREVIEW_PX = 2048

function rollPropSample(at: Point, opts?: PropBrushOptions): PropPlacementSample {
  const baseScale = opts?.scale ?? 1
  const jitter = opts?.scaleJitter ?? 0
  const scaleDelta = jitter > 0 ? (Math.random() * 2 - 1) * jitter : 0
  const scale = Math.max(0.15, Math.min(4, Number((baseScale + scaleDelta).toFixed(2))))
  const rotation = opts?.randomRotation ? Math.floor(Math.random() * 24) * 15 : opts?.rotation ?? 0
  return { at, scale, rotation }
}

/**
 * High-speed 60 FPS Map Canvas Interaction Overlay:
 * - Bounded preview canvas (max 2048×2048 px positioned over active stroke/stamp) — zero VRAM spikes on huge maps!
 * - ZERO React `setState` calls during `pointermove` or drag.
 * - Supports Freehand Brush (`square` / `circle` / `diamond`, soft `falloff`, `density` noise),
 *   Rectangle Fill, Straight Line, Flood Fill Bucket, Eyedropper (`I` / `Alt+Click`),
 *   Singular Procedural Stamps, and Click or Drag-Scatter Prop Brush!
 */
export function MapInteractionOverlay({
  map,
  tool,
  paintMode,
  useWang,
  activeTilesetId,
  activeTileLayer,
  selectedGid,
  brushSize,
  brushShape = 'circle',
  brushFalloff = 0,
  brushDensity = 1,
  activeStamp = null,
  propBrush,
  zoom = 1,
  onStrokeStart,
  onCommitTileIndices,
  onSampleGid,
  onPlaceObject,
  onPlaceObjectBatch,
  onPlaceSpawner,
  onCancelTool
}: MapInteractionOverlayProps) {
  const { colours } = useRoleColours()
  const previewCanvasRef = useRef<HTMLCanvasElement>(null)
  const cursorBoxRef = useRef<HTMLDivElement>(null)
  const badgeRef = useRef<HTMLDivElement>(null)

  const tileW = map.tile.w || 32
  const tileH = map.tile.h || 32
  const primarySet: Tileset | null =
    (activeTilesetId ? map.tilesets.find((t) => t.id === activeTilesetId) : null) ?? map.tilesets[0] ?? null
  const firstGid = primarySet?.first ?? 1
  const wangAvailable = Boolean(primarySet && resolveTilesetHandler(primarySet)?.supportsAutoTile)

  const previewW = Math.min(MAX_PREVIEW_PX, Math.max(tileW, map.size.w))
  const previewH = Math.min(MAX_PREVIEW_PX, Math.max(tileH, map.size.h))
  const previewOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })

  // Acquire tileset image through the ref-counted LRU pool so the drag preview paints ACTUAL pixel art tiles
  const tilesetAsset = useAsset(primarySet?.image ?? '')
  const tilesetUrl = tilesetAsset ? assetUrl(tilesetAsset) : ''
  const tilesetImgRef = useRef<HTMLImageElement | null>(null)

  useEffect(() => {
    tilesetImgRef.current = null
    if (!tilesetUrl) return
    let alive = true
    const release = acquireAtlasImage(tilesetUrl, (img) => {
      if (alive) tilesetImgRef.current = img
    })
    return () => {
      alive = false
      tilesetImgRef.current = null
      release()
    }
  }, [tilesetUrl])

  // Track spacebar so Space+Drag pans smoothly even while painting
  const spaceDownRef = useRef(false)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDownRef.current = true
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDownRef.current = false
    }
    const blur = () => {
      spaceDownRef.current = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])

  const gestureRef = useRef<{
    active: boolean
    kind: 'tile' | 'prop-scatter'
    mode: TilePaintMode
    erase: boolean
    startCol: number
    startRow: number
    lastCol: number
    lastRow: number
    strokeSeed: number
    touched: Set<number>
    pendingBatch: number[]
    rafId: number | null
    layerId: string | null
    propSamples: PropPlacementSample[]
    lastPropAt: Point | null
  }>({
    active: false,
    kind: 'tile',
    mode: 'brush',
    erase: false,
    startCol: 0,
    startRow: 0,
    lastCol: 0,
    lastRow: 0,
    strokeSeed: 1337,
    touched: new Set(),
    pendingBatch: [],
    rafId: null,
    layerId: null,
    propSamples: [],
    lastPropAt: null
  })

  const commitRef = useRef(onCommitTileIndices)
  commitRef.current = onCommitTileIndices

  const flushPendingBrushBatch = () => {
    const g = gestureRef.current
    if (g.rafId !== null) {
      window.cancelAnimationFrame(g.rafId)
      g.rafId = null
    }
    if (g.pendingBatch.length > 0 && g.layerId) {
      const batch = g.pendingBatch
      g.pendingBatch = []
      commitRef.current(g.layerId, batch, g.erase, { live: true })
    }
  }

  const scheduleBrushFlush = () => {
    const g = gestureRef.current
    if (g.rafId !== null) return
    g.rafId = window.requestAnimationFrame(() => {
      g.rafId = null
      if (g.pendingBatch.length > 0 && g.layerId) {
        const batch = g.pendingBatch
        g.pendingBatch = []
        commitRef.current(g.layerId, batch, g.erase, { live: true })
      }
    })
  }

  const positionPreviewAround = (centerX: number, centerY: number) => {
    const canvas = previewCanvasRef.current
    if (!canvas) return
    const ox = Math.max(0, Math.min(Math.max(0, map.size.w - previewW), Math.floor((centerX - previewW / 2) / tileW) * tileW))
    const oy = Math.max(0, Math.min(Math.max(0, map.size.h - previewH), Math.floor((centerY - previewH / 2) / tileH) * tileH))
    previewOriginRef.current = { x: ox, y: oy }
    canvas.style.transform = `translate3d(${ox}px, ${oy}px, 0)`
  }

  const clearPreview = () => {
    const canvas = previewCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height)
  }

  useEffect(() => {
    const g = gestureRef.current
    if (g.rafId !== null) {
      window.cancelAnimationFrame(g.rafId)
      g.rafId = null
    }
    g.active = false
    g.touched.clear()
    g.pendingBatch = []
    g.propSamples = []
    clearPreview()
  }, [activeTileLayer?.id, tool, paintMode, activeStamp])

  if (tool === 'select') return null

  const isTileTool = tool === 'paint' || tool === 'erase'

  const getTileCoords = (e: PointerEvent): { col: number; row: number; point: Point } => {
    const rect = e.currentTarget.getBoundingClientRect()
    const scaleX = rect.width > 0 ? rect.width / Math.max(1, map.size.w) : zoom || 1
    const scaleY = rect.height > 0 ? rect.height / Math.max(1, map.size.h) : zoom || 1
    const x = (e.clientX - rect.left) / scaleX
    const y = (e.clientY - rect.top) / scaleY
    return {
      col: Math.floor(x / tileW),
      row: Math.floor(y / tileH),
      point: { x: Math.round(x), y: Math.round(y) }
    }
  }

  const drawSingleTileOnPreview = (
    ctx: CanvasRenderingContext2D,
    col: number,
    row: number,
    erase: boolean
  ) => {
    const px = col * tileW - previewOriginRef.current.x
    const py = row * tileH - previewOriginRef.current.y
    if (px + tileW < 0 || py + tileH < 0 || px >= previewW || py >= previewH) return
    ctx.clearRect(px, py, tileW, tileH)

    if (erase) {
      ctx.fillStyle = rgba(colours.alert, 0.42)
      ctx.fillRect(px, py, tileW, tileH)
      ctx.strokeStyle = colours.alert
      ctx.lineWidth = 1
      ctx.strokeRect(px + 0.5, py + 0.5, tileW - 1, tileH - 1)
      return
    }

    const img = tilesetImgRef.current
    if (primarySet && img && selectedGid >= primarySet.first) {
      const local = selectedGid - primarySet.first
      const cols = Math.max(1, primarySet.columns)
      const sx = primarySet.margin + (local % cols) * (primarySet.tile.w + primarySet.spacing)
      const sy = primarySet.margin + Math.floor(local / cols) * (primarySet.tile.h + primarySet.spacing)
      ctx.imageSmoothingEnabled = false
      ctx.globalAlpha = 0.88
      ctx.drawImage(img, sx, sy, primarySet.tile.w, primarySet.tile.h, px, py, tileW, tileH)
      ctx.globalAlpha = 1
      return
    }

    ctx.fillStyle = rgba(colours.cyan, 0.42)
    ctx.fillRect(px, py, tileW, tileH)
  }

  const drawPropMarkerOnPreview = (ctx: CanvasRenderingContext2D, sample: PropPlacementSample) => {
    const px = sample.at.x - previewOriginRef.current.x
    const py = sample.at.y - previewOriginRef.current.y
    if (px < -32 || py < -32 || px > previewW + 32 || py > previewH + 32) return
    const r = Math.max(6, Math.round(12 * sample.scale))
    ctx.fillStyle = rgba(colours.accent, 0.28)
    ctx.strokeStyle = colours.accent
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(px, py, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }

  const renderRectPreview = (c0: number, r0: number, c1: number, r1: number, erase: boolean) => {
    const canvas = previewCanvasRef.current
    if (!canvas || !activeTileLayer) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const minC = Math.max(0, Math.min(c0, c1))
    const maxC = Math.min(activeTileLayer.columns - 1, Math.max(c0, c1))
    const minR = Math.max(0, Math.min(r0, r1))
    const maxR = Math.min(activeTileLayer.rows - 1, Math.max(r0, r1))
    if (minC > maxC || minR > maxR) return

    positionPreviewAround(((minC + maxC + 1) / 2) * tileW, ((minR + maxR + 1) / 2) * tileH)
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    const x = minC * tileW - previewOriginRef.current.x
    const y = minR * tileH - previewOriginRef.current.y
    const w = (maxC - minC + 1) * tileW
    const h = (maxR - minR + 1) * tileH

    const count = (maxC - minC + 1) * (maxR - minR + 1)
    if (count <= 600) {
      for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
          drawSingleTileOnPreview(ctx, c, r, erase)
        }
      }
    } else {
      ctx.fillStyle = rgba(erase ? colours.alert : colours.cyan, 0.28)
      ctx.fillRect(x, y, w, h)
    }

    ctx.strokeStyle = erase ? colours.alert : colours.accent
    ctx.lineWidth = 2
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2)
  }

  const renderLinePreview = (c0: number, r0: number, c1: number, r1: number, erase: boolean, seed: number) => {
    const canvas = previewCanvasRef.current
    if (!canvas || !activeTileLayer) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    positionPreviewAround(((c0 + c1) / 2) * tileW, ((r0 + r1) / 2) * tileH)
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    const indices = computeLineBrushIndices(c0, r0, c1, r1, brushSize, activeTileLayer.columns, activeTileLayer.rows, {
      shape: brushShape,
      falloff: brushFalloff,
      density: brushDensity,
      seed
    })
    for (const idx of indices) {
      const c = idx % activeTileLayer.columns
      const r = (idx - c) / activeTileLayer.columns
      drawSingleTileOnPreview(ctx, c, r, erase)
    }
  }

  const renderStampHoverPreview = (centerCol: number, centerRow: number, erase: boolean) => {
    const canvas = previewCanvasRef.current
    if (!canvas || !activeTileLayer || !activeStamp) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    positionPreviewAround(centerCol * tileW, centerRow * tileH)
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    const indices = computeStampIndices(
      activeStamp.mask,
      activeStamp.width,
      activeStamp.height,
      centerCol,
      centerRow,
      activeTileLayer.columns,
      activeTileLayer.rows
    )
    ctx.fillStyle = rgba(erase ? colours.alert : colours.accent, 0.34)
    for (const idx of indices) {
      const c = idx % activeTileLayer.columns
      const r = (idx - c) / activeTileLayer.columns
      const px = c * tileW - previewOriginRef.current.x
      const py = r * tileH - previewOriginRef.current.y
      if (px + tileW < 0 || py + tileH < 0 || px >= previewW || py >= previewH) continue
      ctx.fillRect(px, py, tileW, tileH)
    }
  }

  const updateCursorVisual = (col: number, row: number, text?: string) => {
    const box = cursorBoxRef.current
    const badge = badgeRef.current
    if (!box) return

    if (!isTileTool || !activeTileLayer || (paintMode === 'stamp' && activeStamp)) {
      box.style.opacity = '0'
      if (badge) {
        if (text) {
          badge.textContent = text
          badge.style.opacity = '1'
          badge.style.transform = `translate3d(${col * tileW}px, ${Math.max(4, row * tileH - 24)}px, 0)`
        } else {
          badge.style.opacity = '0'
        }
      }
      return
    }

    const effectiveSize = paintMode === 'fill' || paintMode === 'eyedropper' || paintMode === 'rect' ? 1 : brushSize
    const offset = Math.floor(effectiveSize / 2)
    const left = (col - offset) * tileW
    const top = (row - offset) * tileH

    box.style.opacity = '1'
    box.style.transform = `translate3d(${left}px, ${top}px, 0)`
    box.style.width = `${effectiveSize * tileW}px`
    box.style.height = `${effectiveSize * tileH}px`
    const cursorStyle =
      effectiveSize > 1
        ? brushShapeOf(brushShape)?.cursorStyle(effectiveSize * tileW) ?? { borderRadius: '0px', clipPath: 'none' }
        : { borderRadius: '0px', clipPath: 'none' }
    box.style.borderRadius = cursorStyle.borderRadius
    box.style.clipPath = cursorStyle.clipPath

    if (badge) {
      if (text) {
        badge.textContent = text
        badge.style.opacity = '1'
        badge.style.transform = `translate3d(${left}px, ${Math.max(4, top - 24)}px, 0)`
      } else {
        badge.style.opacity = '0'
      }
    }
  }

  const handlePointerDown = (e: PointerEvent) => {
    // Allow Middle-Click or Space+Left-Click to pass through cleanly to Viewport pan
    if (e.button === 1 || (e.button === 0 && spaceDownRef.current)) {
      return
    }

    // Right-click cancels active drag, or exits tool when idle
    if (e.button === 2) {
      e.preventDefault()
      e.stopPropagation()
      if (gestureRef.current.active) {
        gestureRef.current.active = false
        gestureRef.current.touched.clear()
        gestureRef.current.propSamples = []
        clearPreview()
        return
      }
      onCancelTool?.()
      return
    }

    if (e.button !== 0) return

    e.stopPropagation()
    const { col, row, point } = getTileCoords(e)

    if (tool === 'object') {
      if (propBrush?.scatter && onPlaceObjectBatch) {
        e.currentTarget.setPointerCapture(e.pointerId)
        positionPreviewAround(point.x, point.y)
        clearPreview()
        const first = rollPropSample(point, propBrush)
        const g = gestureRef.current
        g.active = true
        g.kind = 'prop-scatter'
        g.propSamples = [first]
        g.lastPropAt = point
        const ctx = previewCanvasRef.current?.getContext('2d')
        if (ctx) drawPropMarkerOnPreview(ctx, first)
        updateCursorVisual(col, row, '1 prop')
        return
      }
      const sample = rollPropSample(point, propBrush)
      onPlaceObject(point, { scale: sample.scale, rotation: sample.rotation })
      return
    }
    if (tool === 'spawner') {
      onPlaceSpawner?.(point)
      return
    }
    if (!isTileTool || !activeTileLayer) return

    const { columns, rows, tiles } = activeTileLayer
    if (col < 0 || row < 0 || col >= columns || row >= rows) return

    // Eyedropper (`I` mode OR `Alt + Click` in any tile mode)
    if (paintMode === 'eyedropper' || e.altKey) {
      const sampled = tiles[row * columns + col] ?? 0
      if (sampled > 0) {
        const canonical = wangAvailable && useWang ? canonicalSolidGidForGid(sampled, firstGid) : sampled
        onSampleGid(canonical)
      }
      return
    }

    const erase = tool === 'erase'

    // Singular Procedural Stamp placement (1 click)
    if (paintMode === 'stamp' && activeStamp) {
      const indices = computeStampIndices(activeStamp.mask, activeStamp.width, activeStamp.height, col, row, columns, rows)
      if (indices.length > 0) {
        onCommitTileIndices(activeTileLayer.id, indices, erase)
      }
      return
    }

    // Paint Bucket Flood Fill (1 click fills entire contiguous area)
    if (paintMode === 'fill') {
      const indices = computeFloodFillIndices(
        tiles,
        columns,
        rows,
        col,
        row,
        firstGid,
        wangAvailable && useWang
      )
      if (indices.length > 0) {
        onCommitTileIndices(activeTileLayer.id, indices, erase)
      }
      return
    }

    // Start Brush / Rect / Line drag gesture
    e.currentTarget.setPointerCapture(e.pointerId)
    const effectiveMode: TilePaintMode = e.shiftKey && paintMode === 'brush' ? 'line' : paintMode
    const g = gestureRef.current
    g.active = true
    g.kind = 'tile'
    g.mode = effectiveMode
    g.erase = erase
    g.startCol = col
    g.startRow = row
    g.lastCol = col
    g.lastRow = row
    g.strokeSeed = (Math.random() * 0x7fffffff) | 0
    g.touched.clear()
    g.pendingBatch = []
    g.layerId = activeTileLayer.id
    positionPreviewAround(point.x, point.y)
    clearPreview()

    if (effectiveMode === 'brush') {
      onStrokeStart?.()
      const indices = computeLineBrushIndices(col, row, col, row, brushSize, columns, rows, {
        shape: brushShape,
        falloff: brushFalloff,
        density: brushDensity,
        seed: g.strokeSeed
      })
      for (const idx of indices) {
        g.touched.add(idx)
        g.pendingBatch.push(idx)
      }
      scheduleBrushFlush()
    } else if (effectiveMode === 'rect') {
      renderRectPreview(col, row, col, row, erase)
      updateCursorVisual(col, row, '1 × 1')
    } else if (effectiveMode === 'line') {
      renderLinePreview(col, row, col, row, erase, g.strokeSeed)
      updateCursorVisual(col, row, '1 tile')
    }
  }

  const handlePointerMove = (e: PointerEvent) => {
    const { col, row, point } = getTileCoords(e)
    const g = gestureRef.current

    if (g.active && g.kind === 'prop-scatter' && propBrush) {
      const spacing = Math.max(16, propBrush.spacing || 64)
      const prev = g.lastPropAt
      if (!prev || Math.hypot(point.x - prev.x, point.y - prev.y) >= spacing) {
        const sample = rollPropSample(point, propBrush)
        g.propSamples.push(sample)
        g.lastPropAt = point
        const ctx = previewCanvasRef.current?.getContext('2d')
        if (ctx) drawPropMarkerOnPreview(ctx, sample)
        updateCursorVisual(col, row, `${g.propSamples.length} props`)
      }
      return
    }

    if (!g.active) {
      if (isTileTool && paintMode === 'stamp' && activeStamp && activeTileLayer) {
        if (col !== g.lastCol || row !== g.lastRow) {
          g.lastCol = col
          g.lastRow = row
          renderStampHoverPreview(col, row, tool === 'erase')
          updateCursorVisual(col, row, activeStamp.label ?? `${activeStamp.width}×${activeStamp.height} stamp`)
        }
        return
      }
      updateCursorVisual(col, row)
      return
    }

    if (!isTileTool || !activeTileLayer) return

    // Ignore sub-tile pointer jitter — only run when tile coordinates actually change
    if (col === g.lastCol && row === g.lastRow) return

    const { columns, rows } = activeTileLayer
    const clampedCol = Math.max(0, Math.min(columns - 1, col))
    const clampedRow = Math.max(0, Math.min(rows - 1, row))

    if (g.mode === 'brush') {
      const indices = computeLineBrushIndices(g.lastCol, g.lastRow, clampedCol, clampedRow, brushSize, columns, rows, {
        shape: brushShape,
        falloff: brushFalloff,
        density: brushDensity,
        seed: g.strokeSeed
      })
      for (const idx of indices) {
        if (!g.touched.has(idx)) {
          g.touched.add(idx)
          g.pendingBatch.push(idx)
        }
      }
      if (g.pendingBatch.length > 0) scheduleBrushFlush()
      updateCursorVisual(clampedCol, clampedRow, `${g.touched.size} tiles`)
    } else if (g.mode === 'rect') {
      renderRectPreview(g.startCol, g.startRow, clampedCol, clampedRow, g.erase)
      const w = Math.abs(clampedCol - g.startCol) + 1
      const h = Math.abs(clampedRow - g.startRow) + 1
      updateCursorVisual(clampedCol, clampedRow, `${w} × ${h} (${w * h})`)
    } else if (g.mode === 'line') {
      renderLinePreview(g.startCol, g.startRow, clampedCol, clampedRow, g.erase, g.strokeSeed)
      const dist = Math.max(Math.abs(clampedCol - g.startCol), Math.abs(clampedRow - g.startRow)) + 1
      updateCursorVisual(clampedCol, clampedRow, `${dist} tiles`)
    }

    g.lastCol = clampedCol
    g.lastRow = clampedRow
  }

  const handlePointerUp = (e: PointerEvent) => {
    if (e.button !== 0) return
    const g = gestureRef.current
    if (!g.active) return

    g.active = false
    if (badgeRef.current) badgeRef.current.style.opacity = '0'

    if (g.kind === 'prop-scatter') {
      if (g.propSamples.length > 0) {
        onPlaceObjectBatch?.(g.propSamples)
      }
      g.propSamples = []
      g.lastPropAt = null
      clearPreview()
      return
    }

    if (activeTileLayer) {
      const { columns, rows } = activeTileLayer
      if (g.mode === 'brush') {
        flushPendingBrushBatch()
      } else {
        let indices: number[] = []
        if (g.mode === 'rect') {
          indices = computeRectIndices(g.startCol, g.startRow, g.lastCol, g.lastRow, columns, rows)
        } else if (g.mode === 'line') {
          indices = computeLineBrushIndices(g.startCol, g.startRow, g.lastCol, g.lastRow, brushSize, columns, rows, {
            shape: brushShape,
            falloff: brushFalloff,
            density: brushDensity,
            seed: g.strokeSeed
          })
        }
        if (indices.length > 0) {
          onCommitTileIndices(activeTileLayer.id, indices, g.erase)
        }
      }
    }

    g.touched.clear()
    clearPreview()
  }

  const handlePointerLeave = () => {
    if (!gestureRef.current.active) {
      if (cursorBoxRef.current) cursorBoxRef.current.style.opacity = '0'
      if (badgeRef.current) badgeRef.current.style.opacity = '0'
      if (paintMode === 'stamp') clearPreview()
    }
  }

  const borderClass =
    tool === 'erase'
      ? 'border-alert bg-alert/18'
      : paintMode === 'eyedropper'
        ? 'border-warn bg-warn/18'
        : 'border-accent bg-accent/15'

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      onContextMenuCapture={(e) => {
        e.preventDefault()
        e.stopPropagation()
        if (gestureRef.current.active) {
          gestureRef.current.active = false
          gestureRef.current.touched.clear()
          gestureRef.current.propSamples = []
          clearPreview()
          return
        }
        onCancelTool?.()
      }}
      className="absolute inset-0 z-10 cursor-crosshair select-none touch-none"
      style={{ width: map.size.w, height: map.size.h }}
    >
      {/* Bounded imperative pixel-art preview canvas (max 2048×2048 px — zero VRAM spikes!) */}
      <canvas
        ref={previewCanvasRef}
        width={previewW}
        height={previewH}
        className="pointer-events-none absolute left-0 top-0 [image-rendering:pixelated] will-change-transform"
      />

      {/* Zero-rerender imperative hover cursor */}
      <div
        ref={cursorBoxRef}
        className={`pointer-events-none absolute left-0 top-0 border-2 will-change-transform ${borderClass}`}
        style={{ opacity: 0, width: tileW, height: tileH }}
      />

      {/* Zero-rerender live drag dimensions readout badge */}
      <div
        ref={badgeRef}
        className="pointer-events-none absolute left-0 top-0 border border-accent/70 tone-panel-95 px-1.5 py-0.5 font-data text-[10px] font-bold text-ink shadow-md will-change-transform"
        style={{ opacity: 0 }}
      />
    </div>
  )
}
