import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { BookOpen, File, FilePlus, FileText, Folder, FolderInput, FolderPlus, Hash, Trash2, Upload, X } from 'lucide-react'
import { FOLDER_TYPE, showName } from '@shared/ids'
import { pageKindOf, type AssetMeta, type PageMeta } from '@shared/types'
import { PictureStandIn } from '../ui/PictureStandIn'
import { Button, CardFan, DEFAULT_SORTS, KindShell, TileIcon, openMenu, usePicker, type ShellItem } from '../ui'
import { folderPictures } from './folderPictures'
import { ancestorsOf, useData } from '../../store/data'
import { engine, on } from '../../lib/ipc'
import { onLibraryChange } from '../../lib/library'
import { AssetMedia } from '../pictures/AssetMedia'
import { KindIcon } from '../../lib/library'
import { askNewFolder, folderNewItems, newPageMenu, renamePage, usePageTypes } from './PageView'
import { rowMenu } from '../../views/data/entryMenu'
import { askMoveUnder, bulkItems, confirmBulkDelete, moveEntries, tagItems } from './bulkMenu'
import { presentOf } from '../../registries/kinds'
import { FolderPath } from './FolderPath'
import { chooseFiles } from '../../lib/importFiles'
import { FavouriteButton } from '../../lib/favourites'
import { CopyLinkButton } from './CopyLinkButton'
import { VIEWABLE_MEDIA_KINDS } from '../pictures/FileEditor'
import { ANY_STATE, getKeybind, useKeyActions } from '../../store/keybinds'

const VIEWABLE = VIEWABLE_MEDIA_KINDS
const INDEX_ID = 'all:wiki-index'
const INDEX_TITLE = 'Wiki index'
const NEWEST_FIRST = [...DEFAULT_SORTS].reverse()

export function PageExplorer({
  folder,
  header,
  tagMap: externalTagMap,
  onOpen,
  onOpenFile = onOpen,
  onMenu,
  only,
  flat = false,
  current,
  selectionBar
}: {
  /** The file in use now, shown lit. */
  current?: string | null
  /** Every file wherever it is, newest first, with no folders. */
  flat?: boolean
  folder: string | null
  header?: ReactNode
  tagMap?: Record<string, string[]>
  onOpen: (id: string | null) => void
  onOpenFile?: (id: string) => void
  onMenu?: (e: React.MouseEvent, page: PageMeta) => void
  /** Shows only the files this accepts, and only folders with one of them somewhere inside (no pages): a file picker. */
  only?: (file: AssetMeta) => boolean
  /** Replaces the bar shown while items are picked (a picker's Add). */
  selectionBar?: (picked: string[], actions: { selectAll: () => void; clear: () => void }) => ReactNode
}) {
  const pages = useData((s) => s.pages)
  const byId = useData((s) => s.pageById)
  const assets = useData((s) => s.assets)
  const types = usePageTypes()
  const [localTagMap, setLocalTagMap] = useState<Record<string, string[]>>({})
  useEffect(() => {
    if (externalTagMap) return
    const load = () => void engine('tags.map').then(setLocalTagMap).catch(() => undefined)
    load()
    const offTags = on('tags.changed', load)
    const offLib = onLibraryChange(load)
    return () => {
      offTags()
      offLib()
    }
  }, [Boolean(externalTagMap)])
  const tagMap = externalTagMap ?? localTagMap
  const typesById = useMemo(() => new Map(types.map((t) => [t.id, t])), [types])
  const { kids, files, allFiles, allPages, filesById, counts } = useMemo(() => {
    const counts = new Map<string, number>()
    const kids: PageMeta[] = []
    const files: AssetMeta[] = []
    const allFiles: AssetMeta[] = []
    const allPages: PageMeta[] = []
    if (only) {
      // Each accepted file counts in every folder above it; only those folders are shown.
      const seenAsset = new Set<string>()
      for (const a of assets) {
        if (seenAsset.has(a.id) || !only(a)) continue
        seenAsset.add(a.id)
        allFiles.push(a)
        const parent = a.parent && byId.has(a.parent) ? a.parent : null
        if (parent === folder) files.push(a)
        if (!parent) continue
        for (const id of [parent, ...ancestorsOf(parent, byId).map((f) => f.id)]) counts.set(id, (counts.get(id) ?? 0) + 1)
      }
      const seenPage = new Set<string>()
      for (const p of pages) {
        if (seenPage.has(p.id) || p.type !== FOLDER_TYPE || !counts.has(p.id)) continue
        seenPage.add(p.id)
        allPages.push(p)
        const parent = p.parent && byId.has(p.parent) ? p.parent : null
        if (parent === folder) kids.push(p)
      }
      return { kids, files, allFiles, allPages, filesById: new Map(allFiles.map((a) => [a.id, a])), counts }
    }
    const seenPage = new Set<string>()
    for (const p of pages) {
      if (seenPage.has(p.id)) continue
      seenPage.add(p.id)
      allPages.push(p)
      const parent = p.parent && byId.has(p.parent) ? p.parent : null
      if (parent) counts.set(parent, (counts.get(parent) ?? 0) + 1)
      if (parent === folder) kids.push(p)
    }
    const seenAsset = new Set<string>()
    for (const a of assets) {
      if (seenAsset.has(a.id)) continue
      seenAsset.add(a.id)
      allFiles.push(a)
      const parent = a.parent && byId.has(a.parent) ? a.parent : null
      if (parent) counts.set(parent, (counts.get(parent) ?? 0) + 1)
      if (parent === folder) files.push(a)
    }
    return { kids, files, allFiles, allPages, filesById: new Map(allFiles.map((a) => [a.id, a])), counts }
  }, [pages, byId, assets, folder, only])

  const picker = usePicker()
  const inFolders = useMemo(
    () => (flat ? null : folderPictures(allFiles, (id) => (byId.has(id) ? [id, ...ancestorsOf(id, byId).map((f) => f.id)] : []))),
    [flat, allFiles, byId]
  )
  /** In a picker, going into a folder leaves the search behind, or the folder would open to the same results. */
  const goTo = (id: string | null) => {
    if (picker && (!id || byId.get(id)?.type === FOLDER_TYPE)) {
      picker.setQuery('')
      picker.setTypes([])
      picker.setTags([])
    }
    onOpen(id)
  }

  const currentFolder = folder ? (byId.get(folder) ?? null) : null
  const trail = useMemo(() => (folder ? ancestorsOf(folder, byId) : []), [folder, byId])
  const up = folder ? (currentFolder?.parent ?? null) : undefined
  const parent = up && byId.has(up) ? up : null

  useKeyActions([
    {
      id: 'files.parentFolder',
      state: ANY_STATE,
      inFields: () => Boolean(getKeybind('files.parentFolder').alt || getKeybind('files.parentFolder').ctrl),
      when: () => folder !== null && !flat,
      run: () => goTo(parent)
    }
  ])

  const fileToShellItem = (a: AssetMeta, withPath: boolean): ShellItem => {
    const ext = (/\.([A-Za-z0-9]{1,5})$/.exec(a.name)?.[1] ?? a.kind).toUpperCase()
    const pathLabel =
      withPath && a.parent && byId.has(a.parent)
        ? [...ancestorsOf(a.parent, byId).map((f) => showName(f.title)), showName(byId.get(a.parent)!.title)].join(' / ')
        : ''
    const sliceCount = a.atlas?.sprites.length ?? 0
    const sizeText = `${a.kind}, ${Math.max(1, Math.round(a.size / 1024))} KB`
    return {
      key: a.id,
      title: a.name,
      subtitle: pathLabel ? `${pathLabel} · ${sizeText}` : sizeText,
      excerpt: a.description,
      icon: <File className="h-4 w-4" />,
      tile: <TileIcon shape="file" label={ext} />,
      tag: sliceCount > 0 ? `${sliceCount} SPR` : ext,
      kind: a.kind,
      tags: tagMap[`file/${a.id}`],
      thumb: VIEWABLE.includes(a.kind) ? <AssetMedia id={a.id} thumb={320} className="h-full w-full" /> : undefined,
      updatedAt: a.createdAt,
      group: 2
    }
  }

  const pageToShellItem = (p: PageMeta, withPath: boolean): ShellItem => {
    const isFolder = p.type === FOLDER_TYPE
    const pKind = pageKindOf(p.type)
    const type = p.type ? typesById.get(p.type) : undefined
    const inside = counts.get(p.id) ?? 0
    const Face = p.type ? presentOf(pKind).Face : undefined
    const held = inFolders?.get(p.id)
    const pathLabel =
      withPath && p.parent && byId.has(p.parent)
        ? [...ancestorsOf(p.parent, byId).map((f) => showName(f.title)), showName(byId.get(p.parent)!.title)].join(' / ')
        : ''
    const baseSub = isFolder
      ? `${inside} ${only ? (inside === 1 ? 'file' : 'files') : 'inside'}`
      : type
        ? type.label
        : p.count
          ? `${p.count} item${p.count === 1 ? '' : 's'}`
          : p.summary
    const icon = isFolder ? <Folder className="h-4 w-4" /> : type ? <KindIcon name={type.icon} className="h-4 w-4" /> : <FileText className="h-4 w-4" />
    return {
      key: p.id,
      title: showName(p.title),
      subtitle: pathLabel ? `${pathLabel}${baseSub ? ` · ${baseSub}` : ''}` : baseSub,
      icon,
      tile: isFolder ? (
        <TileIcon shape="folder" />
      ) : p.summary ? (
        <PictureStandIn icon={icon} text={p.summary} />
      ) : (
        <TileIcon shape="page" glyph={type ? <KindIcon name={type.icon} /> : undefined} />
      ),
      thumb: p.image ? (
        <AssetMedia id={p.image} thumb={320} className="h-full w-full" />
      ) : held ? (
        <CardFan className="h-[78%] w-full">
          {held.map((id) => (
            <AssetMedia key={id} id={id} thumb={320} className="h-full w-full" />
          ))}
        </CardFan>
      ) : undefined,
      excerpt: type && !isFolder ? p.summary : undefined,
      face: Face ? <Face id={p.id} /> : undefined,
      updatedAt: p.updatedAt,
      tag: isFolder ? 'DIR' : (type?.label ?? 'Page').toUpperCase(),
      kind: pKind,
      tags: tagMap[`${pKind}/${p.id}`],
      group: isFolder ? 0 : 1,
      target: isFolder
    }
  }

  const items = useMemo<ShellItem[]>(() => {
    if (flat) return allFiles.map((a) => fileToShellItem(a, true))
    return [...kids.map((p) => pageToShellItem(p, false)), ...files.map((a) => fileToShellItem(a, false))]
  }, [kids, files, typesById, counts, tagMap, only, byId, flat, allFiles, inFolders])

  const allSearchItems = useMemo<ShellItem[]>(() => {
    if (flat) return items
    return [...allPages.map((p) => pageToShellItem(p, true)), ...allFiles.map((a) => fileToShellItem(a, true))]
  }, [allPages, allFiles, typesById, counts, tagMap, only, byId, flat, items, inFolders])

  const path = (
    <FolderPath
      trail={trail}
      current={currentFolder ? showName(currentFolder.title) : ''}
      up={folder ? parent : undefined}
      onPick={goTo}
      rename={currentFolder && !picker ? { value: currentFolder.title, onSave: (title) => void renamePage(currentFolder.id, title) } : undefined}
    />
  )
  const tools = (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      {path}
      <div className="flex shrink-0 items-center">
        <Button size="sm" variant="ghost" title="New folder" icon={<FolderPlus />} onClick={() => askNewFolder((id) => onOpen(id), folder)}>
          <span className="hidden sm:inline">Folder</span>
        </Button>
        <Button size="sm" variant="ghost" title="New page" icon={<FilePlus />} onClick={(e) => newPageMenu(e, types, (id) => onOpen(id), folder)}>
          <span className="hidden sm:inline">Page</span>
        </Button>
        <Button size="sm" variant="ghost" title="Add files" icon={<Upload />} onClick={() => void chooseFiles(folder)}>
          <span className="hidden sm:inline">Upload</span>
        </Button>
        {folder && currentFolder && <FavouriteButton pin={{ kind: 'folder', id: folder, label: currentFolder.title, icon: 'folder' }} size="xs" />}
        {folder && <CopyLinkButton kind="folder" id={folder} />}
        {!folder && (
          <Button size="sm" variant="ghost" title="Wiki index (all pages and folders)" icon={<BookOpen />} onClick={() => onOpen(INDEX_ID)}>
            <span className="hidden md:inline">{INDEX_TITLE}</span>
          </Button>
        )}
      </div>
    </div>
  )
  const navHeader = picker ? folder && !flat && path : (header ?? tools)

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).closest('button, [data-shell-item]')) return
        openMenu(e, 'New', folderNewItems(types, (id) => onOpen(id), folder, !only))
      }}
    >
      <KindShell
        layouts={['tiles', 'gallery', 'cards', 'deck', 'list']}
        id={flat ? 'choose.allFiles' : picker ? 'choose.files' : `pages.${folder ?? ''}`}
        inherit={picker ? undefined : 'pages'}
        sorts={flat ? NEWEST_FIRST : undefined}
        items={items}
        searchItems={allSearchItems}
        header={navHeader}
        current={current}
        pickable={!picker || Boolean(selectionBar)}
        selectionBar={selectionBar ?? ((picked, { selectAll, clear }) => (
          <div className="flex items-center gap-1.5 font-ui text-[11px]">
            <span className="border border-accent/50 bg-accent/10 px-2 py-0.5 text-accent">{picked.length} selected</span>
            <button type="button" onClick={selectAll} className="border border-line/60 px-2 py-0.5 text-dim hover:text-ink cursor-pointer">
              All ({items.length})
            </button>
            <button
              type="button"
              onClick={(e) => openMenu(e, `${picked.length} items`, tagItems(picked))}
              className="inline-flex items-center gap-1 border border-line/60 px-2 py-0.5 text-dim hover:border-accent/60 hover:text-accent cursor-pointer"
            >
              <Hash className="h-3 w-3" /> Tags
            </button>
            <button
              type="button"
              onClick={() => askMoveUnder(picked, clear)}
              className="inline-flex items-center gap-1 border border-line/60 px-2 py-0.5 text-dim hover:border-accent/60 hover:text-accent cursor-pointer"
            >
              <FolderInput className="h-3 w-3" /> Move
            </button>
            <button
              type="button"
              onClick={() => confirmBulkDelete(picked, clear)}
              className="inline-flex items-center gap-1 border border-line/60 px-2 py-0.5 text-dim hover:border-alert/60 hover:text-alert cursor-pointer"
            >
              <Trash2 className="h-3 w-3" /> Delete
            </button>
            <button type="button" onClick={clear} title="Clear selection (Esc)" className="p-0.5 text-faint hover:text-ink cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        onOpen={(item) => {
          if (!filesById.has(item.key)) return goTo(item.key)
          onOpenFile(item.key)
        }}
        onMenu={(e, item, picked) => {
          if (picked.length > 1) return openMenu(e, `${picked.length} items`, bulkItems(picked))
          const file = filesById.get(item.key)
          if (file) return rowMenu('file', file.id, file.name, () => onOpenFile(file.id))(e)
          const p = byId.get(item.key)
          if (!p) return
          if (onMenu) onMenu(e, p)
          else rowMenu(pageKindOf(p.type), p.id, p.title, () => goTo(p.id))(e)
        }}
        onMove={(keys, target) => void moveEntries(keys, target)}
      />
    </div>
  )
}

