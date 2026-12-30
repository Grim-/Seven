import type { ReactNode } from 'react'
import { pageKindOf } from '@shared/types'
import { presentOf } from '../../registries/kinds'
import { entryLink, useData } from '../../store/data'
import { AssetMedia } from '../pictures/AssetMedia'
import { useEntryPreview } from './entryPreview'

/** Any entry's picture, filling whatever holds it: its kind's own thumbnail, else its picture, else `fallback`. */
export function EntryPicture({ kind, id, fallback }: { kind: string; id: string; fallback?: ReactNode }) {
  const { Thumb } = presentOf(kind)
  const page = useData((s) => {
    const found = s.pageById.get(id)
    return found && pageKindOf(found.type) === kind ? found : undefined
  })
  const preview = useEntryPreview(Thumb || page ? '' : entryLink(kind, id))
  if (Thumb) return <Thumb id={id} large />
  const image = page?.image ?? (preview && 'image' in preview ? preview.image : null)
  return image ? <AssetMedia id={image} thumb={320} className="h-full w-full" /> : <>{fallback}</>
}
