import { Dices, ExternalLink, FolderOpen, MapPin, MessageSquarePlus, Pencil, Play, Plus, Trash2, X } from 'lucide-react'
import { showName } from '@shared/ids'
import { worldLink } from '@shared/text'
import { placeId, type MapSpot, type PlaceVisitor, type WorldMapUse } from '@shared/maps'
import { mapSpace } from '@shared/mapLayers/completeMap'
import { MapCells } from '@shared/game/cells/MapCells'
import { PLACE_TYPE_KEY, type WorldEntity } from '@shared/world'
import { actorEntry, splitNpcRef } from '@shared/worldNpcs'
import { askText, confirmDelete, type MenuItem } from '../ui'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { openEntry } from '../../lib/library'
import { startChatItems } from '../../views/data/entryMenu'
import { startDmChatWith } from '../../lib/conversation'
import { placeName } from './placeShapes'

export function deletePlace(id: string, title: string, after?: () => void): void {
  confirmDelete(`Delete ${showName(title)}?`, 'Remove its entrance. Reassign child Places first.', () => engine('library.remove', { entry: `place/${id}` }), after)
}

export function deletePlaceItem(id: string, title: string, after?: () => void): MenuItem {
  return { label: 'Delete', icon: <Trash2 />, danger: true, onSelect: () => deletePlace(id, title, after) }
}

export async function syncTokenLocation(
  sheetId: string,
  worldId: string,
  use: WorldMapUse,
  spot: MapSpot,
  placeKey: string | null = null
): Promise<{ placeKey: string | null; regionKey: string | null; label: string }> {
  const map = placeKey ? null : mapSpace(use.instance, spot.layer)
  const regionKey = map ? MapCells.of(map).dataAt(use.cellRegions, spot.at) : null
  const where = placeKey
    ? worldLink(worldId, 'place', placeKey)
    : regionKey
      ? worldLink(worldId, 'region', regionKey)
      : 'Wilderness'

  const npc = splitNpcRef(sheetId)
  if (npc) {
    const existing = await engine('npcs.get', { id: npc.id, world: npc.world, layer: 'play' })
    if (existing && existing.story.where !== where) {
      await engine('npcs.save', {
        world: npc.world,
        previousId: npc.id,
        npc: { ...existing, story: { ...existing.story, where } }
      })
    }
  } else {
    const s = await engine('sheets.get', { id: sheetId })
    if (s.story.where !== where) {
      await engine('sheets.save', {
        id: s.id,
        title: s.title,
        fields: s.fields,
        values: s.values,
        dnd: s.dnd,
        story: { ...s.story, where }
      })
    }
  }
  return { placeKey, regionKey, label: placeKey ?? regionKey ?? 'Wilderness' }
}

export async function setWhere(sheetId: string, placeKey: string | null, worldId?: string | null): Promise<void> {
  const npc = splitNpcRef(sheetId)
  if (npc) {
    const resolvedWorld = worldId ?? npc.world
    const where = placeKey ? worldLink(resolvedWorld, 'place', placeKey) : 'Wilderness'
    const existing = await engine('npcs.get', { id: npc.id, world: resolvedWorld, layer: 'play' })
    if (existing) {
      await engine('npcs.save', {
        world: resolvedWorld,
        previousId: npc.id,
        npc: { ...existing, story: { ...existing.story, where } }
      })
    }
    if (placeKey) {
      const uses = await engine('worlds.outlineUses', { id: resolvedWorld })
      const targetMap = (uses.find((u) => Boolean(u.entrances?.[placeKey])) ?? uses[0])?.map
      if (targetMap) {
        await engine('worlds.moveCharacter', { sheet: sheetId, world: resolvedWorld, map: targetMap, place: placeKey })
      }
    }
    return
  }

  const s = await engine('sheets.get', { id: sheetId })
  const resolvedWorld = worldId ?? (await engine('worlds.ofSheet', { sheet: sheetId }))
  const where = placeKey
    ? resolvedWorld
      ? worldLink(resolvedWorld, 'place', placeKey)
      : `@place:${placeKey}`
    : 'Wilderness'
  await engine('sheets.save', { id: s.id, title: s.title, fields: s.fields, values: s.values, dnd: s.dnd, story: { ...s.story, where } })
  if (placeKey && resolvedWorld) {
    const uses = await engine('worlds.outlineUses', { id: resolvedWorld })
    const targetMap = (uses.find((u) => Boolean(u.entrances?.[placeKey])) ?? uses[0])?.map
    if (targetMap) {
      await engine('worlds.moveCharacter', { sheet: s.id, world: resolvedWorld, map: targetMap, place: placeKey })
    }
  }
}

export interface PlaceItemsContext {
  world: string
  placeKey: string
  places: Record<string, WorldEntity>
  here: PlaceVisitor[]
  player: string | null
  onStart: (() => void) | null
  onNewInside: () => void
  onEntrances: () => void
  onDeleted: () => void
}

export function placeItems(c: PlaceItemsContext): MenuItem[] {
  const id = placeId(c.world, c.placeKey)
  const name = placeName(c.places, c.placeKey)
  return [
    ...(c.onStart ? [{ label: 'Start here', icon: <Play />, onSelect: c.onStart }] : []),
    { label: 'Continue here', icon: <MessageSquarePlus />, children: startChatItems(worldLink(c.world, 'place', c.placeKey), c.here.flatMap((v) => (v.agent ? [v.agent] : []))) },
    { label: 'Start DM chat here', icon: <Dices />, children: startChatItems(worldLink(c.world, 'place', c.placeKey), c.here.flatMap((v) => (v.agent ? [v.agent] : [])), startDmChatWith) },
    { label: 'New place inside', icon: <Plus />, onSelect: c.onNewInside },
    { label: 'Edit entrances', icon: <MapPin />, onSelect: c.onEntrances },
    {
      label: 'Rename',
      icon: <Pencil />,
      onSelect: () =>
        askText(`Rename ${name}`, 'Name', name, async (next) => {
          if (next.trim()) await engine('worlds.put', { id: c.world, type: PLACE_TYPE_KEY, key: c.placeKey, entity: { Name: next.trim() } }).catch(failed('Could not rename'))
        })
    },
    { label: 'Open record', icon: <ExternalLink />, onSelect: () => openEntry('world', `${c.world}/place/${c.placeKey}`) },
    deletePlaceItem(id, name, c.onDeleted)
  ]
}

export function characterItems(visitor: PlaceVisitor, places: Record<string, WorldEntity>, at: string | null, worldId?: string | null): MenuItem[] {
  const move = (key: string | null) => () => void setWhere(visitor.sheet, key, worldId).catch(failed(key ? 'Could not move them' : 'Could not remove them'))
  const entry = actorEntry(visitor.sheet)
  return [
    { label: 'Open sheet', icon: <FolderOpen />, onSelect: () => openEntry(entry.kind, entry.id) },
    {
      label: 'Move to',
      icon: <MapPin />,
      children: Object.keys(places)
        .filter((k) => k !== at)
        .sort((a, b) => placeName(places, a).localeCompare(placeName(places, b)))
        .map((k) => ({ label: placeName(places, k), onSelect: move(k) }))
    },
    { label: 'Remove from here', icon: <X />, danger: true, onSelect: move(null) }
  ]
}
