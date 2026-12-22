import { BookOpen, Footprints, GitBranch, Pencil, Sparkles, Trash2 } from 'lucide-react'
import type { Component } from '@shared/game/core'
import { hasStoryboardBinding } from '@shared/game/storyboards'
import { objectCenter, type MapLayer, type ObjectLayerData } from '@shared/maps'
import { interactionPoint, type InteractionKey } from '@shared/game/components/InteractionPoint'
import type { Point } from '@shared/shapes'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { usePlayMode } from '../play/state/playModeStore'
import { runPlayStoryboard } from '../play/storyboard/runPlayStoryboard'
import '../play/viewActs'
import { runnableVerbs, runObjectPieces } from '../play/verbs'
import { confirmDelete, openMenu, type MenuEvent, type MenuItem } from '../ui'
import type { MapObjectHandlers } from './mapObjects'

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

function runObjectStoryboard(
  world: string,
  mapId: string,
  character: string | null,
  object: ObjectLayerData
): Promise<boolean> {
  return runPlayStoryboard({
    world,
    title: object.name,
    binding: {
      storyboardId: object.storyboardId,
      subInputs: object.subInputs,
      graph: object.graph
    },
    actorSheet: character,
    caster: { placed: { map: mapId, id: object.id } }
  })
}

export function objectHandlers(
  world: string,
  mapId: string,
  character: string | null,
  onWalk: ((target: Point) => void) | undefined,
  onApproach: ((target: Point, onReach: () => void) => void) | undefined,
  onOpenScreen: ((screen: string) => void) | undefined,
  layers: MapLayer[] | undefined,
  entrances: ((object: ObjectLayerData) => MenuItem[]) | undefined,
  piecesOf: (object: ObjectLayerData) => Component[]
): MapObjectHandlers & Required<Pick<MapObjectHandlers, 'piecesOf'>> {
  const open = (object: ObjectLayerData, e: MenuEvent) =>
    openMenu(
      e,
      object.name,
      [...(entrances?.(object) ?? []), ...objectItems(object, null, onWalk, onApproach, { world, mapId, character, onOpenScreen, layers, piecesOf })]
    )
  const pick = (object: ObjectLayerData, event: MenuEvent) => {
    if (entrances?.(object).length) return open(object, event)
    const ctx = { world, mapId, character, object, onOpenScreen }
    const [primary] = runnableVerbs(piecesOf(object), ctx)
    const reach = (action: InteractionKey, run: () => void) => {
      if (onApproach) onApproach(interactionPoint(objectCenter(object, layers), object.interactionPoints, action), run)
      else run()
    }
    if (hasStoryboardBinding(object)) return reach('storyboard', () => void runObjectStoryboard(world, mapId, character, object))
    if (primary) return reach(primary.verb, () => void primary.run())
    if (object.comps?.length) return reach('interact', () => void runObjectPieces(ctx).catch(failed('Could not interact with ' + object.name)))
    const entry = entryOf(object)
    if (entry) reach('inspect', () => void openObjectLoreInPlay(object, entry))
  }
  return { onPick: pick, onMenu: open, piecesOf }
}

export interface ObjectEdit {
  onEdit: () => void
  onDelete: () => void
}

export function objectItems(
  object: ObjectLayerData,
  edit: ObjectEdit | null,
  onWalk?: (target: Point) => void,
  onApproach?: (target: Point, onReach: () => void) => void,
  playCtx?: { layers?: MapLayer[]; world: string; mapId: string; character: string | null; onOpenScreen?: (screen: string) => void; piecesOf: (object: ObjectLayerData) => Component[] }
): MenuItem[] {
  const entry = entryOf(object)
  const hasComps = Boolean(object.comps?.length)
  const hasStoryboard = hasStoryboardBinding(object)
  const center = objectCenter(object, playCtx?.layers)
  const withApproach = (action: InteractionKey, cb: () => void) => {
    if (onApproach) onApproach(interactionPoint(center, object.interactionPoints, action), cb)
    else cb()
  }
  const verbs = playCtx ? runnableVerbs(playCtx.piecesOf(object), { ...playCtx, object }) : []

  return [
    ...verbs.map(({ verb, label, icon: Icon, run }) => ({
      label,
      icon: <Icon className="h-4 w-4 text-accent" />,
      onSelect: () => withApproach(verb, () => void run())
    })),
    ...(!verbs.length && !hasStoryboard && hasComps && playCtx
      ? [
          {
            label: `Interact with ${object.name}`,
            icon: <Sparkles className="h-4 w-4 text-accent" />,
            onSelect: () => withApproach('interact', () => void runObjectPieces({ ...playCtx, object }).catch(failed('Could not interact with ' + object.name)))
          }
        ]
      : []),
    ...(hasStoryboard && playCtx
      ? [
          {
            label: object.graph?.title || `Interact: ${object.name}`,
            icon: <GitBranch className="h-4 w-4 text-accent" />,
            onSelect: () => withApproach('storyboard', () => void runObjectStoryboard(playCtx.world, playCtx.mapId, playCtx.character, object))
          }
        ]
      : []),
    ...(onWalk
      ? [
          {
            label: 'Move here',
            icon: <Footprints className="h-4 w-4 text-secondary-ink" />,
            onSelect: () => onWalk(interactionPoint(center, object.interactionPoints, 'approach'))
          }
        ]
      : []),
    ...(entry
      ? [
          {
            label: 'Inspect',
            icon: <BookOpen className="h-4 w-4 text-accent" />,
            onSelect: () => withApproach('inspect', () => void openObjectLoreInPlay(object, entry))
          }
        ]
      : []),
    ...(edit
      ? [
          { label: 'Edit', icon: <Pencil />, onSelect: edit.onEdit },
          {
            label: 'Delete',
            icon: <Trash2 />,
            danger: true,
            onSelect: () =>
              confirmDelete(
                `Delete ${object.name}?`,
                'It comes off this map. Its picture stays in your files.',
                async () => edit.onDelete()
              )
          }
        ]
      : [])
  ]
}
