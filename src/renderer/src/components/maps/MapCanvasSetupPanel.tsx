import { useEffect, useState } from 'react'
import { Crop, Grid, ImagePlus, Maximize2, Move } from 'lucide-react'
import { ANY_ZOOM, changeLayer, mapBounds, withFarPicture, type ImageLayerData, type MapSpace } from '@shared/maps'
import { changeSpaceLayers, completeMapOf, growTo } from '@shared/mapLayers/completeMap'
import { Button, Field, ScrubNumber, Toggle, VectorField } from '../ui'
import { pickMapPicture } from './addImageLayer'
import { PictureField } from '../pictures/PictureField'
import { failed } from '../../lib/notify'
import { sizeText } from './tools/trimMap'

/**
 * Size & Grid Slate, for the space shown (one map layer):
 * - How big it is (it grows by itself), and trimming it back.
 * - Drop a battlemap/interior image and align/snap it cleanly to the tile grid with live grid lines!
 */
export function MapCanvasSetupPanel({
  map,
  showGrid,
  gridOpacity,
  onToggleGrid,
  onGridOpacityChange,
  onUpdateMap,
  onTrim,
  onTrimToFit,
  onSelectLayer
}: {
  map: MapSpace
  showGrid: boolean
  gridOpacity: number
  onToggleGrid: (next: boolean) => void
  onGridOpacityChange: (next: number) => void
  onUpdateMap: (next: MapSpace) => void
  /** Picks the Trim tool, to drag the box to keep. */
  onTrim: () => void
  /** Shows the trim to everything on the map, to apply or drop. */
  onTrimToFit: () => void
  onSelectLayer: (layerId: string) => void
}) {
  const tileW = map.tile.w
  const tileH = map.tile.h
  const own = completeMapOf(map, map.space)
  const [cellPx, setCellPx] = useState(tileW)
  useEffect(() => setCellPx(tileW), [tileW])
  const tilePx = Math.max(16, Math.min(256, Math.round(cellPx)))

  const imageLayers = own.layers.filter((l): l is ImageLayerData => l.kind === 'image')
  const primaryImage = imageLayers[0] ?? null

  const handleImportImageAndFit = async () => {
    try {
      const picked = await pickMapPicture('battlemap or interior image (PNG / WebP)')
      if (!picked) return
      const t = tilePx
      const { column, row } = own.area
      const imgLayer: ImageLayerData = {
        id: crypto.randomUUID(),
        kind: 'image',
        name: picked.asset.name.replace(/\.[^.]+$/, '') || 'Map Image',
        visible: true,
        opacity: 1,
        offset: { x: column * t, y: row * t },
        zoom: ANY_ZOOM,
        image: picked.asset.id,
        size: picked.size,
        scale: 1,
        rotation: 0
      }
      // The picture goes into the space, under everything else in it, and the map grows to hold it.
      const under = changeSpaceLayers({ ...map, tile: { w: t, h: t } }, (layers) => [imgLayer, ...layers])
      onUpdateMap(growTo(under, { column, row, columns: Math.ceil(picked.size.w / t), rows: Math.ceil(picked.size.h / t) }))
      onSelectLayer(imgLayer.id)
      onToggleGrid(true)
    } catch (err) {
      failed('Could not add map image')(err)
    }
  }

  const updatePrimaryImage = (patch: Partial<ImageLayerData>) => {
    if (!primaryImage) return
    onUpdateMap({ ...map, layers: changeLayer(map.layers, primaryImage.id, () => ({ ...primaryImage, ...patch })) })
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-3 font-ui">
      <div className="flex flex-col gap-2 border border-line/50 tone-well-40 p-2.5">
        <div className="flex items-center justify-between gap-2" title="The map grows by itself when you work past its edge">
          <span className="font-label text-[10px] font-bold caps-10 text-accent">Map Size</span>
          <span className="font-data text-[11px] text-ink">{sizeText(own.area)} tiles</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="secondary" icon={<Crop className="h-3.5 w-3.5" />} onClick={onTrimToFit} title="Cut the map back to the smallest box holding everything on it; shows what goes first">
            Trim to what&rsquo;s there
          </Button>
          <Button size="sm" variant="ghost" onClick={onTrim} title="Drag the part of the map to keep; shows what goes first">
            Trim to a box
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <ScrubNumber label="Tile Size" unit="px" value={cellPx} min={16} max={256} step={8} defaultValue={32} onChange={setCellPx} />
          <Button size="sm" variant="secondary" disabled={tilePx === tileW} onClick={() => onUpdateMap({ ...map, tile: { w: tilePx, h: tilePx } })}>
            Set tile size
          </Button>
        </div>
      </div>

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
                    const box = mapBounds(map)
                    const sx = box.w / Math.max(1, primaryImage.size.w)
                    const sy = box.h / Math.max(1, primaryImage.size.h)
                    updatePrimaryImage({ offset: { x: box.x, y: box.y }, scale: Number(Math.min(sx, sy).toFixed(3)) })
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

      <div className="flex flex-col gap-2 border border-line/50 tone-well-40 p-2.5" title="Shown in place of the tiles when the map is seen from far out">
        <span className="font-label text-[10px] font-bold caps-10 text-dim">Far Picture</span>
        <PictureField value={map.farPicture?.image ?? null} onChange={(id) => onUpdateMap(withFarPicture(map, id))} />
      </div>

    </div>
  )
}
