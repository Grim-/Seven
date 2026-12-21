import { useState, useRef, useEffect, type MouseEvent } from 'react'
import { Images, ImagePlus, Check } from 'lucide-react'
import { Button, Modal, Segmented } from '../ui'
import { pickPicture } from '../data/PicturePicker'
import { choosePictures } from '../../lib/importFiles'
import { readImage } from '../../lib/assetSource'
import { noteFailure } from '../../store/problems'
import { rgba } from '../../lib/cssColors'
import { useRoleColours } from '../../lib/skins/useRoleColours'

export interface TilePickResult {
  assetId: string
  col: number
  row: number
  tileW: number
  tileH: number
  gid?: number
  croppedDataUrl: string
}

interface TilePickerProps {
  open: boolean
  onClose: () => void
  onPick: (result: TilePickResult) => void
  initialAssetId?: string
  initialTileW?: number
  initialTileH?: number
}

const TILE_SIZES = [
  { value: '16', label: '16px' },
  { value: '24', label: '24px' },
  { value: '32', label: '32px' },
  { value: '48', label: '48px' },
  { value: '64', label: '64px' }
]

const PRESET_VALUES = new Set(TILE_SIZES.map((s) => Number(s.value)))

function clampTileDim(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.max(1, Math.min(512, Math.trunc(value)))
}

export function TilePicker({
                             open,
                             onClose,
                             onPick,
                             initialAssetId = '',
                             initialTileW = 32,
                             initialTileH = 32
                           }: TilePickerProps) {
  const [assetId, setAssetId] = useState<string>(initialAssetId)
  const [tileW, setTileW] = useState<number>(() => clampTileDim(initialTileW, 32))
  const [tileH, setTileH] = useState<number>(() => clampTileDim(initialTileH, 32))
  const [hoverTile, setHoverTile] = useState<{ col: number; row: number } | null>(null)
  const [selectedTile, setSelectedTile] = useState<{ col: number; row: number } | null>(null)
  const [imageBitmap, setImageBitmap] = useState<ImageBitmap | null>(null)
  const [croppedPreview, setCroppedPreview] = useState<string | null>(null)
  const [renderedSize, setRenderedSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0
  })

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const { colours } = useRoleColours()

  useEffect(() => {
    if (!open) return
    setAssetId(initialAssetId)
    setTileW(clampTileDim(initialTileW, 32))
    setTileH(clampTileDim(initialTileH, 32))
    setSelectedTile(null)
    setHoverTile(null)
  }, [open, initialAssetId, initialTileW, initialTileH])

  useEffect(() => {
    if (!assetId) {
      setImageBitmap(null)
      return
    }
    let active = true
    let loaded: ImageBitmap | null = null
    void readImage(assetId)
      .then((bmp) => {
        if (active) {
          loaded = bmp
          setImageBitmap(bmp)
        } else {
          bmp?.close()
        }
      })
      .catch(
        noteFailure('maps', 'Could not load the tileset picture', () => {
          if (active) setImageBitmap(null)
        })
      )
    return () => {
      active = false
      if (loaded) loaded.close()
    }
  }, [assetId])

  useEffect(() => {
    if (!imageBitmap || !selectedTile) {
      setCroppedPreview(null)
      return
    }
    const offscreen = document.createElement('canvas')
    offscreen.width = tileW
    offscreen.height = tileH
    const ctx = offscreen.getContext('2d')
    if (!ctx) return

    const sx = selectedTile.col * tileW
    const sy = selectedTile.row * tileH
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(imageBitmap, sx, sy, tileW, tileH, 0, 0, tileW, tileH)
    setCroppedPreview(offscreen.toDataURL('image/png'))
  }, [imageBitmap, selectedTile, tileW, tileH])

  // Draw tilesheet, hover, and selection on canvas
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !imageBitmap) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    canvas.width = imageBitmap.width
    canvas.height = imageBitmap.height

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(imageBitmap, 0, 0)

    if (hoverTile) {
      const hx = hoverTile.col * tileW
      const hy = hoverTile.row * tileH
      ctx.fillStyle = rgba(colours.cyan, 0.16)
      ctx.fillRect(hx, hy, tileW, tileH)
      ctx.strokeStyle = rgba(colours.cyan, 0.95)
      ctx.lineWidth = 2
      ctx.strokeRect(hx + 1, hy + 1, Math.max(1, tileW - 2), Math.max(1, tileH - 2))
    }

    if (selectedTile) {
      const sx = selectedTile.col * tileW
      const sy = selectedTile.row * tileH
      ctx.fillStyle = rgba(colours.accent, 0.28)
      ctx.fillRect(sx, sy, tileW, tileH)
      ctx.strokeStyle = colours.accent
      ctx.lineWidth = 2
      ctx.strokeRect(sx + 1, sy + 1, Math.max(1, tileW - 2), Math.max(1, tileH - 2))
    }

    const syncRenderedSize = () => {
      const rect = canvas.getBoundingClientRect()
      setRenderedSize((prev) =>
        prev.width === rect.width && prev.height === rect.height
          ? prev
          : { width: rect.width, height: rect.height }
      )
    }

    syncRenderedSize()
    const observer = new ResizeObserver(syncRenderedSize)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [imageBitmap, tileW, tileH, hoverTile, selectedTile, colours])

  if (!open) return null

  const updateTileSize = (nextW: number, nextH: number) => {
    const safeW = clampTileDim(nextW, tileW)
    const safeH = clampTileDim(nextH, tileH)
    setTileW(safeW)
    setTileH(safeH)
    setSelectedTile(null)
    setHoverTile(null)
  }

  const handleCanvasMouseMove = (e: MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas || !imageBitmap) return
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const x = (e.clientX - rect.left) * scaleX
    const y = (e.clientY - rect.top) * scaleY

    const col = Math.floor(x / tileW)
    const row = Math.floor(y / tileH)
    const maxCols = Math.floor(canvas.width / tileW)
    const maxRows = Math.floor(canvas.height / tileH)

    if (col >= 0 && col < maxCols && row >= 0 && row < maxRows) {
      setHoverTile({ col, row })
    } else {
      setHoverTile(null)
    }
  }

  const handleCanvasClick = () => {
    if (hoverTile) {
      setSelectedTile(hoverTile)
    }
  }

  const handlePickSevenAsset = async () => {
    const res = await pickPicture(assetId || null, { what: 'a tilesheet' })
    if (res?.id) {
      setAssetId(res.id)
      setSelectedTile(null)
    }
  }

  const handlePickDiskFile = async () => {
    const [added] = await choosePictures(['image'], false, 'a tilesheet')
    if (added?.id) {
      setAssetId(added.id)
      setSelectedTile(null)
    }
  }

  const handleConfirm = () => {
    if (!selectedTile || !croppedPreview) return
    const cols = imageBitmap ? Math.floor(imageBitmap.width / tileW) : 1
    const gid = selectedTile.row * cols + selectedTile.col + 1

    onPick({
      assetId,
      col: selectedTile.col,
      row: selectedTile.row,
      tileW,
      tileH,
      gid,
      croppedDataUrl: croppedPreview
    })
    onClose()
  }

  const segmentedValue = tileW === tileH && PRESET_VALUES.has(tileW) ? String(tileW) : ''
  const totalCols = imageBitmap ? Math.floor(imageBitmap.width / tileW) : 0
  const totalRows = imageBitmap ? Math.floor(imageBitmap.height / tileH) : 0

  const displayCellW =
    imageBitmap && renderedSize.width > 0 ? (renderedSize.width / imageBitmap.width) * tileW : 0
  const displayCellH =
    imageBitmap && renderedSize.height > 0 ? (renderedSize.height / imageBitmap.height) * tileH : 0

  const gridLineColor = rgba(colours.ink, 0.28)

  return (
    <Modal open={open} onClose={onClose} title="SELECT TILE FROM TILESHEET" wide>
      <div className="flex flex-col gap-3 font-ui text-[12px] select-none p-1">
        {/* Top Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              icon={<Images className="h-3.5 w-3.5" />}
              onClick={handlePickSevenAsset}
            >
              Tilesheet from Seven
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={<ImagePlus className="h-3.5 w-3.5" />}
              onClick={() => void handlePickDiskFile()}
            >
              Tilesheet from Disk...
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] caps text-dim font-bold">Tile Grid:</span>
            <Segmented
              value={segmentedValue}
              options={TILE_SIZES}
              onChange={(val) => {
                const n = Number(val)
                updateTileSize(n, n)
              }}
            />
            <label className="flex items-center gap-1 text-[10px] text-dim">
              <span>W</span>
              <input
                type="number"
                min={1}
                max={512}
                step={1}
                value={tileW}
                onChange={(e) => updateTileSize(Number(e.target.value), tileH)}
                aria-label="Custom tile width in pixels"
                className="w-14 rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] text-main focus:border-accent focus:outline-none"
              />
            </label>
            <span className="text-[10px] text-faint">×</span>
            <label className="flex items-center gap-1 text-[10px] text-dim">
              <span>H</span>
              <input
                type="number"
                min={1}
                max={512}
                step={1}
                value={tileH}
                onChange={(e) => updateTileSize(tileW, Number(e.target.value))}
                aria-label="Custom tile height in pixels"
                className="w-14 rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] text-main focus:border-accent focus:outline-none"
              />
              <span>px</span>
            </label>
          </div>
        </div>

        {/* Tilesheet Canvas Viewport */}
        <div className="relative flex h-[420px] w-full flex-col items-center justify-center overflow-auto border border-line/60 tone-panel-90 p-4">
          {!assetId ? (
            <div className="flex flex-col items-center gap-2 text-dim text-[11px]">
              <span>No tilesheet selected.</span>
              <span className="text-faint text-[10px]">
                Select a tilesheet image above to pick a tile sprite.
              </span>
            </div>
          ) : !imageBitmap ? (
            <span className="text-faint text-[11px]">Loading tilesheet...</span>
          ) : (
            <div className="relative inline-block max-h-full max-w-full border border-line/40 [image-rendering:pixelated]">
              <canvas
                ref={canvasRef}
                onMouseMove={handleCanvasMouseMove}
                onMouseLeave={() => setHoverTile(null)}
                onClick={handleCanvasClick}
                className="block max-h-[386px] max-w-full cursor-crosshair"
              />
              {displayCellW > 0 && displayCellH > 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    backgroundImage: `linear-gradient(to right, ${gridLineColor} 1px, transparent 1px), linear-gradient(to bottom, ${gridLineColor} 1px, transparent 1px)`,
                    backgroundSize: `${displayCellW}px ${displayCellH}px`
                  }}
                />
              )}
            </div>
          )}
        </div>

        {/* Footer: Selection Readout & Confirm */}
        <div className="flex items-center justify-between border-t border-line pt-2.5">
          <div className="flex items-center gap-3">
            {croppedPreview && (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-accent bg-well p-0.5">
                <img
                  src={croppedPreview}
                  alt="Selected tile"
                  className="h-full w-full object-contain [image-rendering:pixelated]"
                />
              </div>
            )}
            <div className="flex flex-col">
              {selectedTile ? (
                <span className="text-[11px] font-bold text-accent">
                  Tile: Col {selectedTile.col}, Row {selectedTile.row} · {tileW}×{tileH}px
                </span>
              ) : hoverTile ? (
                <span className="text-[11px] text-dim">
                  Hover: Col {hoverTile.col}, Row {hoverTile.row} · {tileW}×{tileH}px
                </span>
              ) : (
                <span className="text-[11px] text-faint">
                  {imageBitmap
                    ? `Grid: ${totalCols}×${totalRows} tiles (${tileW}×${tileH}px) — click a tile to select.`
                    : 'Click any tile in the grid to select.'}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              icon={<Check className="h-3.5 w-3.5" />}
              disabled={!selectedTile || !croppedPreview}
              onClick={handleConfirm}
            >
              Use This Tile
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
