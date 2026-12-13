import { useEffect, useState } from 'react'
import { Aperture, Images, ImagePlus, Grid, X, RotateCcw } from 'lucide-react'
import type { ImagePromptContext } from '@shared/types'
import type { Size } from '@shared/shapes'
import type { MapObjectGraphicSource } from '@shared/game/mapObjects'
import { Button } from '../ui'
import { AssetMedia } from '../pictures/AssetMedia'
import { generateImage } from '../pictures/GenerateImageModal'
import { pickPicture } from '../data/PicturePicker'
import { useActiveImageContext } from '../../lib/imagePromptContext'
import { choosePictures } from '../../lib/importFiles'
import { TilePicker, type TilePickResult } from './TilePicker'

const DEFAULT_GRID: Size = { w: 32, h: 32 }
const GRID_PRESETS: Size[] = [
  { w: 16, h: 16 },
  { w: 24, h: 24 },
  { w: 32, h: 32 },
  { w: 48, h: 48 },
  { w: 64, h: 64 }
]

interface MapObjectGraphicPickerProps {
  image: string
  size: Size
  graphicSource?: MapObjectGraphicSource
  context?: ImagePromptContext | null
  onChange: (image: string, size: Size, graphicSource?: MapObjectGraphicSource) => void
}

function clampGridSize(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.max(1, Math.min(512, Math.trunc(value)))
}

export function MapObjectGraphicPicker({
                                         image,
                                         size,
                                         graphicSource,
                                         context,
                                         onChange
                                       }: MapObjectGraphicPickerProps) {
  const [tilePickerOpen, setTilePickerOpen] = useState(false)
  const [gridW, setGridW] = useState<number>(() =>
    clampGridSize(graphicSource?.type === 'tile' ? graphicSource.tileW : size.w, DEFAULT_GRID.w)
  )
  const [gridH, setGridH] = useState<number>(() =>
    clampGridSize(graphicSource?.type === 'tile' ? graphicSource.tileH : size.h, DEFAULT_GRID.h)
  )

  const activeContext = useActiveImageContext()
  const effectiveContext = context ?? activeContext

  useEffect(() => {
    const nextW = graphicSource?.type === 'tile' ? graphicSource.tileW : size.w
    const nextH = graphicSource?.type === 'tile' ? graphicSource.tileH : size.h
    setGridW(clampGridSize(nextW, DEFAULT_GRID.w))
    setGridH(clampGridSize(nextH, DEFAULT_GRID.h))
  }, [size.w, size.h, graphicSource])

  const applyGridSize = (nextW: number, nextH: number) => {
    const safeW = clampGridSize(nextW, gridW)
    const safeH = clampGridSize(nextH, gridH)
    setGridW(safeW)
    setGridH(safeH)

    const nextSource =
      graphicSource?.type === 'tile'
        ? { ...graphicSource, tileW: safeW, tileH: safeH }
        : graphicSource

    if (image || graphicSource?.type === 'tile') {
      onChange(image, { w: safeW, h: safeH }, nextSource)
    }
  }

  const handlePickSeven = async () => {
    const res = await pickPicture(image || null, { what: 'an object sprite', context: effectiveContext })
    if (res?.id) {
      onChange(res.id, { w: gridW, h: gridH }, { type: 'seven', assetId: res.id })
    }
  }

  const handleGenerate = async () => {
    const generated = await generateImage({
      title: effectiveContext ? `Sprite for ${effectiveContext.title}` : 'Generate object sprite',
      sourceAssetId: image && !image.startsWith('data:') ? image : undefined,
      context: effectiveContext
    })
    if (generated?.id) {
      onChange(generated.id, { w: gridW, h: gridH }, { type: 'seven', assetId: generated.id })
    }
  }

  const handlePickDisk = async () => {
    const [added] = await choosePictures(['image'], false, 'an object sprite')
    if (added?.id) {
      onChange(added.id, { w: gridW, h: gridH }, { type: 'file', assetId: added.id })
    }
  }

  const handleTilePicked = (res: TilePickResult) => {
    const pickedW = clampGridSize(res.tileW, gridW)
    const pickedH = clampGridSize(res.tileH, gridH)
    setGridW(pickedW)
    setGridH(pickedH)

    onChange(
      res.croppedDataUrl,
      { w: pickedW, h: pickedH },
      {
        type: 'tile',
        assetId: res.assetId,
        col: res.col,
        row: res.row,
        tileW: pickedW,
        tileH: pickedH,
        gid: res.gid
      }
    )
  }

  const handleClear = () => {
    onChange('', { w: gridW, h: gridH }, undefined)
  }

  const isDataUrl = image.startsWith('data:')
  const isCustomGrid = gridW !== DEFAULT_GRID.w || gridH !== DEFAULT_GRID.h

  return (
    <div className="flex flex-col gap-2 font-ui text-[11px]">
      <div className="flex items-start gap-3">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center border border-line tone-panel-60 p-1">
          {image ? (
            isDataUrl ? (
              <img
                src={image}
                alt="Sprite preview"
                className="h-full w-full object-contain [image-rendering:pixelated]"
              />
            ) : (
              <AssetMedia
                id={image}
                className="h-full w-full object-contain [image-rendering:pixelated]"
              />
            )
          ) : (
            <span className="text-center text-[10px] leading-tight text-faint">No sprite</span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant={graphicSource?.type === 'seven' ? 'primary' : 'secondary'}
              icon={<Images className="h-3.5 w-3.5" />}
              onClick={handlePickSeven}
            >
              Image from Seven
            </Button>

            <Button
              size="sm"
              variant={graphicSource?.type === 'file' ? 'primary' : 'secondary'}
              icon={<ImagePlus className="h-3.5 w-3.5" />}
              onClick={() => void handlePickDisk()}
            >
              Image from Disk...
            </Button>

            <Button
              size="sm"
              variant="secondary"
              icon={<Aperture className="h-3.5 w-3.5" />}
              onClick={() => void handleGenerate()}
            >
              Generate sprite…
            </Button>

            <Button
              size="sm"
              variant={graphicSource?.type === 'tile' ? 'primary' : 'secondary'}
              icon={<Grid className="h-3.5 w-3.5" />}
              onClick={() => setTilePickerOpen(true)}
            >
              Select from Tilesheet...
            </Button>

            {image && (
              <Button size="sm" variant="ghost" icon={<X className="h-3.5 w-3.5" />} onClick={handleClear}>
                Clear
              </Button>
            )}

            <div className="flex flex-wrap items-center gap-1.5 border border-line/70 tone-panel-40 px-2 py-0.5">
              <span className="text-[10px] font-medium text-main">Grid</span>
              <label className="flex items-center gap-1 text-[10px] text-dim">
                <span>W</span>
                <input
                  type="number"
                  min={1}
                  max={512}
                  step={1}
                  value={gridW}
                  onChange={(e) => applyGridSize(Number(e.target.value), gridH)}
                  aria-label="Tile grid width in pixels"
                  className="w-12 rounded border border-line bg-surface px-1 py-0.5 font-mono text-[10px] text-main focus:border-accent focus:outline-none"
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
                  value={gridH}
                  onChange={(e) => applyGridSize(gridW, Number(e.target.value))}
                  aria-label="Tile grid height in pixels"
                  className="w-12 rounded border border-line bg-surface px-1 py-0.5 font-mono text-[10px] text-main focus:border-accent focus:outline-none"
                />
              </label>
              {GRID_PRESETS.map((preset) => {
                const isSelected = gridW === preset.w && gridH === preset.h
                return (
                  <button
                    key={`${preset.w}x${preset.h}`}
                    type="button"
                    onClick={() => applyGridSize(preset.w, preset.h)}
                    className={`rounded border px-1 py-0.5 font-mono text-[10px] transition ${
                      isSelected
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-line text-dim hover:text-main'
                    }`}
                  >
                    {preset.w}×{preset.h}
                  </button>
                )
              })}
              {isCustomGrid && (
                <button
                  type="button"
                  onClick={() => applyGridSize(DEFAULT_GRID.w, DEFAULT_GRID.h)}
                  title="Reset grid size to 32×32"
                  className="inline-flex items-center gap-0.5 text-[10px] text-dim hover:text-main"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {image && (
            <div className="flex flex-wrap items-center gap-2 text-[10px] text-dim">
              <span>
                Grid: {gridW}×{gridH}px · Size: {size.w}×{size.h}px
              </span>
              {graphicSource?.type === 'tile' && (
                <span className="text-accent">
                  · Tilesheet Tile (Col {graphicSource.col}, Row {graphicSource.row})
                </span>
              )}
              {graphicSource?.type === 'seven' && <span>· Seven Asset: {image}</span>}
              {graphicSource?.type === 'file' && <span>· Disk File Asset</span>}
            </div>
          )}
        </div>
      </div>

      <TilePicker
        open={tilePickerOpen}
        onClose={() => setTilePickerOpen(false)}
        onPick={handleTilePicked}
        initialAssetId={graphicSource?.type === 'tile' ? graphicSource.assetId : ''}
        initialTileW={gridW}
        initialTileH={gridH}
      />
    </div>
  )
}
