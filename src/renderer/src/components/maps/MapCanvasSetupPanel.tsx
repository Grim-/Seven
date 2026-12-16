import { useEffect, useState } from 'react'
import { Grid, ImagePlus, Maximize2, Move } from 'lucide-react'
import { ANY_ZOOM, type ImageLayerData, type MapData, type TileLayerData } from '@shared/maps'
import { Button, Field, ScrubNumber, Toggle, VectorField } from '../ui'
import { pickMapPicture } from './addImageLayer'
import { failed } from '../../lib/notify'

const SMALL_MAP_PRESETS = [
  { label: '12×12 Ship / Room', cols: 12, rows: 12 },
  { label: '16×16 Tavern', cols: 16, rows: 16 },
  { label: '24×24 Encounter', cols: 24, rows: 24 },
  { label: '32×32 Courtyard', cols: 32, rows: 32 },
  { label: '48×48 Hamlet', cols: 48, rows: 48 },
  { label: '64×64 Town', cols: 64, rows: 64 }
]

function resizeTileLayer(layer: TileLayerData, nextCols: number, nextRows: number): TileLayerData {
  if (layer.columns === nextCols && layer.rows === nextRows) return layer
  const nextTiles = new Array<number>(nextCols * nextRows).fill(0)
  const copyCols = Math.min(layer.columns, nextCols)
  const copyRows = Math.min(layer.rows, nextRows)
  for (let r = 0; r < copyRows; r++) {
    const srcRow = r * layer.columns
    const dstRow = r * nextCols
    for (let c = 0; c < copyCols; c++) {
      nextTiles[dstRow + c] = layer.tiles[srcRow + c] ?? 0
    }
  }
  return { ...layer, columns: nextCols, rows: nextRows, tiles: nextTiles }
}

/**
 * Canvas & Grid Alignment Slate:
 * - Create/resize small maps completely without the procedural generator (e.g. 12×12 ship interior, 16×16 room).
 * - Drop a battlemap/interior image and align/snap it cleanly to the tile grid with live grid lines!
 */
export function MapCanvasSetupPanel({
  map,
  showGrid,
  gridOpacity,
  onToggleGrid,
  onGridOpacityChange,
  onUpdateMap,
  onSelectLayer
}: {
  map: MapData
  showGrid: boolean
  gridOpacity: number
  onToggleGrid: (next: boolean) => void
  onGridOpacityChange: (next: number) => void
  onUpdateMap: (next: MapData) => void
  onSelectLayer: (layerId: string) => void
}) {
  const tileW = map.tile.w || 32
  const tileH = map.tile.h || 32
  const currentCols = Math.max(1, Math.round(map.size.w / tileW))
  const currentRows = Math.max(1, Math.round(map.size.h / tileH))

  const [cols, setCols] = useState(currentCols)
  const [rows, setRows] = useState(currentRows)
  const [cellPx, setCellPx] = useState(tileW)

  useEffect(() => {
    setCols(currentCols)
    setRows(currentRows)
    setCellPx(tileW)
  }, [currentCols, currentRows, tileW])

  const imageLayers = map.layers.filter((l): l is ImageLayerData => l.kind === 'image')
  const primaryImage = imageLayers[0] ?? null

  const applyGridSize = (nextCols: number, nextRows: number, nextTilePx: number, ensureGround = true) => {
    const c = Math.max(4, Math.min(512, Math.round(nextCols)))
    const r = Math.max(4, Math.min(512, Math.round(nextRows)))
    const t = Math.max(16, Math.min(256, Math.round(nextTilePx)))
    const resizedLayers = map.layers.map((l) => (l.kind === 'tiles' ? resizeTileLayer(l, c, r) : l))
    const hasAnyLayer = resizedLayers.length > 0
    const layers =
      ensureGround && !hasAnyLayer
        ? [
            {
              id: crypto.randomUUID(),
              kind: 'tiles' as const,
              name: 'Ground',
              visible: true,
              opacity: 1,
              offset: { x: 0, y: 0 },
              zoom: ANY_ZOOM,
              columns: c,
              rows: r,
              tiles: new Array<number>(c * r).fill(0)
            }
          ]
        : resizedLayers

    onUpdateMap({
      ...map,
      tile: { w: t, h: t },
      size: { w: c * t, h: r * t },
      layers
    })
  }

  const handleImportImageAndFit = async () => {
    try {
      const picked = await pickMapPicture('battlemap or interior image (PNG / WebP)')
      if (!picked) return
      const t = Math.max(16, Math.min(256, Math.round(cellPx || 32)))
      const fitCols = Math.max(4, Math.ceil(picked.size.w / t))
      const fitRows = Math.max(4, Math.ceil(picked.size.h / t))
      const imgLayer: ImageLayerData = {
        id: crypto.randomUUID(),
        kind: 'image',
        name: picked.asset.name.replace(/\.[^.]+$/, '') || 'Map Image',
        visible: true,
        opacity: 1,
        offset: { x: 0, y: 0 },
        zoom: ANY_ZOOM,
        image: picked.asset.id,
        size: picked.size,
        scale: 1,
        rotation: 0
      }
      const resized = map.layers.map((l) => (l.kind === 'tiles' ? resizeTileLayer(l, fitCols, fitRows) : l))
      onUpdateMap({
        ...map,
        tile: { w: t, h: t },
        size: { w: fitCols * t, h: fitRows * t },
        layers: [imgLayer, ...resized]
      })
      onSelectLayer(imgLayer.id)
      onToggleGrid(true)
    } catch (err) {
      failed('Could not add map image')(err)
    }
  }

  const updatePrimaryImage = (patch: Partial<ImageLayerData>) => {
    if (!primaryImage) return
    onUpdateMap({
      ...map,
      layers: map.layers.map((l) => (l.id === primaryImage.id ? { ...primaryImage, ...patch } : l))
    })
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-3 font-ui">
      {/* Grid Overlay Controls */}
      <div className="flex flex-col gap-2 border border-line/50 tone-well-60 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-label text-[10px] font-bold caps-10 text-accent">
            <Grid className="h-3.5 w-3.5" /> Tile Grid Overlay
          </span>
          <Toggle checked={showGrid} onChange={onToggleGrid} label={showGrid ? 'Visible' : 'Hidden'} />
        </div>
        {showGrid && (
          <ScrubNumber
            label="Grid Opacity"
            value={gridOpacity}
            min={0.05}
            max={0.8}
            step={0.05}
            defaultValue={0.25}
            onChange={onGridOpacityChange}
          />
        )}
      </div>

      {/* Image-First Map Workflow (e.g. Ship Interior / Battlemap PNG) */}
      <div className="flex flex-col gap-2 border border-accent/40 bg-accent/6 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-label text-[10px] font-bold caps-10 text-accent">
            <ImagePlus className="h-3.5 w-3.5" /> Image-First Map (No Generator)
          </span>
        </div>
        <p className="text-[11px] leading-snug text-dim">
          Drop a painted interior (ship deck, tavern, dungeon) and align it directly to the tile grid without needing a matching tileset.
        </p>
        <Button size="sm" variant="primary" icon={<ImagePlus className="h-3.5 w-3.5" />} onClick={() => void handleImportImageAndFit()}>
          Pick Image &amp; Fit Grid…
        </Button>

        {primaryImage && (
          <div className="mt-1 flex flex-col gap-2 border-t border-line/40 pt-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-ink">
                <Move className="h-3 w-3 text-accent" /> Align &ldquo;{primaryImage.name}&rdquo;
              </span>
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    updatePrimaryImage({
                      offset: {
                        x: Math.round(primaryImage.offset.x / tileW) * tileW,
                        y: Math.round(primaryImage.offset.y / tileH) * tileH
                      }
                    })
                  }
                  title="Snap image offset to nearest grid line"
                >
                  Snap
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Maximize2 className="h-3 w-3" />}
                  onClick={() => {
                    const sx = map.size.w / Math.max(1, primaryImage.size.w)
                    const sy = map.size.h / Math.max(1, primaryImage.size.h)
                    updatePrimaryImage({ offset: { x: 0, y: 0 }, scale: Number(Math.min(sx, sy).toFixed(3)) })
                  }}
                  title="Scale image to fit current grid canvas"
                >
                  Fit Canvas
                </Button>
              </div>
            </div>
            <Field label="Image Offset (px)">
              <VectorField
                value={[primaryImage.offset.x, primaryImage.offset.y]}
                labels={['X', 'Y']}
                min={-4096}
                max={4096}
                step={1}
                unit="px"
                linkable={false}
                defaultValue={[0, 0]}
                onChange={([x, y]) => updatePrimaryImage({ offset: { x, y } })}
              />
            </Field>
            <ScrubNumber
              label="Image Scale"
              unit="×"
              value={primaryImage.scale}
              min={0.1}
              max={4}
              step={0.01}
              defaultValue={1}
              onChange={(scale) => updatePrimaryImage({ scale })}
            />
          </div>
        )}
      </div>

      {/* Small & Custom Blank Grid Sizes */}
      <div className="flex flex-col gap-2 border border-line/50 tone-well-40 p-2.5">
        <span className="font-label text-[10px] font-bold caps-10 text-dim">Small &amp; Custom Grid Size</span>
        <div className="flex flex-wrap gap-1">
          {SMALL_MAP_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setCols(p.cols)
                setRows(p.rows)
                applyGridSize(p.cols, p.rows, cellPx)
              }}
              className="border border-line/50 tone-panel-60 px-2 py-1 font-ui text-[10.5px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <Field label="Grid Dimensions (tiles)">
            <VectorField
              value={[cols, rows]}
              labels={['Cols', 'Rows']}
              min={4}
              max={512}
              step={1}
              proportional
              onChange={([c, r]) => {
                setCols(c)
                setRows(r)
              }}
            />
          </Field>
          <ScrubNumber
            label="Tile Size"
            unit="px"
            value={cellPx}
            min={16}
            max={256}
            step={8}
            defaultValue={32}
            onChange={setCellPx}
          />
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="font-data text-[10.5px] text-faint">
            Canvas: {cols * cellPx}×{rows * cellPx} px
          </span>
          <Button size="sm" variant="secondary" onClick={() => applyGridSize(cols, rows, cellPx)}>
            Apply Grid Size
          </Button>
        </div>
      </div>
    </div>
  )
}
