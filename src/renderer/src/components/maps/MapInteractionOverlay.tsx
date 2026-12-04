import { useEffect, useRef, type PointerEvent } from 'react'
import type { MapData, TileLayerData, Tileset } from '@shared/maps'
import type { Point } from '@shared/shapes'
import { assetUrl, useAsset } from '../../store/data'
import { rgba } from '../../lib/cssColors'
import { useRoleColours } from '../../lib/skins/useRoleColours'
import type { MapTool } from './OverlayToolbar'
import {
  canonicalSolidGidForGid,
  computeFloodFillIndices,
  computeLineBrushIndices,
  computeRectIndices,
  isWangTileset
} from './wangAutoTile'

export type TilePaintMode = 'brush' | 'rect' | 'line' | 'fill' | 'eyedropper'

interface MapInteractionOverlayProps {
  map: MapData
  tool: MapTool
  paintMode: TilePaintMode
  useWang: boolean
  activeTileLayer: TileLayerData | null
  selectedGid: number
  brushSize: number
  zoom?: number
  onCommitTileIndices: (layerId: string, indices: number[], erase: boolean) => void
  onSampleGid: (gid: number) => void
  onPlaceObject: (at: Point) => void
  onPlaceSpawner?: (at: Point) => void
  onCancelTool?: () => void
}

/**
 * High-speed 60 FPS Map Canvas Interaction Overlay:
 * - ZERO React `setState` calls during `pointermove` or drag (all cursors, rect overlays,
 *   and real pixel-art tile previews render imperatively via DOM/Canvas refs!).
 * - Supports Freehand Bresenham Brush, Click-Drag Rectangle Fill, Straight Line (or Shift+Drag),
 *   1-Click Flood Fill Bucket, and Eyedropper (`I` or `Alt+Click`).
 * - Middle-click or Space+Drag passes straight through to Viewport panning.
 */
export function MapInteractionOverlay({
  map,
  tool,
  paintMode,
  useWang,
  activeTileLayer,
  selectedGid,
  brushSize,
  zoom = 1,
  onCommitTileIndices,
  onSampleGid,
  onPlaceObject,
  onPlaceSpawner,
  onCancelTool
}: MapInteractionOverlayProps) {
  const { colours } = useRoleColours()
  const previewCanvasRef = useRef<HTMLCanvasElement>(null)
  const cursorBoxRef = useRef<HTMLDivElement>(null)
  const badgeRef = useRef<HTMLDivElement>(null)

  const tileW = map.tile.w || 32
  const tileH = map.tile.h || 32
  const primarySet: Tileset | null = map.tilesets[0] ?? null
  const firstGid = primarySet?.first ?? 1
  const wangAvailable = Boolean(primarySet && isWangTileset(primarySet.count, primarySet.name))

  // Load tileset image once so the drag preview paints ACTUAL pixel art tiles!
  const tilesetAsset = useAsset(primarySet?.image ?? '')
  const tilesetUrl = tilesetAsset ? assetUrl(tilesetAsset) : ''
  const tilesetImgRef = useRef<HTMLImageElement | null>(null)

  useEffect(() => {
    if (!tilesetUrl) {
      tilesetImgRef.current = null
      return
    }
    const img = new Image()
    img.src = tilesetUrl
    if (img.complete && img.naturalWidth > 0) {
      tilesetImgRef.current = img
    } else {
      img.onload = () => {
        tilesetImgRef.current = img
      }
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

  // Active gesture state (all refs — zero re-renders!)
  const gestureRef = useRef<{
    active: boolean
    mode: TilePaintMode
    erase: boolean
    startCol: number
    startRow: number
    lastCol: number
    lastRow: number
    touched: Set<number>
  }>({
    active: false,
    mode: 'brush',
    erase: false,
    startCol: 0,
    startRow: 0,
    lastCol: 0,
    lastRow: 0,
    touched: new Set()
  })

  const clearPreview = () => {
    const canvas = previewCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height)
  }

  useEffect(() => {
    gestureRef.current.active = false
    gestureRef.current.touched.clear()
    clearPreview()
  }, [activeTileLayer?.id, tool, paintMode])

  if (tool === 'select' || tool === 'shape') return null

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
    const px = col * tileW
    const py = row * tileH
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

  const renderRectPreview = (c0: number, r0: number, c1: number, r1: number, erase: boolean) => {
    const canvas = previewCanvasRef.current
    if (!canvas || !activeTileLayer) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    const minC = Math.max(0, Math.min(c0, c1))
    const maxC = Math.min(activeTileLayer.columns - 1, Math.max(c0, c1))
    const minR = Math.max(0, Math.min(r0, r1))
    const maxR = Math.min(activeTileLayer.rows - 1, Math.max(r0, r1))
    if (minC > maxC || minR > maxR) return

    const x = minC * tileW
    const y = minR * tileH
    const w = (maxC - minC + 1) * tileW
    const h = (maxR - minR + 1) * tileH

    // For reasonably sized rects (<= 600 tiles) draw actual tile previews; for huge rects draw crisp tint fill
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

  const renderLinePreview = (c0: number, r0: number, c1: number, r1: number, erase: boolean) => {
    const canvas = previewCanvasRef.current
    if (!canvas || !activeTileLayer) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    const indices = computeLineBrushIndices(c0, r0, c1, r1, brushSize, activeTileLayer.columns, activeTileLayer.rows)
    for (const idx of indices) {
      const c = idx % activeTileLayer.columns
      const r = (idx - c) / activeTileLayer.columns
      drawSingleTileOnPreview(ctx, c, r, erase)
    }
  }

  const updateCursorVisual = (col: number, row: number, text?: string) => {
    const box = cursorBoxRef.current
    const badge = badgeRef.current
    if (!box) return

    if (!isTileTool || !activeTileLayer) {
      box.style.opacity = '0'
      if (badge) badge.style.opacity = '0'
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
    // Allow Middle-Click or Space+Left-Click to pass through cleanly to Viewport pan!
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
        clearPreview()
        return
      }
      onCancelTool?.()
      return
    }

    if (e.button !== 0) return

    // Stop Viewport from intercepting paint/place gestures
    e.stopPropagation()
    const { col, row, point } = getTileCoords(e)

    if (tool === 'object') {
      onPlaceObject(point)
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

    // Paint Bucket Flood Fill (1 click fills entire contiguous area!)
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
    g.mode = effectiveMode
    g.erase = erase
    g.startCol = col
    g.startRow = row
    g.lastCol = col
    g.lastRow = row
    g.touched.clear()
    clearPreview()

    if (effectiveMode === 'brush') {
      const indices = computeLineBrushIndices(col, row, col, row, brushSize, columns, rows)
      const ctx = previewCanvasRef.current?.getContext('2d')
      for (const idx of indices) {
        g.touched.add(idx)
        if (ctx) {
          const c = idx % columns
          const r = (idx - c) / columns
          drawSingleTileOnPreview(ctx, c, r, erase)
        }
      }
    } else if (effectiveMode === 'rect') {
      renderRectPreview(col, row, col, row, erase)
      updateCursorVisual(col, row, '1 × 1')
    } else if (effectiveMode === 'line') {
      renderLinePreview(col, row, col, row, erase)
      updateCursorVisual(col, row, '1 tile')
    }
  }

  const handlePointerMove = (e: PointerEvent) => {
    const { col, row } = getTileCoords(e)
    const g = gestureRef.current

    if (!g.active || !isTileTool || !activeTileLayer) {
      updateCursorVisual(col, row)
      return
    }

    // Ignore sub-tile pointer jitter — only run when tile coordinates actually change!
    if (col === g.lastCol && row === g.lastRow) return

    const { columns, rows } = activeTileLayer
    const clampedCol = Math.max(0, Math.min(columns - 1, col))
    const clampedRow = Math.max(0, Math.min(rows - 1, row))

    if (g.mode === 'brush') {
      // Continuous Bresenham interpolation so fast drags NEVER skip tiles!
      const indices = computeLineBrushIndices(g.lastCol, g.lastRow, clampedCol, clampedRow, brushSize, columns, rows)
      const ctx = previewCanvasRef.current?.getContext('2d')
      for (const idx of indices) {
        if (!g.touched.has(idx)) {
          g.touched.add(idx)
          if (ctx) {
            const c = idx % columns
            const r = (idx - c) / columns
            drawSingleTileOnPreview(ctx, c, r, g.erase)
          }
        }
      }
      updateCursorVisual(clampedCol, clampedRow, `${g.touched.size} tiles`)
    } else if (g.mode === 'rect') {
      renderRectPreview(g.startCol, g.startRow, clampedCol, clampedRow, g.erase)
      const w = Math.abs(clampedCol - g.startCol) + 1
      const h = Math.abs(clampedRow - g.startRow) + 1
      updateCursorVisual(clampedCol, clampedRow, `${w} × ${h} (${w * h})`)
    } else if (g.mode === 'line') {
      renderLinePreview(g.startCol, g.startRow, clampedCol, clampedRow, g.erase)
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

    if (activeTileLayer) {
      const { columns, rows } = activeTileLayer
      let indices: number[] = []
      if (g.mode === 'brush') {
        indices = Array.from(g.touched)
      } else if (g.mode === 'rect') {
        indices = computeRectIndices(g.startCol, g.startRow, g.lastCol, g.lastRow, columns, rows)
      } else if (g.mode === 'line') {
        indices = computeLineBrushIndices(g.startCol, g.startRow, g.lastCol, g.lastRow, brushSize, columns, rows)
      }
      if (indices.length > 0) {
        onCommitTileIndices(activeTileLayer.id, indices, g.erase)
      }
    }

    g.touched.clear()
    clearPreview()
  }

  const handlePointerLeave = () => {
    if (!gestureRef.current.active) {
      if (cursorBoxRef.current) cursorBoxRef.current.style.opacity = '0'
      if (badgeRef.current) badgeRef.current.style.opacity = '0'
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
          clearPreview()
          return
        }
        onCancelTool?.()
      }}
      className="absolute inset-0 z-10 cursor-crosshair select-none touch-none"
      style={{ width: map.size.w, height: map.size.h }}
    >
      {/* Zero-rerender imperative pixel-art preview canvas */}
      <canvas
        ref={previewCanvasRef}
        width={map.size.w}
        height={map.size.h}
        className="pointer-events-none absolute inset-0 [image-rendering:pixelated]"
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
