import { useState } from 'react'
import { ArrowLeft, ChevronRight, Download, Plus, Trash2, Upload } from 'lucide-react'
import { showName } from '@shared/ids'
import type { LibrarySection } from '@shared/types'
import { Button, openMenu } from '../../components/ui'
import { openPortableImportFromFiles } from '../../components/portability/portabilityStore'
import { useEntryPreview } from '../../components/entries/entryPreview'
import { FavouriteButton } from '../../lib/favourites'
import { KindIcon } from '../../lib/library'
import type { DataSelection } from '../../store/data'
import { useActiveKindEntry } from '../../store/activeKindEntry'
import { kindUi } from '../../registries/kinds'
import { clearKind, deleteEntry, exportMenuAt, kindMenuAt } from './entryMenu'

export function KindHeader({ section, selected, select, lead, canBack, onBack }: { section: LibrarySection; selected: DataSelection; select: (s: DataSelection | null) => void; lead?: React.ReactNode; canBack?: boolean; onBack?: () => void }) {
  const ui = kindUi(section.kind)
  const atRoot = selected.id === 'all'
  const hasEntry = !atRoot && !selected.id.startsWith('_')
  const inEntry = !atRoot && !ui.whole
  const add = ui.add?.(section.kind, select)
  const [importing, setImporting] = useState(false)
  const Importer = ui.importer
  const under = ui.railUnder ? kindUi(ui.railUnder.kind).rail?.label : undefined
  const Trail = ui.trail
  const preview = useEntryPreview(hasEntry ? `@${section.kind}:${selected.id}` : '')
  const entryTitle = preview && !('missing' in preview) ? preview.title : selected.id
  const pin = hasEntry
    ? { kind: section.kind, id: selected.id, label: entryTitle, icon: section.icon }
    : { kind: section.kind, id: null, label: section.plural, icon: section.icon }
  const home = () => (ui.back ? ui.back(selected) : select({ kind: section.kind, id: 'all' }))
  const activeEntry = useActiveKindEntry((s) => s.entries[section.kind] ?? null)
  const openNow = activeEntry ?? ui.openEntry?.() ?? (hasEntry ? { id: selected.id, title: entryTitle } : null)
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-line/50 pb-2">
      {lead}
      {onBack && <Button size="sm" variant="ghost" icon={<ArrowLeft />} title="Back" disabled={!canBack} onClick={onBack} />}
      <KindIcon name={section.icon} className="h-5 w-5 shrink-0 text-accent" />
      <button onClick={home} onContextMenu={(e) => kindMenuAt(e, section, select)} className="font-label text-[13px] font-bold caps-20 text-ink hover:text-accent">
        {under ?? section.plural}
      </button>
      {inEntry ? <ChevronRight className="h-4 w-4 text-faint" /> : <span className="font-ui text-[11px] text-faint">{section.count}</span>}
      {!inEntry && <span className="min-w-0 flex-1 truncate text-[12px] text-dim">{section.description}</span>}
      {inEntry && <span className="flex min-w-0 flex-1">{Trail && <Trail id={selected.id} />}</span>}
      <FavouriteButton pin={pin} size="sm" className="text-faint" />
      {!inEntry && add && !ui.whole && (
        <Button size="sm" variant="primary" icon={<Plus />} onClick={add}>
          {ui.addLabel ?? `New ${section.label.toLowerCase()}`}
        </Button>
      )}
      {!inEntry && (section.importable || Importer) && (
        <Button
          size="sm"
          variant="ghost"
          icon={<Upload />}
          title={section.importable ? `Import into ${section.plural.toLowerCase()}` : (ui.importLabel ?? 'Add from JSON')}
          onClick={(e) => {
            if (section.importable && Importer) {
              openMenu(e, `Import ${section.plural.toLowerCase()}`, [
                { label: 'Import Card / JSON / Bundle…', icon: <Upload />, onSelect: () => void openPortableImportFromFiles(section.kind) },
                { label: ui.importLabel ?? 'Add from JSON…', onSelect: () => setImporting(true) }
              ])
            } else if (section.importable) {
              void openPortableImportFromFiles(section.kind)
            } else {
              setImporting(true)
            }
          }}
        />
      )}
      {importing && Importer && <Importer onClose={() => setImporting(false)} />}
      {(atRoot || hasEntry || openNow) && section.exportable && section.count > 0 && (
        <Button
          size="sm"
          variant="ghost"
          icon={<Download />}
          title={openNow ? `Export ${showName(openNow.title)}` : 'Export'}
          onClick={(e) => exportMenuAt(e, section, openNow ? { id: openNow.id, kind: section.kind, title: openNow.title } : null)}
        />
      )}
      {atRoot && section.removable && section.count > 0 && (
        <Button size="sm" variant="ghost" icon={<Trash2 />} title={`Delete all ${section.plural.toLowerCase()}`} onClick={() => clearKind(section)} />
      )}
      {hasEntry && section.removable && (
        <Button
          size="sm"
          variant="ghost"
          icon={<Trash2 />}
          title={`Delete ${showName(entryTitle)}`}
          onClick={() => deleteEntry(section, selected.id, entryTitle, () => select({ kind: section.kind, id: 'all' }))}
        />
      )}
    </div>
  )
}
