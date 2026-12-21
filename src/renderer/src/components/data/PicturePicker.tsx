import { useCallback, useMemo, useState } from 'react'
import { create } from 'zustand'
import { formatSpriteRef, parseSpriteRef, type SpriteSlice } from '@shared/spriteAtlas'
import type { AssetMeta, ImagePromptContext } from '@shared/types'
import { Aperture, ArrowLeft, ImagePlus, Layers, Plus, Scissors, Trash2, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { openSpriteEditor } from '../../lib/openDataStudio'
import { Button, Modal, SearchBox, Segmented } from '../ui'
import { useData } from '../../store/data'
import { choosePictures, fitsFile } from '../../lib/importFiles'
import { mergeImageContexts, useActiveImageContext } from '../../lib/imagePromptContext'
import { generateImage } from '../pictures/GenerateImageModal'
import { SpriteSliceCanvas } from '../pictures/AssetMedia'
import { PageExplorer } from './PageExplorer'

export type PictureChoice = { id: string | null } | null

export interface PictureOptions {
  kinds?: AssetMeta['kind'][]
  mimes?: string[]
  what?: string
  context?: ImagePromptContext | null
}

interface PickRequest {
  multiple: boolean
  current: string | null
  kinds: AssetMeta['kind'][]
  mimes?: string[]
  what: string
  context?: ImagePromptContext | null
  done: (ids: string[] | null) => void
}

const usePicker = create<{ request: PickRequest | null }>(() => ({ request: null }))

function ask(request: Omit<PickRequest, 'done'>): Promise<string[] | null> {
  return new Promise((resolve) => usePicker.setState({ request: { ...request, done: resolve } }))
}

export async function pickPicture(current: string | null, options: PictureOptions = {}): Promise<PictureChoice> {
  const ids = await ask({ multiple: false, current, kinds: options.kinds ?? ['image'], mimes: options.mimes, what: options.what ?? 'a picture', context: options.context })
  return ids ? { id: ids[0] ?? null } : null
}

export async function pickPictures(options: PictureOptions = {}): Promise<string[]> {
  return (await ask({ multiple: true, current: null, kinds: options.kinds ?? ['image'], mimes: options.mimes, what: options.what ?? 'pictures', context: options.context })) ?? []
}

/** The Files folder view + native Sprite Atlas picker, showing only the files the request accepts. */
function PicturePicker({ request }: { request: PickRequest }) {
  const { multiple, current, kinds, mimes, what } = request
  const activeContext = useActiveImageContext()
  const context = useMemo(() => mergeImageContexts(request.context, activeContext), [request.context, activeContext])
  const parsedCurrent = useMemo(() => parseSpriteRef(current), [current])
  const allAssets = useData((s) => s.assets)
  const startFolder = useData((s) => (parsedCurrent.assetId ? (s.assetById.get(parsedCurrent.assetId)?.parent ?? null) : null))
  const folderKnown = useData((s) => (startFolder ? s.pageById.has(startFolder) : false))
  const [folder, setFolder] = useState<string | null>(folderKnown ? startFolder : null)
  const canGenerate = kinds.includes('image')

  // When reopening on an existing `<assetId>#<spriteId>`, drill straight into that atlas sheet
  const [browseMode, setBrowseMode] = useState<'files' | 'sprites'>(() => (parsedCurrent.spriteId && canGenerate ? 'sprites' : 'files'))
  const [drillAtlasId, setDrillAtlasId] = useState<string | null>(() => (parsedCurrent.spriteId ? parsedCurrent.assetId : null))
  const [spriteSearch, setSpriteSearch] = useState('')
  const [selectedAtlasFilter, setSelectedAtlasFilter] = useState<string | null>(() => (parsedCurrent.spriteId ? parsedCurrent.assetId : null))

  const only = useCallback((a: AssetMeta) => fitsFile(a, kinds, mimes), [kinds, mimes])

  const atlasAssets = useMemo(
    () => allAssets.filter((a) => a.kind === 'image' && a.atlas && a.atlas.sprites.length > 0 && fitsFile(a, kinds, mimes)),
    [allAssets, kinds, mimes]
  )

  const drillAtlas = useMemo(
    () => (drillAtlasId ? atlasAssets.find((a) => a.id === drillAtlasId) ?? null : null),
    [atlasAssets, drillAtlasId]
  )

  const allSpriteEntries = useMemo(() => {
    const q = spriteSearch.trim().toLowerCase()
    const list: { asset: AssetMeta; slice: SpriteSlice; ref: string }[] = []
    for (const asset of atlasAssets) {
      if (selectedAtlasFilter && asset.id !== selectedAtlasFilter) continue
      for (const slice of asset.atlas!.sprites) {
        if (q) {
          const hay = `${slice.name} ${asset.name} ${(slice.tags ?? []).join(' ')}`.toLowerCase()
          if (!hay.includes(q)) continue
        }
        list.push({ asset, slice, ref: formatSpriteRef(asset.id, slice.id) })
      }
    }
    return list
  }, [atlasAssets, selectedAtlasFilter, spriteSearch])

  const finish = (ids: string[] | null) => {
    usePicker.setState({ request: null })
    request.done(ids)
  }
  const pick = (ids: string[]) => {
    if (ids.length) finish(multiple ? ids : ids.slice(0, 1))
  }
  const handleOpenFile = (id: string) => {
    const asset = useData.getState().assetById.get(id)
    if (canGenerate && asset?.atlas && asset.atlas.sprites.length > 0) {
      setDrillAtlasId(asset.id)
      return
    }
    pick([id])
  }
  const fromDisk = async () => pick((await choosePictures(kinds, multiple, what, mimes)).map((a) => a.id))
  const fromGenerate = async () => {
    const asset = await generateImage({ title: `Generate ${what}`, context })
    if (asset && fitsFile(asset, kinds, mimes)) pick([asset.id])
  }

  return (
    <Modal
      open
      width={1060}
      title={`Choose ${what}`}
      bodyClassName="p-0 flex flex-col overflow-hidden"
      onClose={() => finish(null)}
      footer={
        <>
          <Button size="sm" variant="secondary" icon={<ImagePlus />} onClick={() => void fromDisk()}>
            Upload
          </Button>
          {canGenerate && (
            <Button size="sm" variant="secondary" icon={<Aperture />} onClick={() => void fromGenerate()}>
              Generate
            </Button>
          )}
          {current && !multiple && (
            <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => finish([])}>
              Clear
            </Button>
          )}
          <span className="flex-1" />
          {multiple && <span className="self-center font-ui text-[10.5px] text-faint">Ctrl or Shift click to pick several</span>}
          <Button size="sm" variant="ghost" onClick={() => finish(null)}>
            Cancel
          </Button>
        </>
      }
    >
      <div className="flex h-[min(72vh,680px)] min-h-0 flex-col overflow-hidden">
        {canGenerate && atlasAssets.length > 0 && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line/45 tone-panel-85 px-3 py-1.5 font-ui">
            <Segmented
              value={browseMode}
              options={[
                { value: 'files', label: 'Files' },
                { value: 'sprites', label: `Sprites (${atlasAssets.reduce((n, a) => n + (a.atlas?.sprites.length ?? 0), 0)})` }
              ]}
              onChange={(v) => {
                setBrowseMode(v as 'files' | 'sprites')
                if (v === 'files') setDrillAtlasId(null)
              }}
            />
            {browseMode === 'sprites' && (
              <div className="flex items-center gap-2">
                <SearchBox value={spriteSearch} onChange={setSpriteSearch} placeholder="Search sprites, sheets, tags…" className="h-7 w-56 text-[11px]" />
              </div>
            )}
          </div>
        )}

        {browseMode === 'sprites' && canGenerate ? (
          <div className="flex min-h-0 flex-1 overflow-hidden">
            {/* Left Atlas Filter Rail */}
            <div className="flex w-52 shrink-0 flex-col gap-1 overflow-y-auto border-r border-line/45 tone-panel-80 p-2 font-ui text-[11px]">
              <button
                type="button"
                onClick={() => setSelectedAtlasFilter(null)}
                className={cn(
                  'flex items-center justify-between border px-2 py-1.5 text-left cursor-pointer',
                  selectedAtlasFilter === null ? 'border-accent bg-accent/15 text-ink' : 'border-line/40 tone-well-50 text-dim hover:text-ink'
                )}
              >
                <span className="font-semibold">All Atlases</span>
                <span className="font-data text-[9.5px] opacity-75">{atlasAssets.length}</span>
              </button>
              {atlasAssets.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedAtlasFilter(a.id)}
                  className={cn(
                    'flex items-center justify-between gap-1.5 border px-2 py-1.5 text-left cursor-pointer',
                    selectedAtlasFilter === a.id ? 'border-accent bg-accent/15 text-ink' : 'border-line/40 tone-well-50 text-dim hover:text-ink'
                  )}
                >
                  <span className="truncate font-medium">{a.name}</span>
                  <span className="shrink-0 font-data text-[9.5px] opacity-75">{a.atlas?.sprites.length ?? 0}</span>
                </button>
              ))}
            </div>

            {/* Right Visual Sprite Grid */}
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {allSpriteEntries.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center font-ui text-[12px] text-dim">
                  <Layers className="h-6 w-6 text-faint" />
                  <span>No matching sprites found.</span>
                </div>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2">
                  {allSpriteEntries.map(({ asset, slice, ref }) => {
                    const active = current === ref
                    return (
                      <button
                        key={ref}
                        type="button"
                        title={`${slice.name} (${slice.w}×${slice.h}) — ${asset.name}`}
                        onClick={() => pick([ref])}
                        className={cn(
                          'flex flex-col items-center gap-1 border p-1.5 transition-colors cursor-pointer',
                          active
                            ? 'border-accent bg-accent/18 text-ink ring-1 ring-accent/50'
                            : 'border-line/45 tone-well-60 text-dim hover:border-accent/70 hover:text-ink'
                        )}
                      >
                        <div className="flex h-14 w-14 items-center justify-center overflow-hidden bg-bg p-0.5">
                          <SpriteSliceCanvas asset={asset} slice={slice} bleedInset={asset.atlas?.bleedInset ?? 0} className="max-h-full max-w-full" />
                        </div>
                        <span className="w-full truncate text-center font-ui text-[10px] font-semibold">{slice.name}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        ) : drillAtlas ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line/45 tone-panel-80 px-3 py-2 font-ui">
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" icon={<ArrowLeft />} onClick={() => setDrillAtlasId(null)}>
                  Back to Files
                </Button>
                <span className="font-display text-[12.5px] font-bold text-ink">{drillAtlas.name}</span>
                <span className="font-data text-[10px] text-dim">{drillAtlas.atlas!.sprites.length} sprites</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => pick([drillAtlas.id])}>
                  Use Whole Sheet
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Scissors />}
                  onClick={() => {
                    finish(null)
                    openSpriteEditor(drillAtlas.id)
                  }}
                >
                  Edit Atlas
                </Button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2">
                {drillAtlas.atlas!.sprites.map((slice) => {
                  const ref = formatSpriteRef(drillAtlas.id, slice.id)
                  const active = current === ref
                  return (
                    <button
                      key={slice.id}
                      type="button"
                      title={`${slice.name} (${slice.w}×${slice.h})`}
                      onClick={() => pick([ref])}
                      className={cn(
                        'flex flex-col items-center gap-1 border p-1.5 transition-colors cursor-pointer',
                        active
                          ? 'border-accent bg-accent/18 text-ink ring-1 ring-accent/50'
                          : 'border-line/45 tone-well-60 text-dim hover:border-accent/70 hover:text-ink'
                      )}
                    >
                      <div className="flex h-14 w-14 items-center justify-center overflow-hidden bg-bg p-0.5">
                        <SpriteSliceCanvas asset={drillAtlas} slice={slice} bleedInset={drillAtlas.atlas?.bleedInset ?? 0} className="max-h-full max-w-full" />
                      </div>
                      <span className="w-full truncate text-center font-ui text-[10px] font-semibold">{slice.name}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        ) : (
          <PageExplorer
            folder={folder}
            only={only}
            onOpen={(id) => setFolder(id)}
            onOpenFile={handleOpenFile}
            selectionBar={
              multiple
                ? (picked, { clear }) => (
                    <div className="flex items-center gap-1.5 font-ui text-[11px]">
                      <Button size="sm" variant="primary" icon={<Plus />} onClick={() => pick(picked)}>
                        Add {picked.length}
                      </Button>
                      <button type="button" onClick={clear} title="Clear selection (Esc)" className="p-0.5 text-faint hover:text-ink cursor-pointer">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )
                : undefined
            }
          />
        )}
      </div>
    </Modal>
  )
}

export function PicturePickerHost() {
  const request = usePicker((s) => s.request)
  return request ? <PicturePicker request={request} /> : null
}
