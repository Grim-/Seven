import { useMemo, useState } from 'react'
import { create } from 'zustand'
import { FOLDER_TYPE } from '@shared/ids'
import type { AssetMeta, ImagePromptContext, PageMeta } from '@shared/types'
import { Aperture, ChevronRight, Folder, FolderOpen, FolderTree, ImagePlus, Layers, Trash2 } from 'lucide-react'
import { Button, EmptyState, Modal, SearchBox, Segmented } from '../ui'
import { useData } from '../../store/data'
import { choosePictures, fitsFile } from '../../lib/importFiles'
import { mergeImageContexts, useActiveImageContext } from '../../lib/imagePromptContext'
import { PictureGrid } from '../pictures/PictureGrid'
import { generateImage } from '../pictures/GenerateImageModal'
import { cn } from '../../lib/cn'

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

type FormatFilter = 'all' | 'raster' | 'svg' | 'gif' | 'video'
type SortMode = 'newest' | 'name'

function assetFormat(a: AssetMeta): Exclude<FormatFilter, 'all'> {
  if (a.kind === 'video') return 'video'
  const mime = a.mime.toLowerCase()
  const name = a.name.toLowerCase()
  if (mime === 'image/svg+xml' || name.endsWith('.svg')) return 'svg'
  if (mime === 'image/gif' || name.endsWith('.gif')) return 'gif'
  return 'raster'
}

interface FolderNode {
  folder: PageMeta
  depth: number
  count: number
}

function PicturePicker({ request }: { request: PickRequest }) {
  const { multiple, current, kinds, mimes, what } = request
  const activeContext = useActiveImageContext()
  const context = useMemo(() => mergeImageContexts(request.context, activeContext), [request.context, activeContext])
  const assets = useData((s) => s.assets)
  const pages = useData((s) => s.pages)

  const [query, setQuery] = useState('')
  const [format, setFormat] = useState<FormatFilter>('all')
  const [sort, setSort] = useState<SortMode>('newest')
  const [selectedFolder, setSelectedFolder] = useState<string | '__all__' | '__root__'>('__root__')
  const [includeSubfolders, setIncludeSubfolders] = useState(false)
  const [showTree, setShowTree] = useState(true)
  const [chosen, setChosen] = useState<string[]>([])

  const eligible = useMemo(() => assets.filter((a) => fitsFile(a, kinds, mimes)), [assets, kinds, mimes])

  const formatCounts = useMemo(() => {
    const counts: Record<FormatFilter, number> = { all: eligible.length, raster: 0, svg: 0, gif: 0, video: 0 }
    for (const a of eligible) counts[assetFormat(a)]++
    return counts
  }, [eligible])

  const byFormat = useMemo(
    () => (format === 'all' ? eligible : eligible.filter((a) => assetFormat(a) === format)),
    [eligible, format]
  )

  // Build folder index and recursive descendant lookup
  const { folderById, folderPath, descendantsOf, treeNodes, rootCount, directSubfolders } = useMemo(() => {
    const folders = pages.filter((p) => p.type === FOLDER_TYPE)
    const byId = new Map(folders.map((f) => [f.id, f]))
    const kids = new Map<string | null, PageMeta[]>()
    for (const f of folders) {
      const parentKey = f.parent && byId.has(f.parent) ? f.parent : null
      const list = kids.get(parentKey)
      if (list) list.push(f)
      else kids.set(parentKey, [f])
    }
    for (const list of kids.values()) list.sort((a, b) => a.title.localeCompare(b.title))

    const pathCache = new Map<string, string>()
    const pathOf = (id: string): string => {
      const hit = pathCache.get(id)
      if (hit) return hit
      const parts: string[] = []
      let cur: PageMeta | undefined = byId.get(id)
      const guard = new Set<string>()
      while (cur && !guard.has(cur.id)) {
        guard.add(cur.id)
        parts.unshift(cur.title)
        cur = cur.parent ? byId.get(cur.parent) : undefined
      }
      const joined = parts.join(' / ')
      pathCache.set(id, joined)
      return joined
    }

    const directCounts = new Map<string, number>()
    let unfiled = 0
    for (const a of byFormat) {
      if (a.parent && byId.has(a.parent)) {
        directCounts.set(a.parent, (directCounts.get(a.parent) ?? 0) + 1)
      } else {
        unfiled++
      }
    }

    const descMap = new Map<string, Set<string>>()
    const collectDesc = (id: string): Set<string> => {
      const hit = descMap.get(id)
      if (hit) return hit
      const set = new Set<string>([id])
      for (const child of kids.get(id) ?? []) {
        for (const d of collectDesc(child.id)) set.add(d)
      }
      descMap.set(id, set)
      return set
    }

    const totalFor = (id: string): number => {
      let total = 0
      for (const d of collectDesc(id)) total += directCounts.get(d) ?? 0
      return total
    }

    const nodes: FolderNode[] = []
    const walk = (parent: string | null, depth: number) => {
      for (const f of kids.get(parent) ?? []) {
        nodes.push({ folder: f, depth, count: totalFor(f.id) })
        walk(f.id, depth + 1)
      }
    }
    walk(null, 0)

    const currentParentKey = selectedFolder === '__all__' || selectedFolder === '__root__' ? null : selectedFolder
    const subs = (kids.get(currentParentKey) ?? []).map((f) => ({ folder: f, count: totalFor(f.id) }))

    return {
      folderById: byId,
      folderPath: pathOf,
      descendantsOf: collectDesc,
      treeNodes: nodes,
      rootCount: unfiled,
      directSubfolders: subs
    }
  }, [pages, byFormat, selectedFolder])

  const trail = useMemo(() => {
    if (selectedFolder === '__all__' || selectedFolder === '__root__') return []
    const out: PageMeta[] = []
    let cur = folderById.get(selectedFolder)
    const guard = new Set<string>()
    while (cur && !guard.has(cur.id)) {
      guard.add(cur.id)
      out.unshift(cur)
      cur = cur.parent ? folderById.get(cur.parent) : undefined
    }
    return out
  }, [selectedFolder, folderById])

  const images = useMemo(() => {
    const q = query.trim().toLowerCase()
    const searchingAtRoot = Boolean(q && selectedFolder === '__root__')
    const allowedFolders =
      selectedFolder !== '__all__' && selectedFolder !== '__root__'
        ? includeSubfolders || Boolean(q)
          ? descendantsOf(selectedFolder)
          : new Set([selectedFolder])
        : null

    const matched = byFormat.filter((a) => {
      if (selectedFolder === '__root__' && !searchingAtRoot) {
        if (a.parent && folderById.has(a.parent)) return false
      } else if (allowedFolders) {
        if (!a.parent || !allowedFolders.has(a.parent)) return false
      }
      if (!q) return true
      const fPath = a.parent && folderById.has(a.parent) ? folderPath(a.parent).toLowerCase() : ''
      return a.name.toLowerCase().includes(q) || (a.description?.toLowerCase().includes(q) ?? false) || fPath.includes(q)
    })

    matched.sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : b.createdAt - a.createdAt))
    return matched.map((a) => a.id)
  }, [byFormat, selectedFolder, includeSubfolders, descendantsOf, folderById, folderPath, query, sort])

  const formatPills = useMemo(() => {
    const defs: { id: FormatFilter; label: string }[] = [
      { id: 'all', label: 'All' },
      { id: 'raster', label: 'Images' },
      { id: 'gif', label: 'GIF' },
      { id: 'svg', label: 'SVG' },
      { id: 'video', label: 'Video' }
    ]
    return defs.filter((d) => d.id === 'all' || formatCounts[d.id] > 0)
  }, [formatCounts])

  const finish = (ids: string[] | null) => {
    usePicker.setState({ request: null })
    request.done(ids)
  }
  const pick = (ids: string[]) => {
    if (ids.length) finish(multiple ? ids : ids.slice(0, 1))
  }
  const fromDisk = async () => pick((await choosePictures(kinds, multiple, what, mimes)).map((a) => a.id))
  const canGenerate = kinds.includes('image')
  const fromGenerate = async () => {
    const asset = await generateImage({ title: `Generate ${what}`, context })
    if (asset && fitsFile(asset, kinds, mimes)) pick([asset.id])
  }
  const click = (id: string) => (multiple ? setChosen(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]) : pick([id]))

  const hasFolders = treeNodes.length > 0
  const hasFilters = Boolean(query.trim() || format !== 'all' || selectedFolder !== '__root__')
  const searchingAllAtRoot = Boolean(query.trim() && selectedFolder === '__root__')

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
          <span className="self-center font-data text-[10.5px] text-faint">
            {images.length} {images.length === 1 ? 'item' : 'items'}
          </span>
          <Button size="sm" variant="ghost" onClick={() => finish(null)}>
            Cancel
          </Button>
          {multiple && (
            <Button size="sm" variant="primary" disabled={!chosen.length} onClick={() => pick(chosen)}>
              Add {chosen.length || ''}
            </Button>
          )}
        </>
      }
    >
      <div className="flex h-[min(72vh,680px)] min-h-0 overflow-hidden">
        {/* LEFT FOLDER TREE SIDEBAR */}
        {hasFolders && showTree && (
          <aside className="flex w-56 shrink-0 flex-col overflow-y-auto border-r border-line/55 tone-sidebar-95 p-2 tablet:w-44 phone:hidden">
            <div className="mb-1.5 px-2 font-label text-[9.5px] font-bold caps-14 text-faint">Library</div>
            <button
              type="button"
              onClick={() => setSelectedFolder('__root__')}
              className={cn(
                'flex items-center gap-2 px-2 py-1.5 text-left text-[12px] transition-colors cursor-pointer',
                selectedFolder === '__root__' ? 'bg-accent/15 text-accent font-medium' : 'text-dim hover:bg-ink/5 hover:text-ink'
              )}
            >
              {selectedFolder === '__root__' ? <FolderOpen className="h-3.5 w-3.5 shrink-0" /> : <Folder className="h-3.5 w-3.5 shrink-0 opacity-75" />}
              <span className="min-w-0 flex-1 truncate">Root (/)</span>
              <span className="font-data text-[10px] text-faint">{rootCount}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedFolder('__all__')}
              className={cn(
                'flex items-center gap-2 px-2 py-1.5 text-left text-[12px] transition-colors cursor-pointer',
                selectedFolder === '__all__' ? 'bg-accent/15 text-accent font-medium' : 'text-dim hover:bg-ink/5 hover:text-ink'
              )}
            >
              <Layers className="h-3.5 w-3.5 shrink-0 opacity-75" />
              <span className="min-w-0 flex-1 truncate">All folders</span>
              <span className="font-data text-[10px] text-faint">{byFormat.length}</span>
            </button>
            {treeNodes.length > 0 && <div className="my-1.5 border-t border-line/35" />}
            {treeNodes.map(({ folder, depth, count }) => {
              const active = selectedFolder === folder.id
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => setSelectedFolder(folder.id)}
                  style={{ paddingLeft: `${16 + depth * 12}px` }}
                  className={cn(
                    'flex items-center gap-1.5 py-1.5 pr-2 text-left text-[12px] transition-colors cursor-pointer',
                    active ? 'bg-accent/15 text-accent font-medium' : 'text-dim hover:bg-ink/5 hover:text-ink'
                  )}
                >
                  {active ? <FolderOpen className="h-3.5 w-3.5 shrink-0" /> : <Folder className="h-3.5 w-3.5 shrink-0 opacity-75" />}
                  <span className="min-w-0 flex-1 truncate">{folder.title}</span>
                  <span className="font-data text-[10px] text-faint">{count}</span>
                </button>
              )
            })}
          </aside>
        )}

        {/* RIGHT BROWSER COLUMN */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 overflow-hidden p-3">
          {/* Search + Format + Sort Bar */}
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {hasFolders && (
              <button
                type="button"
                title={showTree ? 'Hide folder tree' : 'Show folder tree'}
                onClick={() => setShowTree((v) => !v)}
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center border transition-colors cursor-pointer phone:hidden',
                  showTree ? 'border-accent/50 bg-accent/10 text-accent' : 'border-line/60 tone-well-40 text-dim hover:text-ink'
                )}
              >
                <FolderTree className="h-3.5 w-3.5" />
              </button>
            )}
            <SearchBox value={query} onChange={setQuery} placeholder="Search pictures by name, description, or folder…" className="min-w-[12rem] flex-1" />
            {formatPills.length > 2 && (
              <div className="flex items-center gap-1">
                {formatPills.map((p) => {
                  const active = format === p.id
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setFormat(p.id)}
                      className={cn(
                        'inline-flex items-center gap-1 border px-2 py-1 font-label text-[9.5px] font-bold caps-8 transition-colors cursor-pointer',
                        active ? 'border-accent bg-accent/15 text-accent' : 'border-line/50 tone-well-40 text-dim hover:border-line hover:text-ink'
                      )}
                    >
                      <span>{p.label}</span>
                      <span className="font-data text-[9px] opacity-75">{formatCounts[p.id]}</span>
                    </button>
                  )
                })}
              </div>
            )}
            <Segmented
              value={sort}
              options={[
                { value: 'newest', label: 'Newest' },
                { value: 'name', label: 'Name' }
              ]}
              onChange={(v) => setSort(v as SortMode)}
            />
          </div>

          {/* Folder breadcrumb */}
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-line/35 pb-2 text-[11.5px]">
            <button
              type="button"
              onClick={() => setSelectedFolder('__root__')}
              className={cn(
                'font-label text-[10px] caps-8 cursor-pointer',
                selectedFolder === '__root__' ? 'font-bold text-ink' : 'text-dim hover:text-accent'
              )}
            >
              Root /
            </button>
            {selectedFolder === '__all__' ? (
              <>
                <ChevronRight className="h-3 w-3 text-faint" />
                <span className="font-medium text-accent">All folders</span>
              </>
            ) : (
              trail.map((f, idx) => (
                <span key={f.id} className="inline-flex items-center gap-1">
                  <ChevronRight className="h-3 w-3 text-faint" />
                  <button
                    type="button"
                    onClick={() => setSelectedFolder(f.id)}
                    className={cn(
                      'cursor-pointer',
                      idx === trail.length - 1 ? 'font-medium text-ink' : 'text-dim hover:text-accent'
                    )}
                  >
                    {f.title}
                  </button>
                </span>
              ))
            )}
            {searchingAllAtRoot && (
              <span className="ml-auto font-label text-[9.5px] caps-6 text-accent">Searching all folders</span>
            )}
            {selectedFolder !== '__root__' && selectedFolder !== '__all__' && directSubfolders.length > 0 && !query.trim() && (
              <button
                type="button"
                onClick={() => setIncludeSubfolders((v) => !v)}
                className={cn(
                  'ml-auto border px-1.5 py-0.5 font-label text-[9.5px] caps-5 cursor-pointer',
                  includeSubfolders ? 'border-accent/50 bg-accent/10 text-accent' : 'border-line/50 text-faint hover:text-ink'
                )}
              >
                {includeSubfolders ? 'Including subfolders' : 'This folder only'}
              </button>
            )}
          </div>


          {/* Folders then pictures, as one browsable grid */}
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            {!query.trim() && directSubfolders.length > 0 && selectedFolder !== '__all__' && (
              <div
                className="mb-3 grid gap-2"
                style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(8.5rem, 1fr))' }}
              >
                {directSubfolders.map(({ folder, count }) => (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => setSelectedFolder(folder.id)}
                    title={folder.title}
                    className="group flex flex-col items-center gap-1.5 border border-line/45 tone-panel-45 p-3 transition-colors hover:border-accent/60 hover:tone-panel-70 cursor-pointer"
                  >
                    <Folder className="h-10 w-10 text-accent-soft group-hover:text-accent" strokeWidth={1.25} />
                    <span className="w-full truncate text-center text-[11.5px] text-ink group-hover:text-accent">
                      {folder.title}
                    </span>
                    <span className="font-data text-[9.5px] text-faint">
                      {count === 0 ? 'empty' : `${count} picture${count === 1 ? '' : 's'}`}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {images.length ? (
              <PictureGrid
                ids={images}
                min="8.5rem"
                names
                isOn={(id) => (multiple ? chosen.includes(id) : id === current)}
                onPick={click}
              />
            ) : !query.trim() && directSubfolders.length > 0 && selectedFolder !== '__all__' ? (
              <div className="flex h-full flex-col items-center justify-center gap-1.5 px-4 text-center">
                <span className="font-label text-[10.5px] font-bold caps-12 text-dim">
                  {selectedFolder === '__root__' ? 'No loose pictures at library root' : 'No pictures directly in this folder'}
                </span>
                <span className="text-[12px] text-faint">
                  Open a folder above or in the sidebar to browse, or type in the search box.
                </span>
              </div>
            ) : (
              <EmptyState title={hasFilters ? 'No matching pictures' : `No ${mimes ? `${mimes.map((m) => m.split('/')[1].toUpperCase()).join(', ')} ` : ''}pictures yet`}>
                <div className="flex flex-col items-center gap-2.5">
                  <span>{hasFilters ? 'Try clearing the search, format filter, or folder selection.' : 'Upload from disk or generate one.'}</span>
                  {hasFilters && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setQuery('')
                        setFormat('all')
                        setSelectedFolder('__root__')
                      }}
                    >
                      Back to root
                    </Button>
                  )}
                </div>
              </EmptyState>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}

export function PicturePickerHost() {
  const request = usePicker((s) => s.request)
  return request ? <PicturePicker request={request} /> : null
}
