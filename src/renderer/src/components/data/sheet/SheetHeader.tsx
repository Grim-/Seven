import { Activity, Aperture, ArrowUpRight, Copy, Download, Eye, FlipHorizontal2, FlipVertical2, ImagePlus, Link, PanelRight, Plus, Save, Sparkles, UserRound, X } from 'lucide-react'
import type { ReactNode } from 'react'
import type { CharacterSheet } from '@shared/types'
import { showName } from '@shared/ids'
import { actorEntry, actorLink, splitNpcRef } from '@shared/worldNpcs'
import { Button, InlineTitle, SaveState, openMenu, type MenuItem, type SaveStatus } from '../../ui'
import { AssetMedia } from '../../pictures/AssetMedia'
import { showInPanel } from '../showInPanel'
import { engine } from '../../../lib/ipc'
import { openEntry } from '../../../lib/library'
import { copyText, failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { Whereabouts } from '../../worlds/Whereabouts'
import { useWhereabouts } from '../../worlds/useWhereabouts'
import { InSave } from '../../game/character/InSave'

export function SheetHeader({
  id,
  sheet,
  title,
  image,
  portraitFlipX,
  portraitFlipY,
  live = false,
  fields,
  wornBy,
  status,
  error,
  previewing,
  onRename,
  onPortrait,
  onClearPortrait,
  onGeneratePortrait,
  onToggleFlipX,
  onToggleFlipY,
  onAddField,
  onPreview
}: {
  id: string
  sheet: CharacterSheet
  title: string
  image: string | null
  portraitFlipX?: boolean
  portraitFlipY?: boolean
  live?: boolean
  fields: number
  wornBy: string[]
  status: SaveStatus
  error: string | null
  previewing: boolean
  onRename: (title: string) => void
  onPortrait: () => void
  onClearPortrait?: () => void
  onGeneratePortrait?: () => void
  onToggleFlipX?: () => void
  onToggleFlipY?: () => void
  onAddField: () => void
  onPreview: () => void
}) {
  const link = actorLink(id)
  const entry = actorEntry(id)
  const npcRef = splitNpcRef(id)
  const isWorldNpc = npcRef !== null
  const here = useWhereabouts(id)

  const lifecycleItems: MenuItem[] = npcRef
    ? [
        {
          label: 'Write Save State to World Template',
          icon: <Save />,
          onSelect: () =>
            void engine('npcs.writeToTemplate', { world: npcRef.world, id: npcRef.id, asArchetype: false })
              .then(() =>
                toast.success(
                  'Saved to World Template',
                  `${showName(title)}'s current state was written to the world baseline.`
                )
              )
              .catch(failed('Could not write to world template'))
        },
        {
          label: 'Promote to Standalone Character (Move)',
          icon: <ArrowUpRight />,
          onSelect: () =>
            void engine('things.promoteToSheet', { world: npcRef.world, target: { npc: npcRef.id } })
              .then((sheet) => {
                toast.success(
                  'Promoted to Character',
                  `${showName(sheet.title)} moved to your Characters library.`,
                  { label: 'Open Character', onSelect: () => openEntry('sheet', sheet.id) }
                )
                openEntry('sheet', sheet.id)
              })
              .catch(failed('Could not promote NPC to character'))
        },
        {
          label: 'Save Independent Copy to Characters',
          icon: <Copy />,
          onSelect: () =>
            void engine('npcs.copyToSheet', { world: npcRef.world, id: npcRef.id, layer: 'play' })
              .then((sheet) =>
                toast.success(
                  'Saved Copy to Characters',
                  `${showName(sheet.title)} was copied to your Characters library.`,
                  { label: 'Open Copy', onSelect: () => openEntry('sheet', sheet.id) }
                )
              )
              .catch(failed('Could not copy NPC to character'))
        }
      ]
    : here
      ? [
          {
            label: `Copy into ${here.worldName} as Unique World NPC`,
            icon: <Download />,
            onSelect: () =>
              void engine('npcs.copyFromSheet', {
                world: here.world,
                sheet: id,
                archetype: false,
                place: here.place ?? null,
                map: here.map ?? null
              })
                .then((npc) =>
                  toast.success(
                    'Copied into World',
                    `${showName(npc.title)} now has an independent World NPC copy in ${here.worldName}.`,
                    { label: 'Open NPC', onSelect: () => openEntry('world', `${here.world}/npc/${npc.id}`) }
                  )
                )
                .catch(failed('Could not copy into world'))
          },
          {
            label: `Copy into ${here.worldName} as World Archetype`,
            icon: <Sparkles />,
            onSelect: () =>
              void engine('npcs.copyFromSheet', {
                world: here.world,
                sheet: id,
                archetype: true
              })
                .then((npc) =>
                  toast.success(
                    'Saved as World Archetype',
                    `${showName(npc.title)} is now a reusable Archetype in ${here.worldName}.`,
                    { label: 'Open Archetype', onSelect: () => openEntry('world', `${here.world}/npc/${npc.id}`) }
                  )
                )
                .catch(failed('Could not save as archetype'))
          }
        ]
      : []

  const flipButton = (on: boolean | undefined, title: string, icon: ReactNode, toggle: () => void) => (
    <button
      type="button"
      title={title}
      onClick={(e) => {
        e.stopPropagation()
        toggle()
      }}
      className={`flex h-5 w-5 items-center justify-center border cursor-pointer ${
        on ? 'border-accent bg-accent text-on-accent' : 'border-line/60 tone-well-80 text-dim hover:border-accent hover:text-accent'
      }`}
    >
      {icon}
    </button>
  )

  return (
    <div className="flex shrink-0 flex-wrap items-start gap-3 border-b border-line/50 tone-panel-60 px-3 py-2.5">
      <div className="group/portrait relative h-[88px] w-[88px] shrink-0 overflow-hidden border border-line-strong tone-well-60">
        <button title={image ? 'Change portrait' : 'Add a portrait'} onClick={onPortrait} className="h-full w-full cursor-pointer">
          {image ? (
            <AssetMedia id={image} autoPlay className={`h-full w-full object-cover ${portraitFlipX ? '-scale-x-100' : ''} ${portraitFlipY ? '-scale-y-100' : ''}`} />
          ) : (
            <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-faint group-hover/portrait:text-accent">
              <UserRound className="h-8 w-8" />
              <span className="font-label text-[9px] caps-16">Add portrait</span>
            </span>
          )}
          {image && (
            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 tone-panel-70 py-0.5 font-label text-[9px] caps-5 text-accent opacity-0 group-hover/portrait:opacity-100">
              <ImagePlus className="h-3 w-3" /> Change
            </span>
          )}
        </button>
        {image && (onToggleFlipX || onToggleFlipY) && (
          <div className="absolute left-1 top-1 flex items-center gap-0.5 opacity-0 transition-opacity group-hover/portrait:opacity-100">
            {onToggleFlipX && flipButton(portraitFlipX, 'Mirror portrait horizontally', <FlipHorizontal2 className="h-3 w-3" />, onToggleFlipX)}
            {onToggleFlipY && flipButton(portraitFlipY, 'Flip portrait vertically', <FlipVertical2 className="h-3 w-3" />, onToggleFlipY)}
          </div>
        )}
        {image && onClearPortrait && (
          <button
            type="button"
            title="Clear portrait"
            onClick={(e) => {
              e.stopPropagation()
              onClearPortrait()
            }}
            className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center border border-line/60 tone-well-80 text-dim opacity-0 hover:border-alert hover:text-alert group-hover/portrait:opacity-100 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
          <span className="font-label text-[9.5px] caps-20 text-accent-soft">{isWorldNpc ? 'World NPC' : 'Character'}</span>
          <InlineTitle value={title} onSave={onRename} className="text-[20px] font-bold leading-tight tracking-wide" />
          {live && (
            <span className="flex items-center gap-1 border border-accent bg-accent/20 px-1.5 py-px font-label text-[8.5px] font-bold caps-14 text-accent animate-pulse">
              <Activity className="h-2.5 w-2.5" />
              LIVE EDIT
            </span>
          )}
          <span className="font-ui text-[11px] text-dim">{fields} fields</span>
          <span className="font-ui text-[11px] text-dim">
            {wornBy.length ? `Worn by ${wornBy.join(', ')}` : isWorldNpc ? 'Bound to world' : 'No agent wears it yet (pick it under Character in an agent)'}
          </span>
          <SaveState status={status} error={error} />
        </div>
        <div className="flex min-w-0 flex-wrap items-stretch gap-2">
          <Whereabouts sheet={id} className="min-w-[14rem] max-w-md flex-1" />
          {sheet.save && <InSave sheet={sheet} className="min-w-[16rem] max-w-lg flex-1" />}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="primary" icon={<Plus />} onClick={onAddField}>
            Add field
          </Button>
          {onGeneratePortrait && (
            <Button size="sm" variant="secondary" icon={<Aperture />} onClick={onGeneratePortrait}>
              Generate portrait
            </Button>
          )}
          {image && onClearPortrait && (
            <Button size="sm" variant="ghost" icon={<X />} onClick={onClearPortrait}>
              Clear portrait
            </Button>
          )}
          {lifecycleItems.length > 0 && (
            <Button size="sm" variant="secondary" icon={<ArrowUpRight />} onClick={(e) => openMenu(e, showName(title), lifecycleItems)}>
              {isWorldNpc ? 'World / Character…' : 'Copy into World…'}
            </Button>
          )}
          <Button size="sm" variant="ghost" icon={<Eye />} onClick={onPreview}>
            {previewing ? 'Back to the sheet' : 'As an agent reads it'}
          </Button>
          <Button size="sm" variant="ghost" icon={<Link />} onClick={() => void copyText(link, 'Link copied', link)}>
            Copy link
          </Button>
          <Button size="sm" variant="ghost" icon={<PanelRight />} onClick={() => void showInPanel(`${entry.kind}/${entry.id}`)}>
            Show in chat panel
          </Button>
        </div>
      </div>
    </div>
  )
}
