import { hitDetail, type LibraryHit, type LibrarySection } from '@shared/types'
import { showName } from '@shared/ids'
import { PictureStandIn } from '../components/ui/PictureStandIn'
import type { ShellItem, ShellLayout } from '../components/ui'
import { EntryPicture } from '../components/entries/EntryPicture'
import { presentOf } from '../registries/kinds'
import { KindIcon } from './library'

/** The layouts every list of entries offers, in Data and in the pickers. */
export const ENTRY_LAYOUTS: ShellLayout[] = ['tiles', 'cards', 'deck', 'list']

/** An entry as a `KindShell` item, with its own picture whatever its kind. */
export function kindItem(section: Pick<LibrarySection, 'kind' | 'icon'>, h: LibraryHit): ShellItem {
  const { Face } = presentOf(section.kind)
  const icon = <KindIcon name={section.icon} className="h-4 w-4" />
  return {
    key: h.id,
    title: showName(h.title),
    subtitle: [hitDetail(h), h.tags?.length ? `#${h.tags.join(' #')}` : ''].filter(Boolean).join(' · ') || undefined,
    excerpt: h.excerpt,
    icon,
    thumb: <EntryPicture kind={section.kind} id={h.id} fallback={<PictureStandIn icon={icon} />} />,
    face: Face ? <Face id={h.id} /> : undefined,
    kind: section.kind,
    tags: h.tags,
    updatedAt: h.at
  }
}
