import { findSpriteSlice, parseSpriteRef } from '@shared/spriteAtlas'
import { MissingFile } from '../../pictures/MissingFile'
import { SpriteSliceCanvas } from '../../pictures/AssetMedia'
import { useRef, type MouseEvent } from 'react'
import type { LayerBase, PictureLayer } from '@shared/maps'
import { assetUrl, useAsset } from '../../../store/data'
import { cn } from '../../../lib/cn'
import { useViewZoom } from '../../space/viewZoom'
import { useSpaceDrag, type SpaceDrag } from '../../space/useSpaceDrag'
import type { PicturePatch } from '../mapObjects'
import { scaleBy, turnTo } from '@shared/boxEdit'
import { ScaleTurnHandles } from '../../space/ScaleTurnHandles'

const MIN_SCALE = 0.01

type Mode = 'move' | 'size' | 'turn'
type Picture = LayerBase & PictureLayer

function patchOf(layer: Picture, d: SpaceDrag<Mode>, zoom: number): PicturePatch {
  if (d.mode === 'move') return { offset: { x: Math.round(layer.offset.x + d.delta.x / zoom), y: Math.round(layer.offset.y + d.delta.y / zoom) } }
  if (d.mode === 'turn') return { rotation: turnTo(d.center, d.pointer, d.shift) }
  return { scale: Math.max(MIN_SCALE, Math.round(scaleBy(layer.size, layer.scale, layer.rotation, d.delta, { unitsPerPx: 1 / zoom, min: MIN_SCALE }) * 100) / 100) }
}

interface Props {
  layer: Picture
  editing: boolean
  selected: boolean
  hit: boolean
  onChange?: (patch: PicturePatch) => void
  onPress?: (e: MouseEvent) => void
  onClick?: (e: MouseEvent) => void
  onMenu?: (e: MouseEvent) => void
}

export function PictureBox({ layer, editing, selected, hit, onChange, onPress, onClick, onMenu }: Props) {
  const hasImage = Boolean(layer.image.trim())
  const isDataUri = layer.image.startsWith('data:')
  const { spriteId } = isDataUri || !hasImage ? { spriteId: null } : parseSpriteRef(layer.image)
  const asset = useAsset(isDataUri || !hasImage ? '' : layer.image, `The map layer ${layer.name}`)
  const slice = hasImage && !isDataUri && spriteId && asset?.kind === 'image' ? findSpriteSlice(asset.atlas, spriteId) : null
  const zoom = useViewZoom()
  const box = useRef<HTMLDivElement>(null)
  const drag = useSpaceDrag<Mode>(
    editing,
    (d) => onChange?.(patchOf(layer, d, zoom)),
    (e, mode) => mode === 'move' && onPress?.(e)
  )
  if (hasImage && !isDataUri && asset === undefined) return null
  const shown = { ...layer, ...(drag.live ? patchOf(layer, drag.live, zoom) : {}) }
  const offset = { x: shown.offset.x - layer.offset.x, y: shown.offset.y - layer.offset.y }
  const origin = slice ? `${slice.pivot.x * 100}% ${slice.pivot.y * 100}%` : 'center'
  return (
    <div
      ref={box}
      data-hit={hit || undefined}
      title={hit ? layer.name : undefined}
      onPointerDown={drag.begin('move', box)}
      onPointerMove={drag.move}
      onPointerUp={drag.end}
      onClick={onClick}
      onContextMenu={onMenu}
      style={{ width: shown.size.w * shown.scale, height: shown.size.h * shown.scale, transform: `translate(${offset.x}px, ${offset.y}px) rotate(${shown.rotation}deg)${shown.flip ? " scaleX(-1)" : ""}`, transformOrigin: origin }}
      className={cn('relative', hit ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none', editing && 'cursor-move', selected && 'outline-dashed outline-1 outline-secondary-ink')}
    >
      {!hasImage ? (
        <div className="flex h-full w-full items-center justify-center border border-dashed border-accent/60 tone-well-70 px-1 text-center font-ui text-[9px] font-semibold text-ink">
          <span className="truncate">{layer.name}</span>
        </div>
      ) : isDataUri ? (
        <img src={layer.image} alt={layer.name} draggable={false} className="block h-full w-full max-w-none select-none" />
      ) : asset ? (
        spriteId ? (
          slice ? (
            <SpriteSliceCanvas asset={asset} slice={slice} bleedInset={asset.atlas?.bleedInset ?? 0} className="block h-full w-full max-w-none select-none" />
          ) : (
            <MissingFile label="Missing sprite" className="h-full w-full" />
          )
        ) : (
          <img src={assetUrl(asset)} alt={layer.name} draggable={false} className="block h-full w-full max-w-none select-none" />
        )
      ) : (
        <MissingFile className="h-full w-full" />
      )}
      {selected && editing && <ScaleTurnHandles drag={drag} box={box} scale="size" turn="turn" />}
    </div>
  )
}
