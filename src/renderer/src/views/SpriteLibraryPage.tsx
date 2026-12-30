import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Aperture,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Filter,
  Folder,
  ImagePlus,
  Images,
  RotateCcw,
  Scissors,
  Sparkles,
  Trash2
} from 'lucide-react'
import { FOLDER_TYPE } from '@shared/ids'
import type { AssetMeta } from '@shared/types'
import { VFX_SPRITE_CATEGORIES } from '@shared/vfx'
import { cn } from '../lib/cn'
import { formatBytes } from '../lib/format'
import { choosePictures } from '../lib/importFiles'
import { engine } from '../lib/ipc'
import { copyText, failed } from '../lib/notify'
import { useLeaveWindow } from '../lib/useUnsaved'
import { useViewPlace } from '../lib/viewPlace'
import { openDataStudio, useDataStudio } from '../lib/openDataStudio'
import { SpriteAtlasEditor } from '../components/sprites/SpriteAtlasEditor'
import { AssetMedia } from '../components/pictures/AssetMedia'
import { useCachedThumbUrl, useData } from '../store/data'
import { toast } from '../store/toasts'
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
  VirtualGrid,
  type BrowseOption
} from '../components/ui'
import { LockedState, useLocked } from '../components/vault/Vault'
import { BUILTIN_VFX_SPRITES, VfxSpriteThumb } from '../components/vfx/VfxSpritePicker'

type SourceFilter = 'all' | 'builtin' | 'vault' | 'atlases'
type FormatFilter = 'all' | 'png' | 'webp' | 'jpg' | 'gif' | 'svg'
type OriginFilter = 'all' | 'user' | 'agent'
type SortMode = 'newest' | 'name' | 'smallest' | 'largest'
type ThumbSize = 'sm' | 'md' | 'lg'

const THUMB_PX: Record<ThumbSize, { cell: number; img: number }> = {
  sm: { cell: 76, img: 48 },
  md: { cell: 96, img: 64 },
  lg: { cell: 128, img: 92 }
}

const VAULT_PAGE_SIZE = 48

interface SelectedSprite {
  kind: 'builtin' | 'vault'
  id: string
  label: string
  meta?: string
  asset?: AssetMeta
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

const BuiltinSpriteTile = memo(function BuiltinSpriteTile({
  spriteKey,
  label,
  categoryLabel,
  active,
  cellPx,
  imgPx,
  onSelect,
  onCopy
}: {
  spriteKey: (typeof BUILTIN_VFX_SPRITES)[number]['key']
  label: string
  categoryLabel: string
  active: boolean
  cellPx: number
  imgPx: number
  onSelect: (key: string, label: string, categoryLabel: string) => void
  onCopy: (key: string) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(spriteKey, label, categoryLabel)}
      onDoubleClick={() => onCopy(spriteKey)}
      title={`${label} (${spriteKey}) — double-click to copy key`}
      style={{ width: cellPx, height: cellPx + 14 }}
      className={cn(
        'flex flex-col items-center justify-between border p-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent',
        active
          ? 'border-accent bg-accent/15 ring-1 ring-accent/40'
          : 'border-line/50 tone-well-60 hover:border-accent/60'
      )}
    >
      <VfxSpriteThumb sprite={spriteKey} size={imgPx} className="border-none bg-bg/90" />
      <span className="w-full truncate text-center font-ui text-[10px] text-ink">{label}</span>
    </button>
  )
})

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
  const thumbW = imgPx > 72 ? 192 : 128
  const thumbSrc = useCachedThumbUrl(isSvg && !renderSvgPreview ? null : asset, thumbW)

  return (
    <button
      type="button"
      onClick={() => onSelect(asset)}
      onDoubleClick={() => onCopy(asset.id)}
      title={`${asset.name} (${fmt === 'all' ? asset.mime : fmt.toUpperCase()} · ${formatBytes(asset.size)}) — double-click to copy ID`}
      style={{ width: cellPx, height: cellPx + 14 }}
      className={cn(
        'relative flex flex-col items-center justify-between border p-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent',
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
        ) : thumbSrc ? (
          <img
            src={thumbSrc}
            alt={asset.name}
            loading="lazy"
            decoding="async"
            draggable={false}
            className="h-full w-full object-contain"
          />
        ) : (
          <div className="h-full w-full tone-panel-60" />
        )}
      </div>
      <span className="w-full truncate text-center font-ui text-[9.5px] text-ink">{asset.name}</span>
      {asset.atlas && asset.atlas.sprites.length > 0 && (
        <span className="pointer-events-none absolute left-1 top-1 border border-accent/60 tone-panel-90 px-1 font-data text-[7.5px] font-bold text-accent">
          {asset.atlas.sprites.length}
        </span>
      )}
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
  const requestedAssetId = useDataStudio((s) => s.spriteAssetId)
  const [studioTab, setStudioTab] = useState<'library' | 'editor'>(() => (requestedAssetId ? 'editor' : 'library'))
  const [editorAssetId, setEditorAssetId] = useState<string | null>(() => requestedAssetId)
  const leaveEditor = useLeaveWindow()

  useEffect(() => {
    if (!requestedAssetId) return
    setEditorAssetId(requestedAssetId)
    setStudioTab('editor')
    useDataStudio.setState({ spriteAssetId: null })
  }, [requestedAssetId])

  const editorAsset = useMemo(
    () => (editorAssetId ? assets.find((a) => a.id === editorAssetId) ?? null : null),
    [assets, editorAssetId]
  )

  const openInEditor = useCallback((assetId: string) => {
    setEditorAssetId(assetId)
    setStudioTab('editor')
  }, [])

  const [source, setSource] = useState<SourceFilter>('all')
  const [format, setFormat] = useState<FormatFilter>('all')
  const [origin, setOrigin] = useState<OriginFilter>('all')
  const [folderId, setFolderId] = useState<string | null>(null)
  const [hideSvgs, setHideSvgs] = useState(false)
  const [renderSvgThumbs, setRenderSvgThumbs] = useState(true)
  const [sort, setSort] = useState<SortMode>('newest')
  const [thumbSize, setThumbSize] = useState<ThumbSize>('md')
  const [search, setSearch] = useState('')
  const [vaultPage, setVaultPage] = useState(0)
  const gridScrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setVaultPage(0)
  }, [source, format, origin, folderId, hideSvgs, sort, search])

  const [selected, setSelected] = useState<SelectedSprite | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  useEffect(() => {
    if (!locked) void refreshData()
  }, [locked, refreshData])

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

  const slicedAtlasesCount = useMemo(
    () => allImages.filter((a) => Boolean(a.atlas && a.atlas.sprites.length > 0)).length,
    [allImages]
  )

  const filteredVaultImages = useMemo(() => {
    const out = allImages.filter((a) => {
      if (source === 'atlases' && !(a.atlas && a.atlas.sprites.length > 0)) return false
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
  }, [allImages, source, hideSvgs, format, origin, folderId, q, sort])

  const builtinByCategory = useMemo(() => {
    const map = new Map<string, typeof filteredBuiltin>()
    for (const s of filteredBuiltin) {
      let bucket = map.get(s.category)
      if (!bucket) {
        bucket = []
        map.set(s.category, bucket)
      }
      bucket.push(s)
    }
    return map
  }, [filteredBuiltin])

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

  const copyId = useCallback(async (value: string) => {
    await copyText(value, 'Copied', value)
    setCopiedId(value)
    window.setTimeout(() => setCopiedId((cur) => (cur === value ? null : cur)), 1500)
  }, [])

  const handleSelectVault = useCallback((asset: AssetMeta) => {
    setSelected({ kind: 'vault', id: asset.id, label: asset.name, meta: 'Vault Image', asset })
  }, [])

  const handleSelectBuiltin = useCallback((id: string, label: string, categoryLabel: string) => {
    setSelected({ kind: 'builtin', id, label, meta: `GPU Primitive · ${categoryLabel}` })
  }, [])

  const handleCopyId = useCallback((id: string) => {
    void copyId(id)
  }, [copyId])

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

  if (locked) {
    return (
      <div className="h-full p-3">
        <LockedState what="Sprite Studio" />
      </div>
    )
  }

  const showBuiltin = source === 'all' || source === 'builtin'
  const showVault = source === 'all' || source === 'vault' || source === 'atlases'
  const { cell: cellPx, img: imgPx } = THUMB_PX[thumbSize]

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-bg text-ink">
      {/* Top Action Header */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/60 tone-panel-90 px-3 py-2">
        <div className="flex items-center gap-2">
          {studioTab === 'library' && (
            <ListToggle
              open={sideOpen}
              onToggle={() => setSideOpen(!sideOpen)}
              what="sprite filters"
            />
          )}
          <Images className="h-4 w-4 text-accent" />
          <span className="font-display text-[13px] font-bold text-ink">Sprite Studio</span>
          <Segmented
            value={studioTab}
            options={[
              { value: 'library', label: 'Library' },
              { value: 'editor', label: 'Editor' }
            ]}
            onChange={(v) => leaveEditor(() => setStudioTab(v as 'library' | 'editor'))}
          />
          {studioTab === 'library' && (
            <span className="font-data text-[10px] text-dim">
              {filteredVaultImages.length} / {allImages.length} vault · {filteredBuiltin.length} GPU
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {studioTab === 'library' && (
            <>
              <Button
                size="sm"
                variant="secondary"
                icon={<Scissors className="text-accent" />}
                onClick={() => {
                  if (selected?.kind === 'vault') openInEditor(selected.id)
                  else setStudioTab('editor')
                }}
              >
                Editor
              </Button>
              <Button size="sm" variant="secondary" icon={<ImagePlus />} onClick={() => void handleImportDisk()}>
                Import
              </Button>
              <Button size="sm" variant="secondary" icon={<Aperture />} onClick={() => void handleGenerate()}>
                AI Generate
              </Button>
            </>
          )}
          <Button size="sm" variant="primary" icon={<Sparkles />} onClick={() => openDataStudio('vfx')}>
            VFX Studio
          </Button>
        </div>
      </header>

      {studioTab === 'editor' ? (
        <SpriteAtlasEditor
          asset={editorAsset}
          onSelectAsset={(id) => id !== editorAssetId && leaveEditor(() => setEditorAssetId(id))}
          onSaved={(updated) => useData.getState().onAsset(updated.id, updated)}
        />
      ) : (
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
                      { id: 'vault', label: 'Vault Assets', count: allImages.length },
                      { id: 'atlases', label: 'Sliced Atlases', count: slicedAtlasesCount }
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
                    ) : selected.asset ? (
                      <AssetMedia id={selected.asset.id} thumb={320} className="h-full w-full object-contain" />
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
                  {selected.kind === 'vault' && (
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<Scissors />}
                      onClick={() => openInEditor(selected.id)}
                      className="flex-1"
                    >
                      Edit Atlas
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={copiedId === selected.id ? <Check className="text-ok" /> : <Copy />}
                    onClick={() => void copyId(selected.id)}
                    className={selected.kind === 'vault' ? '' : 'flex-1'}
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
          <div ref={gridScrollRef} className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
            {showBuiltin && (
              <section className="flex flex-col gap-3">
                <span className="font-label text-[10px] font-bold caps-12 text-accent">
                  Built-in Procedural GPU Primitives ({filteredBuiltin.length})
                </span>
                {VFX_SPRITE_CATEGORIES.map((cat) => {
                  const items = builtinByCategory.get(cat.id)
                  if (!items?.length) return null
                  return (
                    <div key={cat.id} className="flex flex-col gap-1.5">
                      <span className="font-label text-[9px] caps-10 text-dim">
                        {cat.label} ({items.length})
                      </span>
                      <VirtualGrid
                        count={items.length}
                        scroller={gridScrollRef}
                        cell={cellPx}
                        gap={8}
                        estimateRow={cellPx + 14}
                        measure={false}
                        keyOf={(i) => items[i].key}
                      >
                        {(i) => {
                          const s = items[i]
                          return (
                            <BuiltinSpriteTile
                              spriteKey={s.key}
                              label={s.label}
                              categoryLabel={cat.label}
                              active={selected?.kind === 'builtin' && selected.id === s.key}
                              cellPx={cellPx}
                              imgPx={imgPx}
                              onSelect={handleSelectBuiltin}
                              onCopy={handleCopyId}
                            />
                          )
                        }}
                      </VirtualGrid>
                    </div>
                  )
                })}
              </section>
            )}

            {showVault && (() => {
              const totalVault = filteredVaultImages.length
              const totalPages = Math.max(1, Math.ceil(totalVault / VAULT_PAGE_SIZE))
              const safePage = Math.min(vaultPage, totalPages - 1)
              const startIdx = safePage * VAULT_PAGE_SIZE
              const endIdx = Math.min(totalVault, startIdx + VAULT_PAGE_SIZE)
              const pageItems = filteredVaultImages.slice(startIdx, endIdx)
              const goPage = (next: number) => {
                setVaultPage(Math.max(0, Math.min(totalPages - 1, next)))
                gridScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' })
              }
              const pager = totalPages > 1 && (
                <div className="flex items-center gap-1.5 font-ui text-[10.5px]">
                  <span className="font-data text-[10px] text-dim">
                    {startIdx + 1}–{endIdx} of {totalVault}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={safePage === 0}
                    icon={<ChevronLeft className="h-3.5 w-3.5" />}
                    onClick={() => goPage(safePage - 1)}
                    title="Previous page"
                  >
                    Prev
                  </Button>
                  <span className="border border-line/50 tone-well-60 px-2 py-0.5 font-data text-[10px] text-ink">
                    {safePage + 1} / {totalPages}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={safePage >= totalPages - 1}
                    onClick={() => goPage(safePage + 1)}
                    title="Next page"
                  >
                    Next
                    <ChevronRight className="ml-1 h-3.5 w-3.5" />
                  </Button>
                </div>
              )

              return (
                <section className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-[10px] font-bold caps-12 text-dim">
                      Vault Images &amp; Custom Sprites ({totalVault})
                    </span>
                    {pager}
                  </div>
                  {totalVault === 0 ? (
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
                        {pageItems.map((a) => (
                          <VaultSpriteTile
                            key={a.id}
                            asset={a}
                            active={selected?.kind === 'vault' && selected.id === a.id}
                            cellPx={cellPx}
                            imgPx={imgPx}
                            renderSvgPreview={renderSvgThumbs}
                            onSelect={handleSelectVault}
                            onCopy={handleCopyId}
                          />
                        ))}
                      </div>
                      {pager && <div className="flex justify-end pt-1">{pager}</div>}
                    </>
                  )}
                </section>
              )
            })()}
          </div>
        </MainPane>
      </Split>
      )}
    </div>
  )
}
