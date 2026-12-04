import { BookOpen, Crown, Flame, Footprints, PackageOpen, Pencil, Radio, Sparkles, Trash2 } from 'lucide-react'
import { CampSite, CommandTable, Communicator, Container, Lockable } from '@shared/game/components'
import { createComponent } from '@shared/game/core'
import { parseActions } from '@shared/actions'
import { parseDecisions } from '@shared/decisions'
import type { ObjectLayerData } from '@shared/maps'
import type { Point } from '@shared/shapes'
import { confirmDelete, openMenu, type MenuEvent, type MenuItem } from '../ui'
import type { MapObjectHandlers } from './mapObjects'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { toast } from '../../store/toasts'
import { actionItems, decisionItems, newPlayItems, type PlayHolder } from '../play/playHolder'
import { worldWhere } from '../play/playStore'
import { usePlayMode } from '../play/state/playModeStore'
import { playViewEvents } from '../play/viewActs'

export function entryOf(object: ObjectLayerData): { kind: string; id: string } | null {
  if (!object.entry) return null
  const at = object.entry.indexOf(':')
  return at > 0 ? { kind: object.entry.slice(0, at), id: object.entry.slice(at + 1) } : null
}

async function openObjectLoreInPlay(object: ObjectLayerData, entry: { kind: string; id: string }): Promise<void> {
  try {
    const markdown = await engine('library.read', { entry: `${entry.kind}:${entry.id}` })
    usePlayMode.getState().openLorePlate({
      title: object.name,
      subtitle: entry.kind,
      image: object.image || null,
      markdown: markdown || 'No description available.',
      entryKind: entry.kind,
      entryId: entry.id
    })
  } catch (err) {
    failed(`Could not inspect ${object.name}`)(err)
  }
}

function firstCompOf<T>(object: ObjectLayerData, type: string): T | null {
  const def = (object.comps ?? []).find((c) => c.type === type)
  if (!def) return null
  return (createComponent(def) as unknown as T) ?? null
}

async function interactObjectInPlay(
  world: string,
  mapId: string,
  character: string | null,
  object: ObjectLayerData,
  onOpenScreen?: (screen: string) => void
): Promise<void> {
  const containerComp = firstCompOf<Container>(object, Container.type)
  const lockComp = firstCompOf<Lockable>(object, Lockable.type)
  if (containerComp || lockComp) {
    usePlayMode.getState().openLootModal({
      sourceKind: 'object',
      mapId,
      objectId: object.id,
      title: containerComp?.title || object.name
    })
    return
  }

  const campComp = firstCompOf<CampSite>(object, CampSite.type)
  if (campComp) {
    usePlayMode.getState().openRestModal({
      label: campComp.label || object.name,
      allowShort: true,
      allowLong: campComp.allowLongRest,
      costGold: campComp.costGold,
      setsRespawn: campComp.setsRespawn,
      wellRestedBuff: campComp.wellRestedBuff,
      safe: campComp.safeForRest,
      map: mapId,
      at: object.offset
    })
    return
  }

  const commandComp = firstCompOf<CommandTable>(object, CommandTable.type)
  if (commandComp) {
    usePlayMode.getState().enterCommandTable({
      title: commandComp.title || object.name,
      subtitle: commandComp.subtitle || undefined,
      factionId: commandComp.factionId || undefined,
      requiredRank: commandComp.requiredRank,
      backdropImage: commandComp.backdropImage || null,
      returnTo: 'explore'
    })
    return
  }

  const commComp = firstCompOf<Communicator>(object, Communicator.type)
  if (commComp && onOpenScreen) {
    onOpenScreen('communicator')
    return
  }

  const hasComps = Array.isArray(object.comps) && object.comps.length > 0
  if (hasComps) {
    try {
      const outcome = await engine('effects.run', {
        user: character ? { sheet: character } : null,
        target: { placed: { map: mapId, id: object.id } },
        defs: object.comps,
        world
      })
      if (outcome.lines.length) {
        toast.info(object.name, outcome.lines.join(' '))
      }
      if (outcome.view.length) {
        void playViewEvents(outcome.view, object.name, world)
      }
      return
    } catch (err) {
      failed(`Could not interact with ${object.name}`)(err)
      return
    }
  }

  const entry = entryOf(object)
  if (entry) {
    await openObjectLoreInPlay(object, entry)
  }
}

export function objectPlay(
  object: ObjectLayerData,
  mapId: string,
  character: string | null,
  agents: string[],
  onChange: ((next: ObjectLayerData) => void) | null,
  world?: string
): PlayHolder {
  return {
    texts: { action: object.actions ?? '', decision: object.decisions ?? '' },
    save: async (kind, text) => onChange?.({ ...object, ...(kind === 'action' ? { actions: text } : { decisions: text }) }),
    keepLabel: 'Keep on this object',
    character,
    where: worldWhere(`${object.name} on @map:${mapId}`, agents, world, character)
  }
}

export function objectHandlers(
  world: string,
  mapId: string,
  character: string | null,
  onWalk?: (target: Point) => void,
  onApproach?: (target: Point, onReach: () => void) => void,
  onOpenScreen?: (screen: string) => void
): MapObjectHandlers {
  const open = (object: ObjectLayerData, e: MenuEvent) =>
    openMenu(
      e,
      object.name,
      objectItems(
        object,
        objectPlay(object, mapId, character, [], null, world),
        null,
        onWalk,
        onApproach,
        { world, mapId, character, onOpenScreen }
      )
    )
  const pick = (object: ObjectLayerData) => {
    const run = () => void interactObjectInPlay(world, mapId, character, object, onOpenScreen)
    if (onApproach) onApproach(object.offset, run)
    else run()
  }
  return { onPick: pick, onMenu: open }
}

export interface ObjectEdit {
  onEdit: () => void
  onDelete: () => void
}

export function objectItems(
  object: ObjectLayerData,
  play: PlayHolder,
  edit: ObjectEdit | null,
  onWalk?: (target: Point) => void,
  onApproach?: (target: Point, onReach: () => void) => void,
  playCtx?: { world: string; mapId: string; character: string | null; onOpenScreen?: (screen: string) => void }
): MenuItem[] {
  const entry = entryOf(object)
  const hasComps = Array.isArray(object.comps) && object.comps.length > 0
  const hasContainer = Boolean(firstCompOf<Container>(object, Container.type) || firstCompOf<Lockable>(object, Lockable.type))
  const hasCampSite = Boolean(firstCompOf<CampSite>(object, CampSite.type))
  const hasCommandTable = Boolean(firstCompOf<CommandTable>(object, CommandTable.type))
  const hasCommunicator = Boolean(firstCompOf<Communicator>(object, Communicator.type))
  const withApproach = (cb: () => void) => {
    if (onApproach) onApproach(object.offset, cb)
    else cb()
  }

  return [
    ...(hasContainer && playCtx
      ? [
          {
            label: `Open ${object.name}`,
            icon: <PackageOpen className="h-4 w-4 text-accent" />,
            onSelect: () => withApproach(() => void interactObjectInPlay(playCtx.world, playCtx.mapId, playCtx.character, object, playCtx.onOpenScreen))
          }
        ]
      : hasCampSite && playCtx
        ? [
            {
              label: `Rest at ${object.name}`,
              icon: <Flame className="h-4 w-4 text-accent" />,
              onSelect: () => withApproach(() => void interactObjectInPlay(playCtx.world, playCtx.mapId, playCtx.character, object, playCtx.onOpenScreen))
            }
          ]
        : hasCommandTable && playCtx
          ? [
              {
                label: `Command from ${object.name}`,
                icon: <Crown className="h-4 w-4 text-accent" />,
                onSelect: () => withApproach(() => void interactObjectInPlay(playCtx.world, playCtx.mapId, playCtx.character, object, playCtx.onOpenScreen))
              }
            ]
          : hasCommunicator && playCtx
          ? [
              {
                label: `Use ${object.name}`,
                icon: <Radio className="h-4 w-4 text-accent" />,
                onSelect: () => withApproach(() => void interactObjectInPlay(playCtx.world, playCtx.mapId, playCtx.character, object, playCtx.onOpenScreen))
              }
            ]
          : hasComps && playCtx
            ? [
                {
                  label: `Interact with ${object.name}`,
                  icon: <Sparkles className="h-4 w-4 text-accent" />,
                  onSelect: () => withApproach(() => void interactObjectInPlay(playCtx.world, playCtx.mapId, playCtx.character, object, playCtx.onOpenScreen))
                }
              ]
            : []),
    ...(onWalk
      ? [
          {
            label: 'Move here',
            icon: <Footprints className="h-4 w-4 text-secondary-ink" />,
            onSelect: () => onWalk(object.offset)
          }
        ]
      : []),
    ...parseActions(object.actions ?? '').map((a, i) => {
      const item = actionItems(play, a, i)[0]
      return {
        ...item,
        label: a.attempt,
        onSelect: item.onSelect ? () => withApproach(item.onSelect!) : undefined
      }
    }),
    ...parseDecisions(object.decisions ?? '').map((d, i) => {
      const item = decisionItems(play, d, i, null)[0]
      return {
        ...item,
        label: d.question,
        onSelect: item.onSelect ? () => withApproach(item.onSelect!) : undefined
      }
    }),
    ...(entry
      ? [
          {
            label: 'Inspect',
            icon: <BookOpen className="h-4 w-4 text-accent" />,
            onSelect: () => withApproach(() => void openObjectLoreInPlay(object, entry))
          }
        ]
      : []),
    ...(edit
      ? [
          ...newPlayItems(play),
          { label: 'Edit', icon: <Pencil />, onSelect: edit.onEdit },
          {
            label: 'Delete',
            icon: <Trash2 />,
            danger: true,
            onSelect: () =>
              confirmDelete(
                `Delete ${object.name}?`,
                'It comes off this map, with its actions and decisions. Its picture stays in your files.',
                async () => edit.onDelete()
              )
          }
        ]
      : [])
  ]
}
