import { memo, useMemo, useRef, useState } from 'react'
import { Aperture, Grid, ImagePlus, Images, Sparkles, X } from 'lucide-react'
import {
  VFX_SPRITE_CATALOG,
  VFX_SPRITE_CATEGORIES,
  type VfxSpriteCrop,
  type VfxSpriteKey
} from '@shared/vfx'
import { cn } from '../../lib/cn'
import { choosePictures } from '../../lib/importFiles'
import { useExtensions } from '../../lib/useExtensions'
import { vfxSpriteRegistry } from '../../vfx/sprites/registry'
import { VfxTextureCache } from '../../vfx/VfxTextureCache'
import { pickPicture } from '../data/PicturePicker'
import { TilePicker, type TilePickResult } from '../game/TilePicker'
import { AssetMedia } from '../pictures/AssetMedia'
import { generateImage } from '../pictures/GenerateImageModal'
import { Button, Popover, SearchBox, VirtualGrid } from '../ui'

export const BUILTIN_VFX_SPRITES = VFX_SPRITE_CATALOG

export interface VfxSpriteSelection {
  sprite?: VfxSpriteKey
  customAssetId?: string
  customTileCrop?: VfxSpriteCrop
}

export function VfxSpriteThumb({
  sprite = 'soft_orb',
  customAssetId,
  customTileCrop,
  size = 36,
  className
}: {
  sprite?: VfxSpriteKey
  customAssetId?: string
  customTileCrop?: VfxSpriteCrop
  size?: number
  className?: string
}) {
  const proceduralUrl = useMemo(() => VfxTextureCache.getSpritePreviewUrl(sprite), [sprite])
  return (
    <div
      style={{ width: size, height: size }}
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden border border-line/60 bg-bg p-0.5',
        className
      )}
    >
      {customTileCrop?.previewDataUrl ? (
        <img
          src={customTileCrop.previewDataUrl}
          alt="Tile sprite"
          className="h-full w-full object-contain [image-rendering:pixelated]"
        />
      ) : customAssetId ? (
        <AssetMedia id={customAssetId} className="h-full w-full object-contain" />
      ) : (
        <img src={proceduralUrl} alt={sprite} className="h-full w-full object-contain" />
      )}
    </div>
  )
}

const SpritePickerCell = memo(function SpritePickerCell({
  spriteKey,
  label,
  selected,
  onPick
}: {
  spriteKey: VfxSpriteKey
  label: string
  selected: boolean
  onPick: (key: VfxSpriteKey) => void
}) {
  return (
    <button
      type="button"
      title={`${label} (${spriteKey})`}
      onClick={() => onPick(spriteKey)}
      className={cn(
        'flex w-full flex-col items-center gap-1 border p-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent',
        selected
          ? 'border-accent bg-accent/18 text-accent'
          : 'border-line/45 tone-well-60 text-dim hover:border-accent/60 hover:text-ink'
      )}
    >
      <VfxSpriteThumb sprite={spriteKey} size={34} className="border-none bg-bg/80" />
      <span className="w-full truncate text-center font-ui text-[9px] font-semibold">{label}</span>
    </button>
  )
})

function VfxSpritePopoverGrid({
  sprites,
  activeSprite,
  hasCustom,
  onPick
}: {
  sprites: readonly { key: VfxSpriteKey; label: string; category: string }[]
  activeSprite: VfxSpriteKey
  hasCustom: boolean
  onPick: (key: VfxSpriteKey) => void
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  return (
    <div ref={scrollRef} className="max-h-[248px] overflow-y-auto pr-0.5">
      <VirtualGrid
        count={sprites.length}
        scroller={scrollRef}
        cellMin={64}
        gap={6}
        estimateRow={62}
        measure={false}
        keyOf={(i) => sprites[i].key}
      >
        {(i) => {
          const item = sprites[i]
          return (
            <SpritePickerCell
              spriteKey={item.key}
              label={item.label}
              selected={!hasCustom && activeSprite === item.key}
              onPick={onPick}
            />
          )
        }}
      </VirtualGrid>
    </div>
  )
}

/**
 * Visual Sprite Picker for VFX Particle Emitters (ZERO basic dropdowns!).
 * Shows live sprite thumbnails and reuses Seven's native PicturePicker, Disk Importer,
 * AI Image Generator, and Map/World `TilePicker` tilesheet slicer.
 */
export function VfxSpritePicker({
  sprite = 'soft_orb',
  customAssetId,
  customTileCrop,
  onChange
}: {
  sprite?: VfxSpriteKey
  customAssetId?: string
  customTileCrop?: VfxSpriteCrop
  onChange: (next: VfxSpriteSelection) => void
}) {
  const [tileOpen, setTileOpen] = useState(false)
  const [cat, setCat] = useState<string>('all')
  const [query, setQuery] = useState('')
  const registeredSprites = useExtensions(vfxSpriteRegistry)

  const allSprites = useMemo(
    () =>
      registeredSprites.length > 0
        ? registeredSprites.map((s) => ({ key: s.id as VfxSpriteKey, label: s.label, category: s.category }))
        : BUILTIN_VFX_SPRITES.map((s) => ({ key: s.key as VfxSpriteKey, label: s.label, category: s.category })),
    [registeredSprites]
  )

  const visibleSprites = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allSprites.filter((item) => {
      if (cat !== 'all' && item.category !== cat) return false
      if (q && !item.label.toLowerCase().includes(q) && !item.key.toLowerCase().includes(q)) return false
      return true
    })
  }, [cat, query])

  const activeLabel = customTileCrop
    ? `Tilesheet (${customTileCrop.col},${customTileCrop.row} · ${customTileCrop.tileW}×${customTileCrop.tileH})`
    : customAssetId
      ? `Vault Image`
      : BUILTIN_VFX_SPRITES.find((s) => s.key === sprite)?.label ?? 'Soft Orb'

  const handlePickVault = async () => {
    const res = await pickPicture(customAssetId ?? null, { what: 'a particle sprite' })
    if (res?.id) {
      onChange({ sprite, customAssetId: res.id, customTileCrop: undefined })
    }
  }

  const handlePickDisk = async () => {
    const [added] = await choosePictures(['image'], false, 'a particle sprite')
    if (added?.id) {
      onChange({ sprite, customAssetId: added.id, customTileCrop: undefined })
    }
  }

  const handleGenerate = async () => {
    const generated = await generateImage({
      title: 'Generate VFX Particle Sprite',
      sourceAssetId: customAssetId || undefined
    })
    if (generated?.id) {
      onChange({ sprite, customAssetId: generated.id, customTileCrop: undefined })
    }
  }

  const handleTilePicked = (res: TilePickResult) => {
    onChange({
      sprite,
      customAssetId: undefined,
      customTileCrop: {
        assetId: res.assetId,
        col: res.col,
        row: res.row,
        tileW: res.tileW,
        tileH: res.tileH,
        previewDataUrl: res.croppedDataUrl
      }
    })
  }

  const hasCustom = Boolean(customAssetId || customTileCrop)

  return (
    <div className="flex items-center gap-2">
      <Popover
        side="bottom"
        align="start"
        className="w-[380px] p-2.5"
        trigger={
          <span
            title="Choose particle sprite, image, or tilesheet tile"
            className="flex flex-1 items-center gap-2 border border-line/60 tone-well-70 px-1.5 py-1 hover:border-accent cursor-pointer"
          >
            <VfxSpriteThumb
              sprite={sprite}
              customAssetId={customAssetId}
              customTileCrop={customTileCrop}
              size={30}
            />
            <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
              <span className="truncate font-ui text-[11px] font-semibold text-ink">{activeLabel}</span>
              <span className="font-label text-[8.5px] caps-8 text-faint">Click to browse sprites & tilesheets</span>
            </span>
          </span>
        }
      >
        {(close) => (
          <div className="flex flex-col gap-2.5 font-ui text-[11px]">
            <div className="flex items-center justify-between border-b border-line/40 pb-1">
              <span className="inline-flex items-center gap-1 font-label text-[9.5px] font-bold caps-10 text-accent">
                <Sparkles className="h-3 w-3" />
                GPU Primitives ({BUILTIN_VFX_SPRITES.length})
              </span>
              {hasCustom && (
                <button
                  type="button"
                  onClick={() => onChange({ sprite, customAssetId: undefined, customTileCrop: undefined })}
                  className="inline-flex items-center gap-0.5 text-[10px] text-dim hover:text-alert cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  Clear custom
                </button>
              )}
            </div>

            <SearchBox value={query} onChange={setQuery} placeholder="Filter gradients, shapes, spells…" />

            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setCat('all')}
                className={cn(
                  'border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer',
                  cat === 'all'
                    ? 'border-accent bg-accent/18 text-accent'
                    : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                )}
              >
                All
              </button>
              {VFX_SPRITE_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCat(c.id)}
                  className={cn(
                    'border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer',
                    cat === c.id
                      ? 'border-accent bg-accent/18 text-accent'
                      : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <VfxSpritePopoverGrid
              sprites={visibleSprites}
              activeSprite={sprite}
              hasCustom={hasCustom}
              onPick={(key) => {
                onChange({ sprite: key, customAssetId: undefined, customTileCrop: undefined })
                close()
              }}
            />

            <div className="flex flex-col gap-1.5 border-t border-line/40 pt-2">
              <span className="font-label text-[9px] caps-8 text-dim">Custom Image / Tilesheet Source</span>
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Images className="h-3.5 w-3.5" />}
                  onClick={() => {
                    close()
                    void handlePickVault()
                  }}
                >
                  Vault Image…
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Grid className="h-3.5 w-3.5 text-accent" />}
                  onClick={() => {
                    close()
                    setTileOpen(true)
                  }}
                >
                  From Tilesheet…
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<ImagePlus className="h-3.5 w-3.5" />}
                  onClick={() => {
                    close()
                    void handlePickDisk()
                  }}
                >
                  Import Disk…
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Aperture className="h-3.5 w-3.5" />}
                  onClick={() => {
                    close()
                    void handleGenerate()
                  }}
                >
                  Generate…
                </Button>
              </div>
            </div>
          </div>
        )}
      </Popover>

      <Button
        size="sm"
        variant="secondary"
        icon={<Grid className="h-3.5 w-3.5 text-accent" />}
        title="Pick a sprite directly from a Tilesheet / Tilemap"
        onClick={() => setTileOpen(true)}
      />

      <TilePicker
        open={tileOpen}
        onClose={() => setTileOpen(false)}
        onPick={handleTilePicked}
        initialAssetId={customTileCrop?.assetId ?? ''}
        initialTileW={customTileCrop?.tileW ?? 32}
        initialTileH={customTileCrop?.tileH ?? 32}
      />
    </div>
  )
}
