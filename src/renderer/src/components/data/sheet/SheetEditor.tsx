import { useContext } from 'react'
import { Activity, Aperture, Clapperboard, Eye, ImagePlus, Plus, UserRound } from 'lucide-react'
import type { CharacterSheet } from '@shared/types'
import { showName } from '@shared/ids'
import { splitNpcRef } from '@shared/worldNpcs'
import { Button, InlineTitle, SaveState, Segmented } from '../../ui'
import { Markdown } from '../../chat/Markdown'
import { AssetMedia } from '../../pictures/AssetMedia'
import { generateImage } from '../../pictures/GenerateImageModal'
import { InsideSlateContext } from '../../entries/EntryCard'
import { pickPicture } from '../PicturePicker'
import { cn } from '../../../lib/cn'
import { openCharacterStudio } from '../../../lib/openCharacterStudio'
import { AddSystemSelect } from './AddSystemSelect'
import { characterAvatarOf } from '@shared/avatars'
import { useSheetDraft } from './useSheetDraft'
import { useSheetTabs } from './useSheetTabs'

export function SheetEditor({ start, compact: compactProp, only, campaign = null }: { start: CharacterSheet; compact?: boolean; only?: string[]; campaign?: string | null }) {
  const insideSlate = useContext(InsideSlateContext)
  const compact = compactProp ?? insideSlate
  const ctl = useSheetDraft(start)
  const tabs = useSheetTabs(ctl, { compact, campaign })
  const { draft: sheet, change, image, setPicture, preview } = ctl
  const expressionCount = Object.keys(characterAvatarOf(ctl.full)?.poses ?? {}).length

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-3.5 border-b border-line/40 pb-3">
        <button
          type="button"
          title={image ? 'Change portrait' : 'Add a portrait'}
          onClick={() => void pickPicture(image, { what: 'a character portrait', context: ctl.context }).then((r) => r && setPicture(r.id))}
          className="group/portrait relative h-16 w-16 shrink-0 overflow-hidden border border-line-strong tone-well-60 cursor-pointer"
        >
          {image ? (
            <AssetMedia id={image} autoPlay className={cn('h-full w-full object-cover', sheet.portraitFlipX && '-scale-x-100', sheet.portraitFlipY && '-scale-y-100')} />
          ) : (
            <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-faint group-hover/portrait:text-accent">
              <UserRound className="h-6 w-6" />
            </span>
          )}
          <span className="absolute inset-x-0 bottom-0 flex items-center justify-center tone-panel-75 py-0.5 font-label text-[8.5px] caps-5 text-accent opacity-0 group-hover/portrait:opacity-100">
            <ImagePlus className="h-2.5 w-2.5" />
          </span>
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="font-label text-[9.5px] caps-20 text-accent-soft">{splitNpcRef(start.id) ? 'World NPC' : 'Character'}</span>
            {ctl.changedTabs.length > 0 && (
              <span className="flex items-center gap-1 border border-accent bg-accent/20 px-1.5 py-px font-label text-[8.5px] font-bold caps-14 text-accent animate-pulse">
                <Activity className="h-2.5 w-2.5" />
                LIVE EDIT
              </span>
            )}
            <SaveState status={ctl.status} error={ctl.error} />
          </div>
          <InlineTitle value={showName(sheet.title)} onSave={(title) => change({ ...sheet, title })} className="text-[19px] font-bold leading-tight tracking-wide text-ink" />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-ui text-[10px] text-dim">
            <span>{sheet.fields.length} fields</span>
            {ctl.wornBy.length > 0 && <span>Worn by {ctl.wornBy.join(', ')}</span>}
            {tabs.systems.length > 0 && <span className="text-secondary">{tabs.systems.join(' + ')}</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            icon={<Aperture />}
            onClick={() =>
              void generateImage({ title: `Portrait for ${showName(sheet.title)}`, sourceAssetId: image ?? undefined, context: ctl.context }).then((r) => r && setPicture(r.id))
            }
            title="Generate character portrait using sheet fields"
          >
            Portrait
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Clapperboard />}
            onClick={() => void ctl.flush().then(() => openCharacterStudio(start.id))}
            title="Open this character in Character Studio"
          >
            Character Studio{expressionCount ? ` (${expressionCount})` : ''}
          </Button>
          <Button size="sm" variant="ghost" icon={<Plus />} onClick={tabs.startAddField}>
            Field
          </Button>
          <Button size="sm" variant="ghost" icon={<Eye />} onClick={ctl.togglePreview} title="View as an agent reads it">
            {preview !== null ? 'Sheet' : 'Read'}
          </Button>
        </div>
      </div>

      {preview === null && !only && (
        <div className="flex flex-wrap items-center gap-2.5">
          <Segmented
            value={tabs.tab}
            onChange={tabs.setTab}
            options={tabs.tabs.map(({ value, label }) => ({ value, label: ctl.changedTabs.includes(value) ? `${label} ●` : label }))}
          />
          <AddSystemSelect tabs={tabs} draft={sheet} />
        </div>
      )}

      {preview !== null ? (
        <div className="py-2 text-[13px]">
          <Markdown text={preview} />
        </div>
      ) : only ? (
        only.flatMap((id) => tabs.tabs.filter((t) => t.value === id).map((t) => <div key={t.value}>{t.body}</div>))
      ) : (
        tabs.tabs.find((t) => t.value === tabs.tab)?.body
      )}
    </div>
  )
}
