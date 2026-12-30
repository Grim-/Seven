import { useMemo } from 'react'
import { Image } from 'lucide-react'
import { formatSpriteRef } from '@shared/spriteAtlas'
import type { AssetMeta } from '@shared/types'
import { KindShell, type ShellItem } from '../ui'
import { SpriteSliceCanvas } from '../pictures/AssetMedia'

/** The sprites cut from these sheets, each to pick on its own. */
export function SpritePicker({ sheets, current, onPick }: { sheets: AssetMeta[]; current: string | null; onPick: (ref: string) => void }) {
  const items = useMemo<ShellItem[]>(
    () =>
      sheets.flatMap((sheet) =>
        (sheet.atlas?.sprites ?? []).map((slice) => ({
          key: formatSpriteRef(sheet.id, slice.id),
          title: slice.name,
          subtitle: `${sheet.name}, ${slice.w}×${slice.h}`,
          icon: <Image className="h-4 w-4" />,
          thumb: (
            <span className="flex h-full w-full items-center justify-center p-3 pb-10">
              <SpriteSliceCanvas asset={sheet} slice={slice} bleedInset={sheet.atlas?.bleedInset ?? 0} className="h-full w-full" />
            </span>
          ),
          tags: slice.tags
        }))
      ),
    [sheets]
  )
  return <KindShell id="choose.sprites" layouts={['tiles', 'list']} items={items} current={current} onOpen={(item) => onPick(item.key)} empty="No sprites yet." />
}
