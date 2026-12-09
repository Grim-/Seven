import { memo, useEffect, useMemo, useState } from 'react'
import {
  Aperture,
  Check,
  Copy,
  Filter,
  Folder,
  Grid,
  ImagePlus,
  Images,
  RotateCcw,
  Sparkles,
  Trash2
} from 'lucide-react'
import { FOLDER_TYPE } from '@shared/ids'
import type { AssetMeta } from '@shared/types'
import { VFX_SPRITE_CATEGORIES } from '@shared/vfx'
import { cn } from '../lib/cn'
import { choosePictures } from '../lib/importFiles'
import { engine } from '../lib/ipc'
import { failed } from '../lib/notify'
import { useViewPlace } from '../lib/viewPlace'
import { openDataStudio } from '../lib/openDataStudio'
import { assetUrl, useData } from '../store/data'
import { toast } from '../store/toasts'
import { TilePicker, type TilePickResult } from '../components/game/TilePicker'
import { generateImage } from '../components/pictures/GenerateImageModal'
import {
  BrowsePick,
  Button,
  ListPane,
  ListToggle,
  MainPane,
  SearchBox,
  Segmented,
  Split,
  Toggle,
  type BrowseOption
} from '../components/ui'
import { LockedState, useLocked } from '../components/vault/Vault'
import { BUILTIN_VFX_SPRITES, VfxSpriteThumb } from '../components/vfx/VfxSpritePicker'

type SourceFilter = 'all' | 'builtin' | 'vault' | 'slices'
type FormatFilter = 'all' | 'png' | 'webp' | 'jpg' | 'gif' | 'svg'
type OriginFilter = 'all' | 'user' | 'agent'
type SortMode = 'newest' | 'name' | 'smallest' | 'largest'
type ThumbSize = 'sm' | 'md' | 'lg'

const PAGE_SIZE = 60

const THUMB_PX: Record<ThumbSize, { cell: number; img: number }> = {
  sm: { cell: 76, img: 48 },
  md: { cell: 96, img: 64 },
  lg: { cell: 128, img: 92 }
}

interface SelectedSprite {
  kind: 'builtin' | 'vault' | 'tile'
  id: string
  label: string
  meta?: string
  asset?: AssetMeta
  tile?: TilePickResult
}

function assetFormat(a: AssetMeta): FormatFilter {
  const mime = (a.mime || '').toLowerCase()
  const name = (a.name || '').toLowerCase()
  if (mime.includes('svg') || name.endsWith('.svg')) return 'svg'
  if (mime.includes('png') || name.endsWith('.png')) return 'png'
  if (mime.includes('webp') || name.endsWith('.webp')) return 'webp'
  if (mime.includes('gif') || name.endsWith('.gif')) return 'gif'
  if (mime.includes('jpeg') || mime.includes('jpg') || name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'jpg'
  return 'all'
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

const VaultSpriteTile = memo(function VaultSpriteTile({
  asset,
  active,
  cellPx,
  imgPx,
  renderSvgPreview,
  onSelect,
  onCopy
}: {
  asset: AssetMeta
  active: boolean
  cellPx: number
  imgPx: number
  renderSvgPreview: boolean
  onSelect: (a: AssetMeta) => void
  onCopy: (id: string) => void
}) {
  const fmt = assetFormat(asset)
  const isSvg = fmt === 'svg'
  const url = assetUrl(asset)

  return (
    <button
      type="button"
      onClick={() => onSelect(asset)}
      onDoubleClick={() => onCopy(asset.id)}
      title={`${asset.name} (${fmt === 'all' ? asset.mime : fmt.toUpperCase()} · ${formatBytes(asset.size)}) — double-click to copy ID`}
      style={{
        width: cellPx,
        height: cellPx + 14,
        contentVisibility: 'auto',
        containIntrinsicSize: `${cellPx}px ${cellPx + 14}px`
      }}
      className={cn(
        'relative flex flex-col items-center justify-between border p-1.5 transition-colors cursor-pointer',
        active
          ? 'border-accent bg-accent/15 ring-1 ring-accent/40'
          : 'border-line/45 tone-well-60 hover:border-accent/60'
      )}
    >
      <div
        style={{ width: imgPx, height: imgPx }}
        className="flex shrink-0 items-center justify-center overflow-hidden bg-bg"
      >
        {isSvg && !renderSvgPreview ? (
          <span className="font-data text-[10px] font-bold uppercase text-dim">SVG</span>
        ) : (
          <img
            src={url}
            alt={asset.name}
            loading="lazy"
            decoding="async"
            draggable={false}
            className="h-full w-full object-contain"
          />
        )}
      </div>
      <span className="w-full truncate text-center font-ui text-[9.5px] text-ink">{asset.name}</span>
      {isSvg && (
        <span className="pointer-events-none absolute right-1 top-1 border border-line/60 tone-panel-90 px-1 font-data text-[7.5px] font-bold uppercase text-tint-cyan">
          SVG
        </span>
      )}
    </button>
  )
})

export function SpriteLibraryPage() {
  const locked = useLocked()
  const assets = useData((s) => s.assets)
  const pages = useData((s) => s.pages)
  const refreshData = useData((s) => s.refresh)
  const [sideOpen, setSideOpen] = useViewPlace('spriteLibrary.sideOpen', true)
  const [sideWidth, setSideWidth] = useViewPlace('spriteLibrary.sideWidth', 276)

  const [source, setSource] = useState<SourceFilter>('all')
  const [format, setFormat] = useState<FormatFilter>('all')
  const [origin, setOrigin] = useState<OriginFilter>('all')
  const [folderId, setFolderId] = useState<string | null>(null)
  const [hideSvgs, setHideSvgs] = useState(false)
  const [renderSvgThumbs, setRenderSvgThumbs] = useState(true)
  const [sort, setSort] = useState<SortMode>('newest')
  const [thumbSize, setThumbSize] = useState<ThumbSize>('md')
  const [search, setSearch] = useState('')
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE)

  const [tileOpen, setTileOpen] = useState(false)
  const [slicedTiles, setSlicedTiles] = useState<TilePickResult[]>([])
  const [selected, setSelected] = useState<SelectedSprite | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  useEffect(() => {
    if (!locked) void refreshData()
  }, [locked, refreshData])

  // Reset pagination whenever filters/search/sort change so UI stays instant.
  useEffect(() => {
    setVisibleLimit(PAGE_SIZE)
  }, [source, format, origin, folderId, hideSvgs, sort, search])

  const allImages = useMemo(() => assets.filter((a) => a.kind === 'image'), [assets])

  const folderOptions = useMemo<BrowseOption[]>(() => {
    const counts = new Map<string, number>()
    for (const a of allImages) {
      const key = a.parent || '__root__'
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    const opts: BrowseOption[] = []
    if (counts.has('__root__')) {
      opts.push({
        value: '__root__',
        label: 'Unfiled / Root',
        group: 'Folders',
        note: `${counts.get('__root__')} images`,
        leading: <Folder className="h-3.5 w-3.5 text-dim" />
      })
    }
    for (const p of pages) {
      if (p.type !== FOLDER_TYPE) continue
      const c = counts.get(p.id) ?? 0
      if (c === 0) continue
      opts.push({
        value: p.id,
        label: p.title,
        group: 'Folders',
        note: `${c} image${c === 1 ? '' : 's'}`,
        leading: <Folder className="h-3.5 w-3.5 text-accent" />
      })
    }
    return opts
  }, [allImages, pages])

  const formatCounts = useMemo(() => {
    const c = { all: allImages.length, png: 0, webp: 0, jpg: 0, gif: 0, svg: 0 }
    for (const a of allImages) {
      const f = assetFormat(a)
      if (f !== 'all') c[f]++
    }
    return c
  }, [allImages])

  const q = search.trim().toLowerCase()

  const filteredBuiltin = useMemo(
    () =>
      BUILTIN_VFX_SPRITES.filter(
        (s) => !q || s.label.toLowerCase().includes(q) || s.key.toLowerCase().includes(q)
      ),
    [q]
  )

  const filteredVaultImages = useMemo(() => {
    const out = allImages.filter((a) => {
      const fmt = assetFormat(a)
      if (hideSvgs && fmt === 'svg') return false
      if (format !== 'all' && fmt !== format) return false
      if (origin === 'agent' && !a.source?.tool && !a.source?.sessionId) return false
      if (origin === 'user' && (a.source?.tool || a.source?.sessionId)) return false
      if (folderId === '__root__' && a.parent) return false
      if (folderId && folderId !== '__root__' && a.parent !== folderId) return false
      if (q) {
        const hay = `${a.name} ${a.id} ${a.description ?? ''} ${a.source?.tool ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    if (sort === 'name') out.sort((a, b) => a.name.localeCompare(b.name))
    else if (sort === 'smallest') out.sort((a, b) => (a.size || 0) - (b.size || 0))
    else if (sort === 'largest') out.sort((a, b) => (b.size || 0) - (a.size || 0))
    else out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))

    return out
  }, [allImages, hideSvgs, format, origin, folderId, q, sort])

  const visibleVaultImages = useMemo(
    () => filteredVaultImages.slice(0, visibleLimit),
    [filteredVaultImages, visibleLimit]
  )
  const remainingCount = Math.max(0, filteredVaultImages.length - visibleVaultImages.length)

  const hasActiveFilters = Boolean(
    search.trim() || source !== 'all' || format !== 'all' || origin !== 'all' || folderId || hideSvgs
  )

  const resetFilters = () => {
    setSource('all')
    setFormat('all')
    setOrigin('all')
    setFolderId(null)
    setHideSvgs(false)
    setSearch('')
  }

  const copyId = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedId(value)
      toast.info(`Copied ${value}`)
      window.setTimeout(() => setCopiedId((cur) => (cur === value ? null : cur)), 1500)
    } catch {
      toast.error('Could not copy to clipboard')
    }
  }

  const handleImportDisk = async () => {
    const added = await choosePictures(['image'], true, 'sprites')
    if (added.length) {
      void refreshData()
      const first = added[0]
      setSelected({ kind: 'vault', id: first.id, label: first.name, meta: 'Vault Image', asset: first })
    }
  }

  const handleGenerate = async () => {
    const generated = await generateImage({ title: 'Generate Sprite / Particle Texture' })
    if (generated?.id) {
      void refreshData()
      setSelected({ kind: 'vault', id: generated.id, label: generated.name, meta: 'AI Generated Sprite', asset: generated })
    }
  }

  const handleTilePicked = (res: TilePickResult) => {
    setSlicedTiles((prev) => [res, ...prev.filter((t) => !(t.assetId === res.assetId && t.col === res.col && t.row === res.row))])
    setSelected({
      kind: 'tile',
      id: `${res.assetId}:${res.col},${res.row}`,
      label: `Tile (${res.col}, ${res.row})`,
      meta: `${res.tileW}×${res.tileH}px · ${res.assetId}`,
      tile: res
    })
  }

  if (locked) {
    return (
      <div className="h-full p-3">
        <LockedState what="Sprite Library" />
      </div>
    )
  }

  const showBuiltin = source === 'all' || source === 'builtin'
  const showVault = source === 'all' || source === 'vault'
  const showSlices = (source === 'all' || source === 'slices') && slicedTiles.length > 0
  const { cell: cellPx, img: imgPx } = THUMB_PX[thumbSize]

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-bg text-ink">
      {/* Top Action Header */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/60 tone-panel-90 px-3 py-2">
        <div className="flex items-center gap-2">
          <ListToggle
            open={sideOpen}
            onToggle={() => setSideOpen(!sideOpen)}
            what="sprite filters"
          />
          <Images className="h-4 w-4 text-accent" />
          <span className="font-display text-[13px] font-bold text-ink">Sprite Library</span>
          <span className="font-data text-[10px] text-dim">
            {filteredVaultImages.length} / {allImages.length} vault · {filteredBuiltin.length} GPU
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="secondary" icon={<Grid className="text-accent" />} onClick={() => setTileOpen(true)}>
            Slice Tilesheet
          </Button>
          <Button size="sm" variant="secondary" icon={<ImagePlus />} onClick={() => void handleImportDisk()}>
            Import
          </Button>
          <Button size="sm" variant="secondary" icon={<Aperture />} onClick={() => void handleGenerate()}>
            AI Generate
          </Button>
          <Button size="sm" variant="primary" icon={<Sparkles />} onClick={() => openDataStudio('vfx')}>
            VFX Studio
          </Button>
        </div>
      </header>

      {/* Split Workspace: Collapsible Filter Sidepanel + Windowed Sprite Grid */}
      <Split className="min-h-0 flex-1">
        <ListPane
          id="sprite-library-filters"
          open={sideOpen}
          width={sideWidth}
          min={220}
          max={380}
          reset={276}
          onWidth={setSideWidth}
          onClose={() => setSideOpen(false)}
        >
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-r border-line/50 tone-panel-85 font-ui text-[11px]">
            <div className="flex items-center justify-between border-b border-line/40 px-3 py-2">
              <span className="inline-flex items-center gap-1.5 font-label text-[9.5px] font-bold caps-12 text-accent">
                <Filter className="h-3 w-3" />
                Filters &amp; Inspector
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-[10px] text-dim hover:text-accent cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              )}
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
              <SearchBox value={search} onChange={setSearch} placeholder="Search name, ID, description…" />

              <div className="flex flex-col gap-1">
                <span className="font-label text-[9px] caps-10 text-dim">Library Source</span>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'all', label: 'All', count: filteredBuiltin.length + filteredVaultImages.length },
                      { id: 'builtin', label: 'GPU Built-in', count: filteredBuiltin.length },
                      { id: 'vault', label: 'Vault Assets', count: filteredVaultImages.length },
                      { id: 'slices', label: 'Tile Slices', count: slicedTiles.length }
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSource(item.id)}
                      className={cn(
                        'flex items-center justify-between border px-2 py-1 text-[10.5px] cursor-pointer',
                        source === item.id
                          ? 'border-accent bg-accent/15 font-semibold text-accent'
                          : 'border-line/45 tone-well-50 text-dim hover:text-ink'
                      )}
                    >
                      <span className="truncate">{item.label}</span>
                      <span className="font-data text-[9.5px] opacity-80">{item.count}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-[9px] caps-10 text-dim">File Format</span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'all', label: 'All', count: formatCounts.all },
                      { id: 'png', label: 'PNG', count: formatCounts.png },
                      { id: 'webp', label: 'WebP', count: formatCounts.webp },
                      { id: 'jpg', label: 'JPG', count: formatCounts.jpg },
                      { id: 'gif', label: 'GIF', count: formatCounts.gif },
                      { id: 'svg', label: 'SVG', count: formatCounts.svg }
                    ] as const
                  ).map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => {
                        setFormat(fmt.id)
                        if (fmt.id === 'svg') setHideSvgs(false)
                      }}
                      className={cn(
                        'flex items-center justify-between border px-1.5 py-1 text-[10px] cursor-pointer',
                        format === fmt.id
                          ? 'border-accent bg-accent/15 font-semibold text-accent'
                          : 'border-line/45 tone-well-50 text-dim hover:text-ink'
                      )}
                    >
                      <span>{fmt.label}</span>
                      <span className="font-data text-[9px] opacity-75">{fmt.count}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-1 flex flex-col gap-1.5 border border-line/35 tone-well-40 p-2">
                  <Toggle
                    checked={hideSvgs}
                    onChange={(v) => {
                      setHideSvgs(v)
                      if (v && format === 'svg') setFormat('all')
                    }}
                    label={`Hide SVGs (${formatCounts.svg})`}
                  />
                  {!hideSvgs && formatCounts.svg > 0 && (
                    <Toggle
                      checked={renderSvgThumbs}
                      onChange={setRenderSvgThumbs}
                      label="Render SVG thumbnails"
                    />
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-[9px] caps-10 text-dim">Origin</span>
                <Segmented
                  value={origin}
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'user', label: 'Imported' },
                    { value: 'agent', label: 'Agent / AI' }
                  ]}
                  onChange={(v) => setOrigin(v as OriginFilter)}
                />
              </div>

              {folderOptions.length > 0 && (
                <div className="flex flex-col gap-1">
                  <span className="font-label text-[9px] caps-10 text-dim">Folder</span>
                  <BrowsePick
                    value={folderId}
                    options={folderOptions}
                    placeholder="All folders"
                    clearable={Boolean(folderId)}
                    onChange={setFolderId}
                    popoverClassName="w-[min(22rem,90vw)] p-2"
                  />
                </div>
              )}

              <div className="flex flex-col gap-1">
                <span className="font-label text-[9px] caps-10 text-dim">Sort By</span>
                <Segmented
                  value={sort}
                  options={[
                    { value: 'newest', label: 'Newest' },
                    { value: 'name', label: 'Name' },
                    { value: 'smallest', label: 'Small' },
                    { value: 'largest', label: 'Large' }
                  ]}
                  onChange={(v) => setSort(v as SortMode)}
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-[9px] caps-10 text-dim">Tile Size</span>
                <Segmented
                  value={thumbSize}
                  options={[
                    { value: 'sm', label: 'Compact' },
                    { value: 'md', label: 'Medium' },
                    { value: 'lg', label: 'Large' }
                  ]}
                  onChange={(v) => setThumbSize(v as ThumbSize)}
                />
              </div>
            </div>

            {/* Selected Sprite Quick Inspector */}
            {selected && (
              <div className="flex shrink-0 flex-col gap-2 border-t border-line/55 tone-panel-95 p-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden border border-line/60 bg-bg p-1">
                    {selected.kind === 'builtin' ? (
                      <VfxSpriteThumb sprite={selected.id as (typeof BUILTIN_VFX_SPRITES)[number]['key']} size={48} className="border-none" />
                    ) : selected.kind === 'tile' && selected.tile ? (
                      <img src={selected.tile.croppedDataUrl} alt={selected.label} className="h-full w-full object-contain [image-rendering:pixelated]" />
                    ) : selected.asset ? (
                      <img src={assetUrl(selected.asset)} alt={selected.label} className="h-full w-full object-contain" />
                    ) : null}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate font-display text-[12px] font-bold text-ink">{selected.label}</span>
                    <span className="truncate font-data text-[9.5px] text-dim">{selected.id}</span>
                    <span className="font-ui text-[10px] text-faint">
                      {selected.asset
                        ? `${assetFormat(selected.asset).toUpperCase()} · ${formatBytes(selected.asset.size)}${selected.asset.source?.tool ? ` · ${selected.asset.source.tool}` : ''}`
                        : selected.meta}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={copiedId === selected.id ? <Check className="text-ok" /> : <Copy />}
                    onClick={() => void copyId(selected.id)}
                    className="flex-1"
                  >
                    Copy ID
                  </Button>
                  {selected.kind === 'vault' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Trash2 className="text-alert" />}
                      title="Delete image from vault"
                      onClick={() => {
                        void engine('data.assets.delete', { id: selected.id })
                          .then(() => {
                            setSelected(null)
                            void refreshData()
                            toast.info('Removed image from vault')
                          })
                          .catch(failed('Could not remove image'))
                      }}
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        </ListPane>

        <MainPane id="sprite-library-grid">
          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
            {showSlices && (
              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label text-[10px] font-bold caps-12 text-accent">
                    Recent Tilesheet Slices ({slicedTiles.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSlicedTiles([])}
                    className="font-ui text-[10.5px] text-dim hover:text-ink cursor-pointer"
                  >
                    Clear tray
                  </button>
                </div>
                <div
                  className="grid gap-2"
                  style={{ gridTemplateColumns: `repeat(auto-fill, ${cellPx}px)` }}
                >
                  {slicedTiles.map((t) => {
                    const key = `${t.assetId}:${t.col},${t.row}`
                    const active = selected?.id === key
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          setSelected({
                            kind: 'tile',
                            id: key,
                            label: `Tile (${t.col}, ${t.row})`,
                            meta: `${t.tileW}×${t.tileH}px`,
                            tile: t
                          })
                        }
                        style={{ width: cellPx, height: cellPx + 14 }}
                        className={cn(
                          'flex flex-col items-center justify-between border p-1.5 transition-colors cursor-pointer',
                          active
                            ? 'border-accent bg-accent/15 ring-1 ring-accent/40'
                            : 'border-line/50 tone-well-60 hover:border-accent/60'
                        )}
                      >
                        <div style={{ width: imgPx, height: imgPx }} className="flex items-center justify-center overflow-hidden bg-bg">
                          <img
                            src={t.croppedDataUrl}
                            alt={`Tile ${t.col},${t.row}`}
                            className="h-full w-full object-contain [image-rendering:pixelated]"
                          />
                        </div>
                        <span className="w-full truncate text-center font-data text-[9px] text-dim">
                          {t.col},{t.row} ({t.tileW}×{t.tileH})
                        </span>
                      </button>
                    )
                  })}
                </div>
              </section>
            )}

            {showBuiltin && (
              <section className="flex flex-col gap-3">
                <span className="font-label text-[10px] font-bold caps-12 text-accent">
                  Built-in Procedural GPU Primitives ({filteredBuiltin.length})
                </span>
                {VFX_SPRITE_CATEGORIES.map((cat) => {
                  const items = filteredBuiltin.filter((s) => s.category === cat.id)
                  if (!items.length) return null
                  return (
                    <div key={cat.id} className="flex flex-col gap-1.5">
                      <span className="font-label text-[9px] caps-10 text-dim">
                        {cat.label} ({items.length})
                      </span>
                      <div
                        className="grid gap-2"
                        style={{ gridTemplateColumns: `repeat(auto-fill, ${cellPx}px)` }}
                      >
                        {items.map((s) => {
                          const active = selected?.kind === 'builtin' && selected.id === s.key
                          return (
                            <button
                              key={s.key}
                              type="button"
                              onClick={() =>
                                setSelected({
                                  kind: 'builtin',
                                  id: s.key,
                                  label: s.label,
                                  meta: `GPU Primitive · ${cat.label}`
                                })
                              }
                              onDoubleClick={() => void copyId(s.key)}
                              title={`${s.label} (${s.key}) — double-click to copy key`}
                              style={{ width: cellPx, height: cellPx + 14 }}
                              className={cn(
                                'flex flex-col items-center justify-between border p-1.5 transition-colors cursor-pointer',
                                active
                                  ? 'border-accent bg-accent/15 ring-1 ring-accent/40'
                                  : 'border-line/50 tone-well-60 hover:border-accent/60'
                              )}
                            >
                              <VfxSpriteThumb sprite={s.key} size={imgPx} className="border-none bg-bg/90" />
                              <span className="w-full truncate text-center font-ui text-[10px] text-ink">{s.label}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </section>
            )}

            {showVault && (
              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-[10px] font-bold caps-12 text-dim">
                    Vault Images &amp; Custom Sprites ({visibleVaultImages.length} shown of {filteredVaultImages.length})
                  </span>
                </div>
                {filteredVaultImages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 border border-dashed border-line/50 tone-well-40 px-4 py-8 text-center">
                    <Images className="h-6 w-6 text-faint" />
                    <p className="font-ui text-[11.5px] text-dim">
                      {hasActiveFilters
                        ? 'No sprites match the active filters.'
                        : 'No images imported yet. Import PNG/WebP sprites, slice a tilesheet, or generate one with AI.'}
                    </p>
                    <div className="flex items-center gap-1.5">
                      {hasActiveFilters && (
                        <Button size="sm" variant="secondary" icon={<RotateCcw />} onClick={resetFilters}>
                          Reset Filters
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" icon={<ImagePlus />} onClick={() => void handleImportDisk()}>
                        Import Images
                      </Button>
                      <Button size="sm" variant="secondary" icon={<Aperture />} onClick={() => void handleGenerate()}>
                        AI Generate
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div
                      className="grid gap-2"
                      style={{ gridTemplateColumns: `repeat(auto-fill, ${cellPx}px)` }}
                    >
                      {visibleVaultImages.map((a) => (
                        <VaultSpriteTile
                          key={a.id}
                          asset={a}
                          active={selected?.kind === 'vault' && selected.id === a.id}
                          cellPx={cellPx}
                          imgPx={imgPx}
                          renderSvgPreview={renderSvgThumbs}
                          onSelect={(asset) =>
                            setSelected({ kind: 'vault', id: asset.id, label: asset.name, meta: 'Vault Image', asset })
                          }
                          onCopy={(id) => void copyId(id)}
                        />
                      ))}
                    </div>

                    {remainingCount > 0 && (
                      <div className="flex items-center justify-center gap-2 pt-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
                        >
                          Load {Math.min(PAGE_SIZE, remainingCount)} more ({remainingCount} remaining)
                        </Button>
                        {remainingCount <= 240 && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setVisibleLimit(filteredVaultImages.length)}
                          >
                            Show all ({filteredVaultImages.length})
                          </Button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>
            )}
          </div>
        </MainPane>
      </Split>

      <TilePicker open={tileOpen} onClose={() => setTileOpen(false)} onPick={handleTilePicked} />
    </div>
  )
}
