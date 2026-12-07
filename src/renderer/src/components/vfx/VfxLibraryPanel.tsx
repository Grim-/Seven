import { useMemo, useState } from 'react'
import { Aperture, Copy, Grid, ImagePlus, Images, Plus, Sparkles, Trash2 } from 'lucide-react'
import { VFX_SPRITE_CATEGORIES, type VfxPrefab, type VfxSpriteCategory } from '@shared/vfx'
import { cn } from '../../lib/cn'
import { choosePictures } from '../../lib/importFiles'
import { useData } from '../../store/data'
import { TilePicker, type TilePickResult } from '../game/TilePicker'
import { AssetMedia } from '../pictures/AssetMedia'
import { generateImage } from '../pictures/GenerateImageModal'
import { Button, SearchBox, ShellTabs } from '../ui'
import { BUILTIN_VFX_SPRITES, VfxSpriteThumb, type VfxSpriteSelection } from './VfxSpritePicker'

type LibraryTab = 'prefabs' | 'sprites'

/**
 * Dual-tab Library Slate for VFX Studio:
 * - `Prefabs`: filterable vault & built-in VFX prefabs with New / Clone / Delete.
 * - `Sprites`: browsable Sprite Library (procedural GPU sprites, vault images, disk import, AI generate,
 *   and Map/World `TilePicker` tilesheet slicer) that applies straight to the active emitter!
 */
export function VfxLibraryPanel({
  prefabs,
  selectedId,
  draftBuiltin,
  hasTargetEmitter,
  onSelectPrefab,
  onNew,
  onDuplicate,
  onDelete,
  onApplySprite
}: {
  prefabs: readonly VfxPrefab[]
  selectedId: string
  draftBuiltin: boolean
  hasTargetEmitter: boolean
  onSelectPrefab: (p: VfxPrefab) => void
  onNew: () => void
  onDuplicate: () => void
  onDelete: () => void
  onApplySprite: (sel: VfxSpriteSelection) => void
}) {
  const [tab, setTab] = useState<LibraryTab>('prefabs')
  const [search, setSearch] = useState('')
  const [spriteSearch, setSpriteSearch] = useState('')
  const [spriteCat, setSpriteCat] = useState<'all' | VfxSpriteCategory>('all')
  const [tileOpen, setTileOpen] = useState(false)

  const filteredBuiltinSprites = useMemo(() => {
    const q = spriteSearch.trim().toLowerCase()
    return BUILTIN_VFX_SPRITES.filter((s) => {
      if (spriteCat !== 'all' && s.category !== spriteCat) return false
      if (q && !s.label.toLowerCase().includes(q) && !s.key.toLowerCase().includes(q)) return false
      return true
    })
  }, [spriteSearch, spriteCat])

  const assets = useData((s) => s.assets)
  const imageAssets = useMemo(() => {
    const q = spriteSearch.trim().toLowerCase()
    return assets
      .filter((a) => a.kind === 'image')
      .filter((a) => !q || a.name.toLowerCase().includes(q) || a.id.toLowerCase().includes(q))
      .slice(0, 60)
  }, [assets, spriteSearch])

  const filteredPrefabs = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return prefabs
    return prefabs.filter((p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
  }, [prefabs, search])

  const handleImportDisk = async () => {
    const [added] = await choosePictures(['image'], false, 'a VFX sprite')
    if (added?.id) onApplySprite({ customAssetId: added.id, customTileCrop: undefined })
  }

  const handleGenerate = async () => {
    const generated = await generateImage({ title: 'Generate VFX Particle Sprite' })
    if (generated?.id) onApplySprite({ customAssetId: generated.id, customTileCrop: undefined })
  }

  const handleTilePicked = (res: TilePickResult) => {
    onApplySprite({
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

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden font-ui text-[11px]">
      <ShellTabs<LibraryTab>
        value={tab}
        onChange={setTab}
        className="shrink-0 px-2 pt-1.5"
        options={[
          { value: 'prefabs', label: 'Prefabs', icon: <Sparkles />, count: prefabs.length },
          { value: 'sprites', label: 'Sprites', icon: <Images />, count: BUILTIN_VFX_SPRITES.length + imageAssets.length }
        ]}
      />

      {tab === 'prefabs' ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2 p-2">
          <SearchBox value={search} onChange={setSearch} placeholder="Filter prefabs…" />
          <div className="flex items-center gap-1">
            <Button size="sm" variant="primary" icon={<Plus />} onClick={onNew} className="flex-1">
              New
            </Button>
            <Button size="sm" variant="ghost" icon={<Copy />} onClick={onDuplicate} title="Clone current prefab" />
            {!draftBuiltin && (
              <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={onDelete} title="Delete prefab" />
            )}
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pr-0.5">
            {filteredPrefabs.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPrefab(p)}
                className={cn(
                  'flex items-center justify-between gap-1.5 border px-2 py-1.5 text-left font-ui text-[11px] cursor-pointer',
                  selectedId === p.id
                    ? 'border-accent bg-accent/15 font-semibold text-ink'
                    : 'border-transparent text-dim hover:border-line/45 hover:text-ink'
                )}
              >
                <span className="truncate">{p.name}</span>
                <span className="shrink-0 font-data text-[8.5px] uppercase text-faint">{p.category}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2 p-2">
          <SearchBox value={spriteSearch} onChange={setSpriteSearch} placeholder="Filter vault sprites…" />
          <div className="grid grid-cols-3 gap-1">
            <Button size="sm" variant="secondary" icon={<Grid className="text-accent" />} onClick={() => setTileOpen(true)}>
              Tilesheet
            </Button>
            <Button size="sm" variant="ghost" icon={<ImagePlus />} onClick={() => void handleImportDisk()}>
              Import
            </Button>
            <Button size="sm" variant="ghost" icon={<Aperture />} onClick={() => void handleGenerate()}>
              Generate
            </Button>
          </div>
          <span className="font-ui text-[10px] text-dim">
            {hasTargetEmitter
              ? 'Click any sprite below to assign it to the selected emitter.'
              : 'Click any sprite to assign it to the first particle emitter.'}
          </span>

          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-0.5">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="font-label text-[8.5px] caps-8 text-accent">
                  Built-in GPU Primitives ({filteredBuiltinSprites.length})
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setSpriteCat('all')}
                  className={cn(
                    'border px-1.5 py-0.5 text-[9.5px] cursor-pointer',
                    spriteCat === 'all'
                      ? 'border-accent bg-accent/15 font-semibold text-accent'
                      : 'border-line/45 tone-well-50 text-dim hover:text-ink'
                  )}
                >
                  All
                </button>
                {VFX_SPRITE_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSpriteCat(c.id)}
                    className={cn(
                      'border px-1.5 py-0.5 text-[9.5px] cursor-pointer',
                      spriteCat === c.id
                        ? 'border-accent bg-accent/15 font-semibold text-accent'
                        : 'border-line/45 tone-well-50 text-dim hover:text-ink'
                    )}
                  >
                    {c.label.split(' ')[0]}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1">
                {filteredBuiltinSprites.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    title={`Use ${s.label} (${s.key})`}
                    onClick={() => onApplySprite({ sprite: s.key, customAssetId: undefined, customTileCrop: undefined })}
                    className="flex flex-col items-center gap-0.5 border border-line/45 tone-well-60 p-1 hover:border-accent cursor-pointer"
                  >
                    <VfxSpriteThumb sprite={s.key} size={32} className="border-none bg-bg/80" />
                    <span className="w-full truncate text-center text-[9px] text-dim">{s.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {imageAssets.length > 0 && (
              <div className="flex flex-col gap-1">
                <span className="font-label text-[8.5px] caps-8 text-dim">Vault Images ({imageAssets.length})</span>
                <div className="grid grid-cols-4 gap-1">
                  {imageAssets.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      title={a.name}
                      onClick={() => onApplySprite({ customAssetId: a.id, customTileCrop: undefined })}
                      className="flex flex-col items-center gap-0.5 border border-line/45 tone-well-60 p-1 hover:border-accent cursor-pointer"
                    >
                      <div className="h-8 w-8 overflow-hidden bg-bg">
                        <AssetMedia id={a.id} className="h-full w-full object-contain" />
                      </div>
                      <span className="w-full truncate text-center text-[8.5px] text-dim">{a.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <TilePicker
            open={tileOpen}
            onClose={() => setTileOpen(false)}
            onPick={handleTilePicked}
          />
        </div>
      )}
    </div>
  )
}
