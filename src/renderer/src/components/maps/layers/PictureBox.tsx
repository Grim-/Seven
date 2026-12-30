import { findSpriteSlice, parseSpriteRef } from '@shared/spriteAtlas'
import { pictureZoomFactor } from '@shared/mapLayers/picture'
import { MissingFile } from '../../pictures/MissingFile'
import { SpriteSliceCanvas } from '../../pictures/AssetMedia'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import type { LayerBase, PictureLayer } from '@shared/maps'
import type { Size } from '@shared/shapes'
import { assetUrl, useAsset } from '../../../store/data'
import { cn } from '../../../lib/cn'
import { useViewArea, useViewZoom } from '../../space/viewZoom'
import { useSpaceDrag, type SpaceDrag } from '../../space/useSpaceDrag'
import type { PicturePatch } from '../mapObjects'
import { useMapAssetGate, useMapLoadGate } from '../MapLoadGate'
import { scaleBy, turnTo } from '@shared/boxEdit'
import { ScaleTurnHandles } from '../../space/ScaleTurnHandles'

const MIN_SCALE = 0.01

type Mode = 'move' | 'size' | 'turn'
type Picture = LayerBase & PictureLayer

function patchOf(layer: Picture, d: SpaceDrag<Mode>, zoom: number, snapTile?: Size): PicturePatch {
  if (d.mode === 'move') {
    const rawX = layer.offset.x + d.delta.x / zoom
    const rawY = layer.offset.y + d.delta.y / zoom
    const snap = Boolean(snapTile) !== d.alt
    const tileW = snapTile?.w ?? 32
    const tileH = snapTile?.h ?? 32
    return {
      offset: snap
        ? { x: Math.round(rawX / tileW) * tileW, y: Math.round(rawY / tileH) * tileH }
        : { x: Math.round(rawX), y: Math.round(rawY) }
    }
  }
  if (d.mode === 'turn') return { rotation: turnTo(d.center, d.pointer, d.shift) }
  return { scale: Math.max(MIN_SCALE, Math.round(scaleBy(layer.size, layer.scale, layer.rotation, d.delta, { unitsPerPx: 1 / zoom, min: MIN_SCALE }) * 100) / 100) }
}

interface Props {
  layer: Picture
  editing: boolean
  selected: boolean
  hit: boolean
  snapTile?: Size
  onChange?: (patch: PicturePatch) => void
  onPress?: (e: MouseEvent) => void
  onClick?: (e: MouseEvent) => void
  onMenu?: (e: MouseEvent) => void
}

export function PictureBox({ layer, editing, selected, hit, snapTile, onChange, onPress, onClick, onMenu }: Props) {
  const hasImage = Boolean(layer.image.trim())
  const isDataUri = layer.image.startsWith('data:')
  const { spriteId } = isDataUri || !hasImage ? { spriteId: null } : parseSpriteRef(layer.image)
  const asset = useAsset(isDataUri || !hasImage ? '' : layer.image, `The map layer ${layer.name}`)
  const slice = hasImage && !isDataUri && spriteId && asset?.kind === 'image' ? findSpriteSlice(asset.atlas, spriteId) : null
  const zoom = useViewZoom()
  const area = useViewArea()
  const gate = useMapLoadGate()
  const box = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const [imgSettled, setImgSettled] = useState(false)
  const markSettled = useCallback(() => setImgSettled(true), [])

  const src = !hasImage ? '' : isDataUri ? layer.image : asset ? assetUrl(asset) : ''
  useEffect(() => {
    setImgSettled(false)
  }, [src, spriteId])
  useLayoutEffect(() => {
    if (imgRef.current?.complete) setImgSettled(true)
  }, [src])

  // While the initial loading curtain is still up, gate visible `ImageLayer` / `ObjectLayer` pictures so painted
  // battlemaps and props never pop in after terrain. Once `gate.settled`, this does zero work.
  const w = layer.size.w * layer.scale
  const h = layer.size.h * layer.scale
  // Note: `PictureBox` sits inside `<OffsetViewArea offset={layer.offset}>`, so its own box spans `[0..w, 0..h]`.
  const inInitialView = Boolean(
    gate &&
      !gate.settled &&
      hasImage &&
      (!area || (w > 0 && h > 0 && 0 < area.x + area.w && w > area.x && 0 < area.y + area.h && h > area.y))
  )
  const missingOrUnneeded =
    !hasImage || (!isDataUri && asset === null) || (Boolean(spriteId) && asset !== undefined && !slice)
  useMapAssetGate(`pic:${layer.id}`, inInitialView, missingOrUnneeded || imgSettled)

  const drag = useSpaceDrag<Mode>(
    editing,
    (d) => onChange?.(patchOf(layer, d, zoom, snapTile)),
    (e, mode) => mode === 'move' && onPress?.(e)
  )
  if (hasImage && !isDataUri && asset === undefined) return null
  const shown = { ...layer, ...(drag.live ? patchOf(layer, drag.live, zoom, snapTile) : {}) }
  const offset = { x: shown.offset.x - layer.offset.x, y: shown.offset.y - layer.offset.y }
  const origin = slice ? `${slice.pivot.x * 100}% ${slice.pivot.y * 100}%` : 'center'
  const camFactor = pictureZoomFactor(shown.zoomScale, zoom)
  const scaleTransform = camFactor !== 1 ? ` scale(${camFactor})` : ''
  return (
    <div
      ref={box}
      data-hit={hit || undefined}
      title={hit ? layer.name : undefined}
      onPointerDown={drag.begin('move', box)}
      onPointerMove={drag.move}
      onPointerUp={drag.end}
      onPointerCancel={drag.cancel}
      onClick={onClick}
      onContextMenu={onMenu}
      style={{
        width: shown.size.w * shown.scale,
        height: shown.size.h * shown.scale,
        transform: `translate(${offset.x}px, ${offset.y}px)${scaleTransform} rotate(${shown.rotation}deg)${shown.flip ? ' scaleX(-1)' : ''}`,
        transformOrigin: origin
      }}
      className={cn('relative', hit ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none', editing && 'cursor-move', selected && 'outline-dashed outline-1 outline-secondary-ink')}
    >
      {!hasImage ? (
        <div className="flex h-full w-full items-center justify-center border border-dashed border-accent/60 tone-well-70 px-1 text-center font-ui text-[9px] font-semibold text-ink">
          <span className="truncate">{layer.name}</span>
        </div>
      ) : isDataUri ? (
        <img ref={imgRef} src={layer.image} alt={layer.name} draggable={false} onLoad={markSettled} onError={markSettled} className="block h-full w-full max-w-none select-none" />
      ) : asset ? (
        spriteId ? (
          slice ? (
            <SpriteSliceCanvas asset={asset} slice={slice} bleedInset={asset.atlas?.bleedInset ?? 0} onSettled={markSettled} className="block h-full w-full max-w-none select-none" />
          ) : (
            <MissingFile label="Missing sprite" className="h-full w-full" />
          )
        ) : (
          <img ref={imgRef} src={assetUrl(asset)} alt={layer.name} draggable={false} onLoad={markSettled} onError={markSettled} className="block h-full w-full max-w-none select-none" />
        )
      ) : (
        <MissingFile className="h-full w-full" />
      )}
      {selected && editing && <ScaleTurnHandles drag={drag} box={box} scale="size" turn="turn" />}
    </div>
  )
}
