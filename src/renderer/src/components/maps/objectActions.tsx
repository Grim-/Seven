import { Footprints, Pencil, Sparkles, Trash2 } from 'lucide-react'
import { objectCenter, type MapLayer, type ObjectLayerData } from '@shared/maps'
import { interactionPoint, type InteractionKey } from '@shared/game/components/InteractionPoint'
import type { Point } from '@shared/shapes'
import { failed } from '../../lib/notify'
import '../play/viewActs'
import { runnableVerbs, runObjectPieces, type VerbSource } from '../play/verbs'
import { confirmDelete, openMenu, type MenuEvent, type MenuItem } from '../ui'
import type { MapObjectHandlers } from './mapObjects'

export function objectHandlers(
  world: string,
  mapId: string,
  character: string | null,
  onWalk: ((target: Point) => void) | undefined,
  onApproach: ((target: Point, onReach: () => void) => void) | undefined,
  onOpenScreen: ((screen: string) => void) | undefined,
  layers: MapLayer[] | undefined,
  entrances: ((object: ObjectLayerData) => MenuItem[]) | undefined,
  piecesOf: (object: ObjectLayerData) => VerbSource,
  /** Direct left-click entrance runner when a Place-bound object has one unambiguous entry (a single door, or a Visual Scene). */
  primaryEntrance?: (object: ObjectLayerData) => (() => void) | null
): MapObjectHandlers & Required<Pick<MapObjectHandlers, 'piecesOf'>> {
  const open = (object: ObjectLayerData, e: MenuEvent) =>
    openMenu(
      e,
      object.name,
      [...(entrances?.(object) ?? []), ...objectItems(object, null, onWalk, onApproach, { world, mapId, character, onOpenScreen, layers, piecesOf })]
    )
  const pick = (object: ObjectLayerData, event: MenuEvent) => {
    // Left-click runs the main interaction directly (no auto-walk; right-click handles moving & walking up).
    const enterNow = primaryEntrance?.(object)
    if (enterNow) return enterNow()
    if (entrances?.(object).length) return open(object, event)
    const ctx = { world, mapId, character, object, onOpenScreen }
    const [primary] = runnableVerbs(piecesOf(object), ctx)
    if (primary) return void primary.run()
    if (object.comps?.length) void runObjectPieces(ctx).catch(failed('Could not interact with ' + object.name))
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
  playCtx?: { layers?: MapLayer[]; world: string; mapId: string; character: string | null; onOpenScreen?: (screen: string) => void; piecesOf: (object: ObjectLayerData) => VerbSource }
): MenuItem[] {
  const hasComps = Boolean(object.comps?.length)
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
    ...(!verbs.length && hasComps && playCtx
      ? [
          {
            label: `Interact with ${object.name}`,
            icon: <Sparkles className="h-4 w-4 text-accent" />,
            onSelect: () => withApproach('interact', () => void runObjectPieces({ ...playCtx, object }).catch(failed('Could not interact with ' + object.name)))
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
