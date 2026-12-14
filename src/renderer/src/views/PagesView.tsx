import { usePlaces } from '../store/places'
import { FOLDER_TYPE, showName } from '@shared/ids'
import { useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import MiniSearch from 'minisearch'
import { ArrowUpToLine, BookOpen, ChevronDown, ChevronRight, Download, File, Folder, FolderInput, FolderOpen, FolderPlus, Hash, History, Plus, Star, Trash2, Upload, X } from 'lucide-react'
import { pageKindOf, type LibrarySection, type PageMeta } from '@shared/types'
import { AddressPane, Button, DropOverlay, EmptyState, ListPane, ListToggle, MainPane, PaneHeader, ReadingPane, Split, TokenFilterInput, VirtualList, openMenu, parseTokenFilter, type MenuItem } from '../components/ui'
import { openPortableImportFromFiles } from '../components/portability/portabilityStore'
import { useFileDrop } from '../lib/useFileDrop'
import { dropFiles } from '../lib/dropFiles'
import { askNewFolder, folderNewItems, newPageMenu, renamePage, usePageTypes } from '../components/data/PageView'
import { ancestorsOf, findPage, useData, type DataSelection } from '../store/data'
import { FolderPath } from '../components/data/FolderPath'
import { useApp } from '../store/app'
import { engine, on } from '../lib/ipc'
import { KindIcon, onLibraryChange } from '../lib/library'
import { presentOf } from '../registries/kinds'
import { GeneratedPage } from '../components/data/kindUis'
import { PageExplorer } from '../components/data/PageExplorer'
import { cn } from '../lib/cn'
import { failed } from '../lib/notify'
import type { TrayPin } from '@shared/types'
import { FavouriteButton, isFileFavouriteKind, useFavourites, whenFavouriteExists } from '../lib/favourites'
import { recordOpenedFile, useRecentFiles } from '../lib/recentData'
import { entryMenuAt, exportMenuAt, kindMenuAt } from './data/entryMenu'
import { CopyLinkButton } from '../components/data/CopyLinkButton'
import { pickWith } from '../lib/picking'
import { dragEntries, droppedEntries, isEntryDrag } from '../lib/entryDrag'
import { askMoveUnder, bulkItems, confirmBulkDelete, moveEntries, tagItems } from '../components/data/bulkMenu'
import { isTypingTarget, matchesKeybind } from '../store/keybinds'
import { showInData } from '../lib/library'
import { transitionView } from '../lib/viewTransition'
import { useListPrefs } from '../lib/listPrefs'
import { useCompactLayout } from '../lib/form'
import { noteFailure } from '../store/problems'
import { useViewSearch } from '../store/viewSearch'

const ROOT = ''
const INDEX_ID = 'all:wiki-index'
const INDEX_TITLE = 'Wiki index'
const SEVEN = '__seven'

type Special = { id: string; title: string; summary: string }

function useSpecials(): Special[] {
  const list = useTree((s) => s.specials)
  useEffect(() => {
    const load = () =>
      void engine('library.guides')
        .then((specials) => useTree.setState({ specials }))
        .catch(failed('Could not load the Seven pages'))
    load()
    return onLibraryChange(load)
  }, [])
  return list
}
const INDENT = 14

const ALL = '__all'
const BY_TAG = '__tags'
const FAVOURITES = '__favs'
const RECENT = '__recent'
const FILES_ROOT = '__files'

interface TreeState {
  specials: Special[]
  selected: string | null
  open: Record<string, true>
  shut: Record<string, true>
  tab: string
  picked: string[]
  anchor: string | null
  select: (id: string | null) => void
  toggle: (id: string, on?: boolean) => void
  toggleShut: (id: string) => void
  reveal: (ids: string[]) => void
  setTab: (tab: string) => void
  setPicked: (picked: string[], anchor?: string | null) => void
}

const useTree = create<TreeState>((set) => ({
  specials: [],
  selected: null,
  open: {},
  shut: { [FAVOURITES]: true, [RECENT]: true },
  tab: ALL,
  picked: [],
  anchor: null,
  select: (selected) => set({ selected }),
  toggleShut: (id) =>
    set((s) => {
      const shut = { ...s.shut }
      if (shut[id]) delete shut[id]
      else shut[id] = true
      return { shut }
    }),
  setTab: (tab) => set({ tab }),
  setPicked: (picked, anchor) => set((s) => ({ picked, anchor: anchor === undefined ? s.anchor : anchor })),
  toggle: (id, on) =>
    set((s) => {
      const open = { ...s.open }
      if (on ?? !open[id]) open[id] = true
      else delete open[id]
      return { open }
    }),
  reveal: (ids) => set((s) => ({ open: { ...s.open, ...Object.fromEntries(ids.map((id) => [id, true as const])) } }))
}))

const TREE_PLACE = 'pages.tree'

function restoreTree(places: Record<string, unknown>): void {
  const saved = places[TREE_PLACE] as { selected?: unknown; open?: unknown; shut?: unknown; tab?: unknown } | undefined
  if (!saved) return
  useTree.setState({
    ...(typeof saved.selected === 'string' || saved.selected === null ? { selected: saved.selected } : {}),
    ...(saved.open && typeof saved.open === 'object' ? { open: saved.open as Record<string, true> } : {}),
    ...(saved.shut && typeof saved.shut === 'object' ? { shut: saved.shut as Record<string, true> } : {}),
    ...(typeof saved.tab === 'string' ? { tab: saved.tab } : {})
  })
}

if (usePlaces.getState().loaded) restoreTree(usePlaces.getState().places)
usePlaces.subscribe((s, prev) => s.loaded && !prev.loaded && restoreTree(s.places))
useTree.subscribe((s, prev) => {
  if (s.selected !== prev.selected || s.open !== prev.open || s.shut !== prev.shut || s.tab !== prev.tab) {
    usePlaces.getState().save(TREE_PLACE, { selected: s.selected, open: s.open, shut: s.shut, tab: s.tab })
  }
})

function useTagMap(): Record<string, string[]> {
  const [map, setMap] = useState<Record<string, string[]>>({})
  useEffect(() => {
    const load = () =>
      void engine('tags.map')
        .then(setMap)
        .catch(noteFailure('library', 'Could not load the tags'))
    load()
    const offTags = on('tags.changed', load)
    const offLibrary = onLibraryChange(load)
    return () => {
      offTags()
      offLibrary()
    }
  }, [])
  return map
}

function SectionHead({ icon, label, count, open, first, onToggle }: { icon: React.ReactNode; label: string; count: number; open: boolean; first: boolean; onToggle: () => void }) {
  return (
    <div className={first ? undefined : 'mt-1.5 border-t border-line/30 pt-1.5'}>
      <button onClick={onToggle} className="flex w-full items-center gap-1.5 py-1 pl-1 pr-2 text-left text-[13px] text-ink/80 hover:bg-ink/[0.03]">
        <span className="flex h-4 w-4 shrink-0 items-center justify-center text-dim">{open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}</span>
        {icon}
        <span className="flex-1 truncate">{label}</span>
        <span className="shrink-0 font-ui text-[10px] text-faint">{count}</span>
      </button>
    </div>
  )
}

type Line = { key: string; node: () => React.ReactNode }

function useKindIcons(): Record<string, string> {
  const [icons, setIcons] = useState<Record<string, string>>({})
  useEffect(() => {
    void engine('library.kindInfo')
      .then((list) => setIcons(Object.fromEntries(list.map((k) => [k.kind, k.icon]))))
      .catch(noteFailure('library', 'Could not load the kind icons'))
  }, [])
  return icons
}

function childrenMap(pages: PageMeta[]): Map<string, PageMeta[]> {
  const ids = new Set(pages.map((p) => p.id))
  const map = new Map<string, PageMeta[]>()
  for (const p of pages) {
    const key = p.parent && ids.has(p.parent) ? p.parent : ROOT
    const list = map.get(key) ?? []
    list.push(p)
    map.set(key, list)
  }
  return map
}



export function useOpenPage(): { id: string; title: string; kind: string } | null {
  const selected = useTree((s) => s.selected)
  const specials = useTree((s) => s.specials)
  const page = useData((s) => (selected ? s.pages.find((p) => p.id === selected) : undefined))
  if (!selected) return null
  if (page) return { id: page.id, title: page.title, kind: pageKindOf(page.type) }
  if (selected === INDEX_ID) return { id: INDEX_ID, title: INDEX_TITLE, kind: 'page' }
  const special = specials.find((x) => x.id === selected)
  return special ? { id: special.id, title: special.title, kind: 'page' } : null
}

export function showPage(id: string | null): void {
  useTree.getState().select(id)
  useApp.getState().setView('pages')
}

export function PagesBrowser({ section, select: selectData, onBack }: { section: LibrarySection; select: (s: DataSelection | null) => void; onBack?: () => void }) {
  useEffect(() => {
    const state = useData.getState()
    if (!state.pages.length && !state.assets.length) {
      void state.refresh().catch(noteFailure('library', 'Could not refresh the library'))
    }
  }, [])
  const pages = useData((s) => s.pages)
  const byId = useData((s) => s.pageById)
  const assets = useData((s) => s.assets)
  const assetsById = useData((s) => s.assetById)
  const { selected, open, shut, tab, picked, anchor, select, toggle, toggleShut, reveal, setTab, setPicked } = useTree()
  const tagMap = useTagMap()
  const icons = useKindIcons()
  const types = usePageTypes()
  const [filter, setFilter] = useState('')
  useViewSearch({
    id: 'pages-sidebar',
    label: 'Files',
    placeholder: 'Filter files, type:image, or #tag…',
    query: filter,
    setQuery: setFilter,
    priority: 1
  })
  const [typeFilters, setTypeFilters] = useState<string[]>([])
  const [tagFilters, setTagFilters] = useState<string[]>([])
  const [dragging, setDragging] = useState<string[]>([])
  const [over, setOver] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)

  const tree = useMemo(() => childrenMap(pages), [pages])
  const current = selected ? (byId.get(selected) ?? null) : null
  const specials = useSpecials()
  const special = selected && !current ? (specials.find((s) => s.id === selected) ?? null) : null
  const path = useMemo(() => (current ? ancestorsOf(current.id, byId) : []), [current, byId])
  const currentAsset = selected && !current && !special ? (assetsById.get(selected) ?? null) : null
  const assetParent = currentAsset?.parent && byId.has(currentAsset.parent) ? currentAsset.parent : null
  const assetTrail = useMemo(() => (assetParent ? ancestorsOf(assetParent, byId) : []), [assetParent, byId])
  const placesLoaded = usePlaces((s) => s.loaded)

  useEffect(() => {
    if (!placesLoaded) return
    if (currentAsset) return recordOpenedFile('file', currentAsset.id)
    if (current) return recordOpenedFile(pageKindOf(current.type), current.id)
  }, [placesLoaded, currentAsset?.id, current?.id, current?.type])

  useEffect(() => {
    if (path.length) reveal(path.map((p) => p.id))
    if (assetTrail.length) reveal(assetTrail.map((p) => p.id))
    if (assetParent) reveal([assetParent])
  }, [current?.id, currentAsset?.id])

  const { tagList, pagesByTag, untaggedPages } = useMemo(() => {
    const byTag = new Map<string, PageMeta[]>()
    const untagged: PageMeta[] = []
    for (const p of pages) {
      const tags = tagMap[`${pageKindOf(p.type)}/${p.id}`] ?? []
      if (!tags.length) {
        untagged.push(p)
        continue
      }
      for (const t of tags) {
        const list = byTag.get(t) ?? []
        list.push(p)
        byTag.set(t, list)
      }
    }
    const list = [...byTag.entries()]
      .map(([t, arr]) => [t, arr.length] as [string, number])
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    return { tagList: list, pagesByTag: byTag, untaggedPages: untagged }
  }, [pages, tagMap])
  const order = useMemo(() => {
    const out: string[] = []
    const walk = (list: PageMeta[]) => {
      for (const p of list) {
        out.push(p.id)
        walk(tree.get(p.id) ?? [])
      }
    }
    walk(tree.get(ROOT) ?? [])
    return out
  }, [tree])
  const pickedSet = useMemo(() => new Set(picked), [picked])

  useEffect(() => {
    if (tab !== ALL && tab !== BY_TAG && !tagList.some(([t]) => t === tab)) setTab(ALL)
  }, [tab, tagList])

  useEffect(() => {
    const live = picked.filter((id) => byId.has(id))
    if (live.length !== picked.length) setPicked(live)
  }, [byId])

  const click = (e: React.MouseEvent, p: PageMeta) => {
    const next = pickWith(e, p.id, { picked, anchor, selected: selected && byId.has(selected) ? selected : null, order })
    if (next) return setPicked(next.picked, next.anchor)
    setPicked([], p.id)
    select(p.id)
  }

  const availableTypes = useMemo(() => {
    const counts = new Map<string, { id: string; count: number; isAsset: boolean }>()
    const bump = (id: string, isAsset: boolean) => {
      const prev = counts.get(id)
      counts.set(id, { id, count: (prev?.count ?? 0) + 1, isAsset })
    }
    for (const p of pages) {
      const k = pageKindOf(p.type)
      if (k !== 'folder') bump(k, false)
    }
    for (const a of assets) bump(a.kind, true)
    return [...counts.values()].sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
  }, [pages, assets])

  const assetKindSet = useMemo(() => new Set(availableTypes.filter((t) => t.isAsset).map((t) => t.id)), [availableTypes])
  const inlineFilters = useMemo(() => parseTokenFilter(filter), [filter])

  const q = inlineFilters.text
  const activeTypes = useMemo(() => [...new Set([...typeFilters, ...inlineFilters.types])], [typeFilters, inlineFilters.types])
  const activeTags = useMemo(() => [...new Set([...tagFilters, ...inlineFilters.tags])], [tagFilters, inlineFilters.tags])
  const activePageTypes = useMemo(() => activeTypes.filter((t) => !assetKindSet.has(t)), [activeTypes, assetKindSet])
  const activeAssetTypes = useMemo(() => activeTypes.filter((t) => assetKindSet.has(t)), [activeTypes, assetKindSet])
  const hasTypeFilter = activeTypes.length > 0
  const hasTagFilter = activeTags.length > 0
  const hasAnyPill = hasTypeFilter || hasTagFilter

  const matchedAssets = useMemo(() => {
    if (!activeAssetTypes.length) return []
    return assets
      .filter((a) => {
        if (!activeAssetTypes.includes(a.kind)) return false
        if (hasTagFilter) {
          const aTags = (tagMap[`file/${a.id}`] ?? []).map((x) => x.toLowerCase())
          if (!activeTags.every((t) => aTags.includes(t))) return false
        }
        return !q || a.name.toLowerCase().includes(q)
      })
      .sort((a, b) => b.createdAt - a.createdAt)
  }, [assets, activeAssetTypes, hasTagFilter, activeTags, tagMap, q])

  const searchIndex = useMemo(() => {
    const index = new MiniSearch<{ id: string; title: string }>({
      fields: ['title'],
      searchOptions: { prefix: (t) => t.length > 2, fuzzy: (t) => (t.length > 3 ? 0.2 : false), combineWith: 'AND' }
    })
    index.addAll(pages.map((p) => ({ id: p.id, title: p.title })))
    return index
  }, [pages])

  const visible = useMemo(() => {
    if (!q && !hasAnyPill) return null
    const keep = new Set<string>()
    const expand = new Set<string>()
    let matches = 0
    // Always keep folders visible as drop targets even when filtering by type, tag, or search text.
    for (const p of pages) {
      if (p.type !== 'folder') continue
      keep.add(p.id)
      for (const a of ancestorsOf(p.id, byId)) keep.add(a.id)
    }
    if (hasTypeFilter && activePageTypes.length === 0) return { keep, expand, matches }
    const near = new Set<string>()
    if (q.length > 2) {
      for (const r of searchIndex.search(q)) near.add(String(r.id))
    }
    for (const p of pages) {
      const k = pageKindOf(p.type)
      if (activePageTypes.length && !activePageTypes.includes(k)) continue
      if (hasTagFilter) {
        const pTags = (tagMap[`${k}/${p.id}`] ?? []).map((x) => x.toLowerCase())
        if (!activeTags.every((t) => pTags.includes(t))) continue
      }
      if (q && !p.title.toLowerCase().includes(q) && !near.has(p.id)) continue
      matches++
      keep.add(p.id)
      for (const a of ancestorsOf(p.id, byId)) {
        keep.add(a.id)
        expand.add(a.id)
      }
    }
    return { keep, expand, matches }
  }, [q, hasAnyPill, hasTypeFilter, hasTagFilter, activePageTypes, activeTags, pages, byId, tagMap, searchIndex])

  const made = (parent: string | null) => (id: string) => {
    select(id)
    if (parent) toggle(parent, true)
  }

  const openLink = (kind: string, ref: string): boolean => {
    const key = ref.replace(/^"|"$/g, '').toLowerCase()
    if (kind === 'page' && (key === INDEX_ID || key === 'wiki_index' || key === INDEX_TITLE.toLowerCase())) {
      select(INDEX_ID)
      return true
    }
    const extra = kind === 'page' ? specials.find((s) => s.id === ref || s.title.toLowerCase() === key) : undefined
    if (extra) {
      select(extra.id)
      return true
    }
    const found = findPage(pages, ref, (p) => pageKindOf(p.type) === kind)
    if (!found) return false
    select(found.id)
    return true
  }

  const screenSelect = (s: DataSelection | null) => {
    if (!s) return select(null)
    if (byId.has(s.id) || s.kind === 'page') return select(s.id)
    showInData(s)
  }

  const pickedPages = picked.map((id) => byId.get(id)).filter((p): p is PageMeta => Boolean(p))
  const bulkTags = (e: React.MouseEvent) => openMenu(e, `${pickedPages.length} pages`, tagItems(picked))
  const bulkMove = () => askMoveUnder(picked)
  const bulkTop = () => void moveEntries(pickedPages.filter((p) => p.parent).map((p) => p.id), null)
  const bulkDelete = () => confirmBulkDelete(picked, () => setPicked([]))

  const menu = (e: React.MouseEvent, p: PageMeta) => {
    if (pickedSet.has(p.id) && picked.length > 1) {
      openMenu(e, `${picked.length} pages`, bulkItems(picked, { onClear: () => setPicked([]) }))
      return
    }
    const extra: MenuItem[] = [
      { label: 'Open', icon: <FolderOpen />, onSelect: () => select(p.id) },
      ...(p.type === 'folder'
        ? [
            { label: 'New here', icon: <Plus />, children: folderNewItems(types, made(p.id), p.id) }
          ]
        : []),
      ...(p.parent ? [{ label: 'Move to top level', icon: <ArrowUpToLine />, onSelect: () => void moveEntries([p.id], null) }] : [])
    ]
    entryMenuAt(e, pageKindOf(p.type), p.id, p.title, extra)
  }

  const drop = (parent: string | null) => (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const ids = droppedEntries(e).filter((id) => id !== parent && (byId.get(id)?.parent ?? null) !== parent)
    setDragging([])
    setOver(null)
    if (!ids.length) return
    void moveEntries(ids, parent)
  }

  const pageLine = (p: PageMeta, depth: number): React.ReactNode => {
    const kids = tree.get(p.id) ?? []
    const expanded = Boolean(visible?.expand.has(p.id)) || Boolean(open[p.id])
    const kind = pageKindOf(p.type)
    return (
        <div
          draggable
          onDragStart={(e) => {
            const ids = pickedSet.has(p.id) ? picked : [p.id]
            dragEntries(e, ids)
            setDragging(ids)
          }}
          onDragEnd={() => {
            setDragging([])
            setOver(null)
          }}
          onDragOver={(e) => {
            if (!isEntryDrag(e) || dragging.includes(p.id)) return
            e.preventDefault()
            e.stopPropagation()
            setOver(p.id)
          }}
          onDragLeave={() => over === p.id && setOver(null)}
          onDrop={drop(p.id)}
          onClick={(e) => click(e, p)}
          onContextMenu={(e) => menu(e, p)}
          style={{ paddingLeft: 4 + depth * INDENT }}
          data-on={pickedSet.has(p.id) || over === p.id || selected === p.id}
          data-drag={dragging.includes(p.id)}
          className={cn('shell-row group flex cursor-pointer items-center gap-1.5 py-1 pr-2 text-[13px]', pickedSet.has(p.id) || selected === p.id ? 'text-ink' : 'text-ink/80')}
        >
          <button
            onClick={(e) => {
              e.stopPropagation()
              if (kids.length) toggle(p.id)
            }}
            className={cn('flex h-4 w-4 shrink-0 items-center justify-center text-dim hover:text-ink', !kids.length && 'invisible')}
          >
            {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          </button>
          {kind === 'folder' ? (
            expanded ? <FolderOpen className={cn('h-3.5 w-3.5 shrink-0', selected === p.id ? 'text-accent' : 'text-accent-soft')} /> : <Folder className={cn('h-3.5 w-3.5 shrink-0', selected === p.id ? 'text-accent' : 'text-accent-soft')} />
          ) : (
            <KindIcon name={icons[kind] ?? 'file-text'} className={cn('h-3.5 w-3.5 shrink-0', selected === p.id ? 'text-accent' : 'text-dim')} />
          )}
          <span className={cn('min-w-0 flex-1 truncate', pickedSet.has(p.id) && 'shell-cursor')}>{showName(p.title)}</span>
          {kids.length > 0 && !expanded && <span className="shrink-0 font-ui text-[10px] text-faint">{kids.length}</span>}
        </div>
    )
  }

  const rawFavourites = useFavourites()
  const rawRecents = useRecentFiles()
  const favItems = useMemo(() => {
    const items = rawFavourites
      .filter((p) => Boolean(p.id) && isFileFavouriteKind(p.kind))
      .map((p) => {
        const id = p.id!
        const page = byId.get(id)
        const asset = assetsById.get(id)
        const kind = page ? pageKindOf(page.type) : asset ? 'file' : p.kind
        const label = page?.title ?? asset?.name ?? p.label
        return { kind, id, label, icon: kind === 'folder' ? 'folder' : kind === 'file' ? 'file' : (icons[kind] ?? p.icon), pin: p }
      })
    return q ? items.filter((i) => showName(i.label).toLowerCase().includes(q)) : items
  }, [rawFavourites, byId, assetsById, icons, q])

  const recentItems = useMemo(() => {
    const items: { kind: string; id: string; label: string; icon: string }[] = []
    for (const r of rawRecents) {
      const page = byId.get(r.id)
      const asset = assetsById.get(r.id)
      if (!page && !asset) continue
      const kind = page ? pageKindOf(page.type) : 'file'
      const label = page ? page.title : asset!.name
      items.push({ kind, id: r.id, label, icon: kind === 'folder' ? 'folder' : kind === 'file' ? 'file' : (icons[kind] ?? 'file-text') })
    }
    return q ? items.filter((i) => showName(i.label).toLowerCase().includes(q)) : items
  }, [rawRecents, byId, assetsById, icons, q])

  const lines: Line[] = []
  const openQuick = (item: { id: string; pin?: TrayPin }) => (item.pin ? whenFavouriteExists(item.pin, () => select(item.id)) : select(item.id))

  const quickRow = (item: { kind: string; id: string; label: string; icon: string; pin?: TrayPin }, prefix: string): Line => ({
    key: `${prefix}:${item.kind}:${item.id}`,
    node: () => (
      <button
        type="button"
        onClick={() => openQuick(item)}
        onContextMenu={(e) => entryMenuAt(e, item.kind, item.id, item.label, [{ label: 'Open', icon: <FolderOpen />, onSelect: () => openQuick(item) }])}
        style={{ paddingLeft: 4 + INDENT }}
        className={cn(
          'flex w-full items-center gap-1.5 border-l-2 py-1 pr-2 text-left text-[13px]',
          selected === item.id ? 'border-l-accent bg-accent/[0.08] text-ink' : 'border-l-transparent text-ink/80 hover:bg-ink/[0.03]'
        )}
      >
        {item.kind === 'folder' ? (
          <Folder className={cn('h-3.5 w-3.5 shrink-0', selected === item.id ? 'text-accent' : 'text-accent-soft')} />
        ) : item.kind === 'file' ? (
          <File className={cn('h-3.5 w-3.5 shrink-0', selected === item.id ? 'text-accent' : 'text-dim')} />
        ) : (
          <KindIcon name={item.icon} className={cn('h-3.5 w-3.5 shrink-0', selected === item.id ? 'text-accent' : 'text-dim')} />
        )}
        <span className="min-w-0 flex-1 truncate">{showName(item.label)}</span>
      </button>
    )
  })
  const addPage = (p: PageMeta, depth: number, prefix: string) => {
    if (visible && !visible.keep.has(p.id)) return
    lines.push({ key: `${prefix}/${p.id}`, node: () => pageLine(p, depth) })
    if (visible?.expand.has(p.id) || open[p.id]) for (const k of tree.get(p.id) ?? []) addPage(k, depth + 1, `${prefix}/${p.id}`)
  }
  const addSection = (key: string, icon: React.ReactNode, label: string, count: number, isOpen: boolean, onToggle: () => void) => {
    const first = lines.length === 0
    lines.push({ key: `section:${key}`, node: () => <SectionHead icon={icon} label={label} count={count} open={isOpen} first={first} onToggle={onToggle} /> })
    return isOpen
  }

  const roots = tree.get(ROOT) ?? []
  if (tab === ALL) {
    if (favItems.length > 0 && addSection(FAVOURITES, <Star className="h-3.5 w-3.5 shrink-0 text-accent" />, 'Favourites', favItems.length, !shut[FAVOURITES], () => toggleShut(FAVOURITES))) {
      for (const item of favItems) lines.push(quickRow(item, 'fav'))
    }
    if (recentItems.length > 0 && addSection(RECENT, <History className="h-3.5 w-3.5 shrink-0 text-dim" />, 'Recent', recentItems.length, !shut[RECENT], () => toggleShut(RECENT))) {
      for (const item of recentItems) lines.push(quickRow(item, 'recent'))
    }
    const showFilesHead = favItems.length > 0 || recentItems.length > 0 || matchedAssets.length > 0
    if (matchedAssets.length > 0 && addSection('__assets', <File className="h-3.5 w-3.5 shrink-0 text-secondary-ink" />, `Media / Files (${activeAssetTypes.join(', ')})`, matchedAssets.length, true, () => undefined)) {
      for (const a of matchedAssets) {
        lines.push(quickRow({ kind: 'file', id: a.id, label: a.name, icon: 'file' }, 'asset'))
      }
    }
    if ((!hasTypeFilter || activePageTypes.length > 0) && (!showFilesHead || addSection(FILES_ROOT, <FolderOpen className="h-3.5 w-3.5 shrink-0 text-dim" />, 'Files', roots.length, !shut[FILES_ROOT], () => toggleShut(FILES_ROOT)))) {
      for (const p of roots) addPage(p, showFilesHead ? 1 : 0, '')
    }
  }
  if (tab === BY_TAG) {
    for (const [t, n] of tagList) if (addSection(`tag:${t}`, <Hash className="h-3.5 w-3.5 shrink-0 text-dim" />, t, n, Boolean(q) || !shut[`tag:${t}`], () => toggleShut(`tag:${t}`))) for (const p of pagesByTag.get(t) ?? []) addPage(p, 1, `tag:${t}`)
    if (untaggedPages.length && addSection('tag:', <Hash className="h-3.5 w-3.5 shrink-0 text-faint" />, 'Untagged', untaggedPages.length, Boolean(q) || !shut['tag:'], () => toggleShut('tag:'))) for (const p of untaggedPages) addPage(p, 1, 'untagged')
  }
  if (tab !== ALL && tab !== BY_TAG) for (const p of pagesByTag.get(tab) ?? []) addPage(p, 0, `only:${tab}`)
  if (tab === ALL && specials.length > 0 && (!q || specials.some((s) => s.title.toLowerCase().includes(q))) && addSection(SEVEN, <BookOpen className="h-3.5 w-3.5 shrink-0 text-dim" />, 'Seven', specials.length, Boolean(q) || Boolean(open[SEVEN]), () => toggle(SEVEN)))
    for (const sp of specials.filter((s) => !q || s.title.toLowerCase().includes(q)))
      lines.push({
        key: `special:${sp.id}`,
        node: () => (
          <button
            title={sp.summary}
            onClick={() => select(sp.id)}
            style={{ paddingLeft: 4 + INDENT }}
            className={cn('flex w-full items-center gap-1.5 border-l-2 py-1 pr-2 text-left text-[13px]', selected === sp.id ? 'border-l-accent bg-accent/[0.08] text-ink' : 'border-l-transparent text-ink/70 hover:bg-ink/[0.03]')}
          >
            <span className="h-4 w-4 shrink-0" />
            <KindIcon name="file-text" className={cn('h-3.5 w-3.5 shrink-0', selected === sp.id ? 'text-accent' : 'text-faint')} />
            <span className="min-w-0 flex-1 truncate">{sp.title}</span>
          </button>
        )
      })
  const openPage = useOpenPage()
  const [listPrefs, saveList] = useListPrefs('pagesList', { open: true, width: 288 })
  const compact = useCompactLayout()
  useEffect(() => {
    if (compact) saveList({ open: false })
  }, [selected])
  const kind = current ? pageKindOf(current.type) : null
  const Screen = kind ? presentOf(kind).Screen : undefined
  const FileScreen = presentOf('file').Screen
  const fileDrop = useFileDrop((_, e, dropped) => void dropFiles(dropped, e.shiftKey, 'page'))

  return (
    <div className="relative h-full min-h-0" {...fileDrop.props}>
    <DropOverlay show={fileDrop.over} label="Drop to import into Pages" />
    <Split>
      <ListPane id="pages" open={listPrefs.open} width={listPrefs.width} min={200} max={640} reset={288} onWidth={(w) => saveList({ width: w })} onClose={() => saveList({ open: false })}>
      <aside className="panel-box flex h-full w-full flex-col">
        <PaneHeader title="Pages" titleHint="Top level" count={pages.length} onTitle={() => select(null)} onTitleMenu={(e) => kindMenuAt(e, section, selectData)} back={onBack ? { label: 'All kinds', onClick: onBack } : undefined}>
          <Button size="sm" variant="ghost" icon={<FolderPlus />} title="New folder" onClick={() => askNewFolder(made(null))} />
          <Button size="sm" variant="ghost" icon={<Plus />} title="New page" onClick={(e) => newPageMenu(e, types, made(null))} />
          <Button size="sm" variant="ghost" icon={<Upload />} title="Import into Pages" onClick={() => void openPortableImportFromFiles('page')} />
          <Button size="sm" variant="ghost" icon={<Download />} title="Export" onClick={(e) => exportMenuAt(e, section, openPage)} />
        </PaneHeader>
        <div className="px-2 pt-2">
          <TokenFilterInput
            value={filter}
            onChange={setFilter}
            types={typeFilters}
            onTypesChange={setTypeFilters}
            tags={tagFilters}
            onTagsChange={setTagFilters}
            typeOptions={availableTypes}
            tagOptions={tagList.map(([id, count]) => ({ id, count }))}
            placeholder="Filter by name, type:image, or #tag"
          />
          {picked.length > 0 && (
            <div className="mt-1.5 flex items-center gap-1 border border-secondary/40 bg-secondary/[0.06] px-1.5 py-1">
              <span className="flex-1 font-ui text-[10.5px] text-secondary">{picked.length} picked</span>
              <button title="Tags" onClick={bulkTags} className="flex h-6 w-6 items-center justify-center text-dim hover:text-accent cursor-pointer">
                <Hash className="h-3.5 w-3.5" />
              </button>
              <button title="Move under a page" onClick={bulkMove} className="flex h-6 w-6 items-center justify-center text-dim hover:text-accent cursor-pointer">
                <FolderInput className="h-3.5 w-3.5" />
              </button>
              <button title="Move to top level" onClick={bulkTop} className="flex h-6 w-6 items-center justify-center text-dim hover:text-accent cursor-pointer">
                <ArrowUpToLine className="h-3.5 w-3.5" />
              </button>
              <button title="Delete selected" onClick={bulkDelete} className="flex h-6 w-6 items-center justify-center text-dim hover:text-alert cursor-pointer">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <button title="Clear selection" onClick={() => setPicked([])} className="flex h-6 w-6 items-center justify-center text-dim hover:text-ink cursor-pointer">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
        <div
          ref={scroller}
          tabIndex={-1}
          onKeyDown={(e) => {
            if (isTypingTarget(e)) return
            if (matchesKeybind('files.selectAll', e)) {
              e.preventDefault()
              const visibleIds = visible ? order.filter((id) => visible.keep.has(id)) : order
              setPicked(visibleIds, visibleIds[0] ?? null)
            } else if (e.key === 'Escape' && picked.length) {
              e.preventDefault()
              setPicked([])
            }
          }}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto py-1.5 outline-none"
          onContextMenu={(e) => openMenu(e, 'Pages', folderNewItems(types, made(null)))}
          onDragOver={(e) => {
            if (!isEntryDrag(e)) return
            e.preventDefault()
            setOver(ROOT)
          }}
          onDrop={drop(null)}
        >
          <VirtualList count={lines.length} scroller={scroller} estimate={28} overscan={10} keyOf={(i) => lines[i].key}>
            {(i) => lines[i].node()}
          </VirtualList>
          {visible && visible.matches === 0 && <div className="px-3 py-1.5 text-[12px] text-faint">Nothing matches "{filter.trim()}".</div>}
          {(over === ROOT || dragging.some((id) => (byId.get(id)?.parent ?? null) !== null)) && (
            <div className={cn('mx-2 mt-2 border border-dashed px-2 py-2 text-center font-label text-[10.5px] caps-14 ', over === ROOT ? 'border-accent/60 text-accent' : 'border-line/50 text-faint')}>
              Drop here for the top level
            </div>
          )}
          <div className="min-h-6 flex-1" />
        </div>
      </aside>
      </ListPane>
      <MainPane id="page" className="flex-row">
      <ListToggle open={listPrefs.open} onToggle={() => saveList({ open: !listPrefs.open })} what="the pages list" />
      <section className="flex h-full min-w-0 flex-1 flex-col gap-2">
        {currentAsset ? (
          <div style={{ viewTransitionName: 'active-entry' }} className="flex h-full min-h-0 flex-1 flex-col">
            <ReadingPane className="p-0 flex-1">
              <AddressPane
                path={<FolderPath trail={assetTrail} current={currentAsset.name} up={assetParent} onPick={(id) => transitionView(() => select(id))} />}
                tools={
                  <>
                    <FavouriteButton pin={{ kind: 'file', id: currentAsset.id, label: currentAsset.name, icon: 'file' }} size="xs" />
                    <CopyLinkButton kind="file" id={currentAsset.id} />
                  </>
                }
              >
                {FileScreen ? (
                  <FileScreen
                    key={currentAsset.id}
                    kind="file"
                    id={currentAsset.id}
                    select={(s) => transitionView(() => select(s ? s.id : assetParent))}
                  />
                ) : (
                  <EmptyState title="No view">Could not display this file.</EmptyState>
                )}
              </AddressPane>
            </ReadingPane>
          </div>
        ) : current && current.type === FOLDER_TYPE ? (
          <PageExplorer key={current.id} folder={current.id} tagMap={tagMap} onOpen={(id) => transitionView(() => select(id))} onMenu={menu} />
        ) : current ? (
          <div style={{ viewTransitionName: 'active-entry' }} className="flex h-full min-h-0 flex-1 flex-col">
            <ReadingPane className="p-0 flex-1">
              <AddressPane
                path={<FolderPath trail={path} current={showName(current.title)} rename={{ value: current.title, onSave: (title) => void renamePage(current.id, title) }} onPick={(id) => transitionView(() => select(id))} />}
                tools={
                  <>
                    <FavouriteButton pin={{ kind: pageKindOf(current.type), id: current.id, label: current.title, icon: icons[pageKindOf(current.type)] ?? 'file-text' }} size="xs" />
                    <CopyLinkButton kind={pageKindOf(current.type)} id={current.id} />
                  </>
                }
              >
                {Screen ? <Screen key={kind} kind={kind!} id={current.id} select={screenSelect} /> : <EmptyState title="No view">This kind has no screen of its own.</EmptyState>}
              </AddressPane>
            </ReadingPane>
          </div>
        ) : special ? (
          <AddressPane
            path={
              <FolderPath trail={[{ id: INDEX_ID, title: INDEX_TITLE }, { id: null, title: 'Seven' }]} current={special.title} onPick={(id) => transitionView(() => select(id))}>
                <span className="ml-2 text-faint">generated, read only</span>
              </FolderPath>
            }
          >
            <GeneratedPage key={special.id} id={special.id} onEntry={openLink} />
          </AddressPane>
        ) : selected === INDEX_ID ? (
          <AddressPane
            path={
              <FolderPath trail={[]} current={INDEX_TITLE} onPick={(id) => transitionView(() => select(id))}>
                <span className="ml-2 text-faint">every folder and page</span>
              </FolderPath>
            }
          >
            <GeneratedPage id={INDEX_ID} onEntry={openLink} />
          </AddressPane>
        ) : (
          <PageExplorer folder={null} tagMap={tagMap} onOpen={(id) => transitionView(() => select(id))} onMenu={menu} />
        )}
      </section>
      </MainPane>
    </Split>
    </div>
  )
}
