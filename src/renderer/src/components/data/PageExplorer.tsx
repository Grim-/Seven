import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { BookOpen, File, FilePlus, FileText, Folder, FolderInput, FolderPlus, Hash, Trash2, Upload, X } from 'lucide-react'
import { FOLDER_TYPE, showName } from '@shared/ids'
import { pageKindOf, type AssetMeta, type PageMeta } from '@shared/types'
import { KindShell, TileIcon, openMenu, type ShellItem } from '../ui'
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
import { isTypingTarget, matchesKeybind } from '../../store/keybinds'

const VIEWABLE = VIEWABLE_MEDIA_KINDS
const INDEX_ID = 'all:wiki-index'
const INDEX_TITLE = 'Wiki index'

export function PageExplorer({ folder, header, tagMap: externalTagMap, onOpen, onOpenFile = onOpen, onMenu }: { folder: string | null; header?: ReactNode; tagMap?: Record<string, string[]>; onOpen: (id: string | null) => void; onOpenFile?: (id: string) => void; onMenu?: (e: React.MouseEvent, page: PageMeta) => void }) {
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
  const { kids, files, filesById, counts } = useMemo(() => {
    const counts = new Map<string, number>()
    const kids: PageMeta[] = []
    const files: AssetMeta[] = []
    for (const p of pages) {
      const parent = p.parent && byId.has(p.parent) ? p.parent : null
      if (parent) counts.set(parent, (counts.get(parent) ?? 0) + 1)
      if (parent === folder) kids.push(p)
    }
    for (const a of assets) {
      const parent = a.parent && byId.has(a.parent) ? a.parent : null
      if (parent) counts.set(parent, (counts.get(parent) ?? 0) + 1)
      if (parent === folder) files.push(a)
    }
    return { kids, files, filesById: new Map(files.map((a) => [a.id, a])), counts }
  }, [pages, byId, assets, folder])

  const currentFolder = folder ? (byId.get(folder) ?? null) : null
  const trail = useMemo(() => (folder ? ancestorsOf(folder, byId) : []), [folder, byId])
  const up = folder ? (currentFolder?.parent ?? null) : undefined
  const parent = up && byId.has(up) ? up : null

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (matchesKeybind('files.parentFolder', e) && (!isTypingTarget(e) || e.altKey || e.ctrlKey || e.metaKey)) {
        if (folder !== null) {
          e.preventDefault()
          onOpen(parent)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [folder, parent, onOpen])

  const items = useMemo<ShellItem[]>(() => {
    const list: ShellItem[] = kids.map((p) => {
      const isFolder = p.type === FOLDER_TYPE
      const pKind = pageKindOf(p.type)
      const type = p.type ? typesById.get(p.type) : undefined
      const inside = counts.get(p.id) ?? 0
      const Face = p.type ? presentOf(pKind).Face : undefined
      return {
        key: p.id,
        title: showName(p.title),
        subtitle: isFolder ? `${inside} inside` : type ? type.label : p.count ? `${p.count} item${p.count === 1 ? '' : 's'}` : p.summary,
        icon: isFolder ? <Folder className="h-4 w-4" /> : type ? <KindIcon name={type.icon} className="h-4 w-4" /> : <FileText className="h-4 w-4" />,
        tile: isFolder ? <TileIcon shape="folder" /> : <TileIcon shape="page" glyph={type ? <KindIcon name={type.icon} /> : undefined} />,
        thumb: p.image ? <AssetMedia id={p.image} thumb={320} className="h-full w-full" /> : undefined,
        face: Face ? <Face id={p.id} /> : undefined,
        updatedAt: p.updatedAt,
        tag: isFolder ? 'DIR' : (type?.label ?? 'Page').toUpperCase(),
        kind: pKind,
        tags: tagMap[`${pKind}/${p.id}`],
        group: isFolder ? 0 : 1,
        target: isFolder
      }
    })
    for (const a of files) {
      const ext = (/\.([A-Za-z0-9]{1,5})$/.exec(a.name)?.[1] ?? a.kind).toUpperCase()
      list.push({
        key: a.id,
        title: a.name,
        subtitle: `${a.kind}, ${Math.max(1, Math.round(a.size / 1024))} KB`,
        icon: <File className="h-4 w-4" />,
        tile: <TileIcon shape="file" label={ext} />,
        tag: ext,
        kind: a.kind,
        tags: tagMap[`file/${a.id}`],
        thumb: VIEWABLE.includes(a.kind) ? <AssetMedia id={a.id} thumb={320} className="h-full w-full" /> : undefined,
        updatedAt: a.createdAt,
        group: 2
      })
    }
    return list
  }, [kids, files, typesById, counts, tagMap])

  const navHeader = header ?? (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <FolderPath
        trail={trail}
        current={currentFolder ? showName(currentFolder.title) : ''}
        up={folder ? parent : undefined}
        onPick={onOpen}
        rename={currentFolder ? { value: currentFolder.title, onSave: (title) => void renamePage(currentFolder.id, title) } : undefined}
      />
      <div className="flex items-center gap-1 border-l border-line/40 pl-2">
        <button
          type="button"
          title="New folder"
          onClick={() => askNewFolder((id) => onOpen(id), folder)}
          className="flex items-center gap-1 border border-line/50 tone-well-40 px-1.5 py-0.5 font-label text-[10px] font-bold caps-5 text-dim hover:border-accent/60 hover:text-ink transition-colors"
        >
          <FolderPlus className="h-3 w-3 text-accent-soft" />
          <span className="hidden sm:inline">Folder</span>
        </button>
        <button
          type="button"
          title="New page"
          onClick={(e) => newPageMenu(e, types, (id) => onOpen(id), folder)}
          className="flex items-center gap-1 border border-line/50 tone-well-40 px-1.5 py-0.5 font-label text-[10px] font-bold caps-5 text-dim hover:border-accent/60 hover:text-ink transition-colors"
        >
          <FilePlus className="h-3 w-3 text-accent-soft" />
          <span className="hidden sm:inline">Page</span>
        </button>
        <button
          type="button"
          title="Add files"
          onClick={() => void chooseFiles(folder)}
          className="flex items-center gap-1 border border-line/50 tone-well-40 px-1.5 py-0.5 font-label text-[10px] font-bold caps-5 text-dim hover:border-accent/60 hover:text-ink transition-colors"
        >
          <Upload className="h-3 w-3 text-accent-soft" />
          <span className="hidden sm:inline">Upload</span>
        </button>
        {folder && currentFolder && <FavouriteButton pin={{ kind: 'folder', id: folder, label: currentFolder.title, icon: 'folder' }} size="xs" />}
        {folder && <CopyLinkButton kind="folder" id={folder} />}
        {!folder && (
          <button
            type="button"
            title="Wiki index (all pages and folders)"
            onClick={() => onOpen(INDEX_ID)}
            className="flex items-center gap-1 border border-line/40 tone-well-40 px-1.5 py-0.5 font-label text-[10px] font-bold caps-5 text-dim hover:border-accent/60 hover:text-ink transition-colors"
          >
            <BookOpen className="h-3 w-3 text-accent-soft" />
            <span className="hidden md:inline">{INDEX_TITLE}</span>
          </button>
        )}
      </div>
    </div>
  )

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).closest('button, [data-shell-item]')) return
        openMenu(e, 'New', folderNewItems(types, (id) => onOpen(id), folder))
      }}
    >
      <KindShell
        layouts={['tiles', 'gallery', 'cards', 'deck', 'list']}
        id={`pages.${folder ?? ''}`}
        inherit="pages"
        items={items}
        header={navHeader}
        pickable
        selectionBar={(picked, { selectAll, clear }) => (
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
        )}
        onOpen={(item) => {
          if (!filesById.has(item.key)) return onOpen(item.key)
          onOpenFile(item.key)
        }}
        onMenu={(e, item, picked) => {
          if (picked.length > 1) return openMenu(e, `${picked.length} items`, bulkItems(picked))
          const file = filesById.get(item.key)
          if (file) return rowMenu('file', file.id, file.name, () => onOpenFile(file.id))(e)
          const p = byId.get(item.key)
          if (!p) return
          if (onMenu) onMenu(e, p)
          else rowMenu(pageKindOf(p.type), p.id, p.title, () => onOpen(p.id))(e)
        }}
        onMove={(keys, target) => void moveEntries(keys, target)}
      />
    </div>
  )
}

