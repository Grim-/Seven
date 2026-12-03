import type { ReactNode } from 'react'
import { ArrowUpToLine, File, FileText, Folder, FolderInput, Hash, Minus, Plus, Trash2, X } from 'lucide-react'
import { FOLDER_TYPE, isAssetId, showName } from '@shared/ids'
import { pageKindOf, type PageMeta } from '@shared/types'
import { askPick, askText, confirmDelete, type MenuItem } from '../ui'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { entryRef, useData } from '../../store/data'

const FOLDER_DELETE_PREVIEW_LIMIT = 15

export interface FolderDeletePreview {
  totalInside: number
  folders: number
  pages: number
  files: number
  items: { label: string; kind: 'folder' | 'page' | 'file' }[]
  extra: number
}

/** Collect recursive contents inside any folders in `ids` so the delete confirmation can list them clearly. */
export function collectFolderContents(ids: string[], maxItems = FOLDER_DELETE_PREVIEW_LIMIT): FolderDeletePreview {
  const { pages, assets } = useData.getState()
  const pageById = new Map(pages.map((p) => [p.id, p]))
  const childrenByParent = new Map<string, PageMeta[]>()
  for (const p of pages) {
    if (!p.parent) continue
    const list = childrenByParent.get(p.parent)
    if (list) list.push(p)
    else childrenByParent.set(p.parent, [p])
  }
  const assetsByParent = new Map<string, typeof assets>()
  for (const a of assets) {
    if (!a.parent) continue
    const list = assetsByParent.get(a.parent)
    if (list) list.push(a)
    else assetsByParent.set(a.parent, [a])
  }

  const rootFolders = ids.map((id) => pageById.get(id)).filter((p): p is PageMeta => Boolean(p && p.type === FOLDER_TYPE))
  const seenPages = new Set<string>()
  const seenAssets = new Set<string>()
  const items: { label: string; kind: 'folder' | 'page' | 'file' }[] = []
  let folders = 0
  let pageCount = 0
  let files = 0

  const walk = (folderId: string, prefix: string) => {
    const subPages = (childrenByParent.get(folderId) ?? []).slice().sort((a, b) => a.title.localeCompare(b.title))
    for (const child of subPages) {
      if (seenPages.has(child.id)) continue
      seenPages.add(child.id)
      const isDir = child.type === FOLDER_TYPE
      const label = prefix ? `${prefix} / ${showName(child.title)}` : showName(child.title)
      if (isDir) folders++
      else pageCount++
      if (items.length < maxItems) items.push({ label, kind: isDir ? 'folder' : 'page' })
      walk(child.id, label)
    }
    const subAssets = (assetsByParent.get(folderId) ?? []).slice().sort((a, b) => a.name.localeCompare(b.name))
    for (const asset of subAssets) {
      if (seenAssets.has(asset.id)) continue
      seenAssets.add(asset.id)
      files++
      const label = prefix ? `${prefix} / ${asset.name}` : asset.name
      if (items.length < maxItems) items.push({ label, kind: 'file' })
    }
  }

  for (const folder of rootFolders) {
    seenPages.add(folder.id)
    walk(folder.id, rootFolders.length > 1 ? showName(folder.title) : '')
  }

  const totalInside = folders + pageCount + files
  return { totalInside, folders, pages: pageCount, files, items, extra: Math.max(0, totalInside - items.length) }
}

/** Drop selected items that already live inside a selected folder so recursive folder deletion doesn't double-remove them. */
export function dedupeDeleteIds(ids: string[]): string[] {
  const { pages, assets } = useData.getState()
  const pageById = new Map(pages.map((p) => [p.id, p]))
  const assetById = new Map(assets.map((a) => [a.id, a]))
  const folderSet = new Set(ids.filter((id) => pageById.get(id)?.type === FOLDER_TYPE))
  if (!folderSet.size) return ids
  const insideSelectedFolder = (id: string): boolean => {
    let cur = isAssetId(id) ? (assetById.get(id)?.parent ?? null) : (pageById.get(id)?.parent ?? null)
    const guard = new Set<string>()
    while (cur && !guard.has(cur)) {
      if (folderSet.has(cur)) return true
      guard.add(cur)
      cur = pageById.get(cur)?.parent ?? null
    }
    return false
  }
  return ids.filter((id) => !insideSelectedFolder(id))
}

/** Build a clear confirmation body listing contained items (up to 15) whenever folders with contents are being deleted. */
export function folderDeleteWarning(ids: string[], intro: string): ReactNode {
  const info = collectFolderContents(ids)
  if (info.totalInside === 0) return intro
  const parts: string[] = []
  if (info.files) parts.push(`${info.files} file${info.files === 1 ? '' : 's'}`)
  if (info.pages) parts.push(`${info.pages} page${info.pages === 1 ? '' : 's'}`)
  if (info.folders) parts.push(`${info.folders} subfolder${info.folders === 1 ? '' : 's'}`)
  return (
    <div className="flex flex-col gap-2.5">
      <p>{intro}</p>
      <div className="border border-alert/45 bg-alert/[0.06] p-2.5">
        <div className="mb-1.5 font-label text-[10px] font-bold caps-12 text-alert">
          Also permanently deletes {parts.join(', ')} inside:
        </div>
        <ul className="flex max-h-52 flex-col gap-1 overflow-y-auto font-ui text-[11.5px] text-ink/90">
          {info.items.map((item, idx) => (
            <li key={`${item.kind}:${idx}:${item.label}`} className="flex items-center gap-1.5">
              {item.kind === 'folder' ? (
                <Folder className="h-3 w-3 shrink-0 text-accent-soft" />
              ) : item.kind === 'page' ? (
                <FileText className="h-3 w-3 shrink-0 text-dim" />
              ) : (
                <File className="h-3 w-3 shrink-0 text-dim" />
              )}
              <span className="min-w-0 truncate">{item.label}</span>
            </li>
          ))}
        </ul>
        {info.extra > 0 && (
          <div className="mt-1.5 border-t border-alert/25 pt-1 font-ui text-[11px] text-dim">
            … and {info.extra} more item{info.extra === 1 ? '' : 's'}
          </div>
        )}
      </div>
    </div>
  )
}

export function confirmBulkDelete(ids: string[], onDone?: () => void): void {
  const roots = dedupeDeleteIds(ids)
  const label = roots.length === 1 ? '1 item' : `${roots.length} items`
  const message = folderDeleteWarning(
    roots,
    "The selected items and everything inside any selected folders will be permanently deleted. This can't be undone."
  )
  confirmDelete(
    `Delete ${label}?`,
    message,
    () => Promise.all(roots.map((id) => engine('library.remove', { entry: entryOf(id) }))),
    onDone
  )
}

function entryOf(id: string): string {
  if (isAssetId(id)) return `file/${id}`
  return entryRef(pageKindOf(useData.getState().pages.find((p) => p.id === id)?.type), id)
}

export function moveEntries(ids: string[], parent: string | null): Promise<void> {
  return Promise.all(ids.filter((id) => id !== parent).map((id) => (isAssetId(id) ? engine('data.assets.move', { id, parent }) : engine('data.pages.move', { id, parent })))).then(
    () => undefined,
    failed(ids.length === 1 ? 'Could not move it' : 'Could not move them')
  )
}

const words = (text: string) => text.split(/[\s,]+/).map((t) => t.replace(/^#/, '').trim().toLowerCase()).filter(Boolean)

function retag(ids: string[], add: string[], remove: string[]): Promise<void> {
  const drop = new Set(remove)
  return Promise.all(
    ids.map(async (id) => {
      const entry = entryOf(id)
      const now = await engine('tags.of', { entry })
      await engine('tags.set', { entry, tags: [...new Set([...now, ...add])].filter((t) => !drop.has(t)) })
    })
  ).then(() => undefined, failed('Could not tag'))
}

export function tagItems(ids: string[]): MenuItem[] {
  const what = `${ids.length} item${ids.length === 1 ? '' : 's'}`
  return [
    { label: 'Add tags…', icon: <Plus />, onSelect: () => askText(`Add tags to ${what}`, 'Separate with spaces or commas', '', (text) => retag(ids, words(text), [])) },
    { label: 'Remove tags…', icon: <Minus />, onSelect: () => askText(`Remove tags from ${what}`, 'Separate with spaces or commas', '', (text) => retag(ids, [], words(text))) }
  ]
}

export function askMoveUnder(ids: string[], then?: (parent: string | null) => void): void {
  const picked = new Set(ids)
  const targets = useData
    .getState()
    .pages.filter((p: PageMeta) => !picked.has(p.id))
    .sort((a, b) => a.title.localeCompare(b.title))
  if (!targets.length) return
  const options = targets.map((t) => ({
    value: t.id,
    label: showName(t.title),
    group: t.type === 'folder' ? 'Folders' : 'Pages'
  }))
  askPick('Move under…', options, (targetId) => moveEntries(ids, targetId).then(() => then?.(targetId)), 'Filter folders or pages…')
}

export function bulkItems(ids: string[], options: { onMoved?: (parent: string | null) => void; onClear?: () => void } = {}): MenuItem[] {
  return [
    { label: 'Tags', icon: <Hash />, children: tagItems(ids) },
    { label: 'Move under…', icon: <FolderInput />, onSelect: () => askMoveUnder(ids, options.onMoved) },
    { label: 'Move to top level', icon: <ArrowUpToLine />, onSelect: () => void moveEntries(ids, null).then(() => options.onMoved?.(null)) },
    ...(options.onClear ? [{ label: 'Clear selection', icon: <X />, onSelect: options.onClear }] : []),
    { label: '', separator: true },
    {
      label: `Delete ${ids.length}…`,
      icon: <Trash2 />,
      danger: true,
      onSelect: () => confirmBulkDelete(ids, options.onClear)
    }
  ]
}
