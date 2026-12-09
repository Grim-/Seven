import { BookOpen, Footprints, GitBranch, Pencil, Sparkles, Trash2 } from 'lucide-react'
import { createComponents } from '@shared/game/core'
import { hasStoryboardBinding } from '@shared/game/storyboards'
import type { ObjectLayerData } from '@shared/maps'
import type { Point } from '@shared/shapes'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { toast } from '../../store/toasts'
import { usePlayMode } from '../play/state/playModeStore'
import { runPlayStoryboard } from '../play/storyboard/runPlayStoryboard'
import { playViewEvents } from '../play/viewActs'
import { runnableVerbs } from '../play/verbs'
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

async function interactObjectInPlay(
  world: string,
  mapId: string,
  character: string | null,
  object: ObjectLayerData,
  onOpenScreen?: (screen: string) => void
): Promise<void> {
  // Explicit Storyboard bound to this prop always runs first on direct click; built-in ECS actions remain in right-click menu or inside the graph.
  if (hasStoryboardBinding(object)) {
    await runObjectStoryboard(world, mapId, character, object)
    return
  }

  const [primary] = runnableVerbs(createComponents(object.comps), { world, mapId, character, object, onOpenScreen })
  if (primary) {
    await primary.run()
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
      objectItems(object, null, onWalk, onApproach, { world, mapId, character, onOpenScreen })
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
  edit: ObjectEdit | null,
  onWalk?: (target: Point) => void,
  onApproach?: (target: Point, onReach: () => void) => void,
  playCtx?: { world: string; mapId: string; character: string | null; onOpenScreen?: (screen: string) => void }
): MenuItem[] {
  const entry = entryOf(object)
  const hasComps = Array.isArray(object.comps) && object.comps.length > 0
  const hasStoryboard = hasStoryboardBinding(object)
  const withApproach = (cb: () => void) => {
    if (onApproach) onApproach(object.offset, cb)
    else cb()
  }
  const verbs = playCtx ? runnableVerbs(createComponents(object.comps), { ...playCtx, object }) : []

  return [
    ...verbs.map(({ label, icon: Icon, run }) => ({
      label,
      icon: <Icon className="h-4 w-4 text-accent" />,
      onSelect: () => withApproach(() => void run())
    })),
    ...(!verbs.length && hasComps && playCtx
      ? [
          {
            label: `Interact with ${object.name}`,
            icon: <Sparkles className="h-4 w-4 text-accent" />,
            onSelect: () => withApproach(() => void interactObjectInPlay(playCtx.world, playCtx.mapId, playCtx.character, object, playCtx.onOpenScreen))
          }
        ]
      : []),
    ...(hasStoryboard && playCtx
      ? [
          {
            label: object.graph?.title || `Interact: ${object.name}`,
            icon: <GitBranch className="h-4 w-4 text-accent" />,
            onSelect: () => withApproach(() => void runObjectStoryboard(playCtx.world, playCtx.mapId, playCtx.character, object))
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
