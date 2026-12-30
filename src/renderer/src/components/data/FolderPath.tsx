import { Fragment, type ReactNode } from 'react'
import { ChevronRight, CornerLeftUp } from 'lucide-react'
import { showName } from '@shared/ids'
import { InlineEdit } from '../ui'

/** Where you are in Files, in plain words: press any folder on the way to go back to it. */
export function FolderPath({
  trail,
  current,
  rename,
  onPick,
  up,
  children
}: {
  trail: { id: string | null; title: string }[]
  current: string
  rename?: { value: string; onSave: (title: string) => void }
  onPick: (id: string | null) => void
  up?: string | null
  children?: ReactNode
}) {
  const atRoot = trail.length === 0 && !current
  return (
    <nav data-skin-surface="breadcrumb" className="flex min-w-0 items-center gap-1 font-ui text-[12px] text-dim">
      {up !== undefined && !atRoot && (
        <button type="button" title="Up a folder (Alt+Up)" onClick={() => onPick(up)} className="mr-1 shrink-0 cursor-pointer p-1 hover:text-accent">
          <CornerLeftUp className="h-3.5 w-3.5" />
        </button>
      )}
      {atRoot ? (
        <span className="font-semibold text-ink">Files</span>
      ) : (
        <button type="button" title="All files" onClick={() => onPick(null)} className="shrink-0 cursor-pointer hover:text-accent">
          Files
        </button>
      )}
      {trail.map((step, i) => (
        <Fragment key={step.id ?? `at-${i}`}>
          <ChevronRight className="h-3 w-3 shrink-0 text-faint" />
          {step.id === null ? (
            <span className="truncate">{showName(step.title)}</span>
          ) : (
            <button type="button" onClick={() => onPick(step.id)} className="min-w-0 cursor-pointer truncate hover:text-accent">
              {showName(step.title)}
            </button>
          )}
        </Fragment>
      ))}
      {current && (
        <>
          <ChevronRight className="h-3 w-3 shrink-0 text-faint" />
          {rename ? (
            <InlineEdit value={rename.value} shown={current} required title="Rename" onSave={rename.onSave} className="truncate font-semibold text-ink outline-none" />
          ) : (
            <span className="truncate font-semibold text-ink">{current}</span>
          )}
        </>
      )}
      {children}
    </nav>
  )
}
