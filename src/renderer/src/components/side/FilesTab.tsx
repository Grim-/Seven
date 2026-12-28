import { useEffect } from 'react'
import { FOLDER_TYPE, showName } from '@shared/ids'
import { pageKindOf } from '@shared/types'
import { useData } from '../../store/data'
import { useSide } from '../../store/panel'
import { noteFailure } from '../../store/problems'
import { presentOf } from '../../registries/kinds'
import { LockedState, useLocked } from '../vault/Vault'
import { BackBar, EmptyState } from '../ui'
import { PageExplorer } from '../data/PageExplorer'

/** Files and pages in the side panel: a folder's list, or the picked file or page with a way back. */
export function FilesTab() {
  const locked = useLocked()
  const selected = useSide((s) => s.files)
  const select = useSide((s) => s.setFiles)
  const pages = useData((s) => s.pages)
  const assets = useData((s) => s.assets)
  useEffect(() => {
    void useData.getState().refresh().catch(noteFailure('library', 'Could not refresh files'))
  }, [])
  if (locked) return <div className="p-2.5"><LockedState what="Files and pages" /></div>

  if (!selected || selected.kind === 'folder') {
    const folderId = selected?.kind === 'folder' ? selected.id : null
    const parentFolder = folderId ? pages.find((p) => p.id === folderId)?.parent ?? null : null
    const validParent = parentFolder && pages.some((p) => p.id === parentFolder) ? parentFolder : null
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2 p-2.5">
        {folderId && (
          <BackBar
            onBack={() => select(validParent ? { kind: 'folder', id: validParent } : null)}
            kind={showName(pages.find((p) => p.id === folderId)?.title ?? 'Folder')}
          />
        )}
        <div className="flex min-h-0 flex-1 flex-col">
          <PageExplorer
            key={folderId ?? 'root'}
            folder={folderId}
            onOpen={(id) => {
              if (!id) return void select(null)
              const page = pages.find((p) => p.id === id)
              const kind = page?.type === FOLDER_TYPE ? 'folder' : pageKindOf(page?.type)
              select({ kind, id })
            }}
            onOpenFile={(id) => select({ kind: 'file', id })}
          />
        </div>
      </div>
    )
  }

  const rawParent =
    selected.kind === 'file'
      ? (assets.find((a) => a.id === selected.id)?.parent ?? null)
      : (pages.find((p) => p.id === selected.id)?.parent ?? null)
  const parentId = rawParent && pages.some((p) => p.id === rawParent) ? rawParent : null
  const parentLabel = parentId ? showName(pages.find((p) => p.id === parentId)?.title ?? 'Folder') : 'Files'
  const Screen = presentOf(selected.kind).Screen

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2.5">
      <BackBar onBack={() => select(parentId ? { kind: 'folder', id: parentId } : null)} kind={parentLabel} />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {Screen ? (
          <Screen key={`${selected.kind}/${selected.id}`} kind={selected.kind} id={selected.id} select={select} />
        ) : (
          <EmptyState title="No view">Could not display this item.</EmptyState>
        )}
      </div>
    </div>
  )
}
