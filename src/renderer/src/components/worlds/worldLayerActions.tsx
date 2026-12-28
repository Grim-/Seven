import { Check, Globe, Pencil, Plus, Trash2 } from 'lucide-react'
import {
  addWorldLayer,
  changeWorldLayer,
  depthLabel,
  removeWorldLayer,
  withMapOnLayer,
  worldLayerOf,
  worldLayersInOrder,
  type WorldLayerDef
} from '@shared/worldLayers'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { askText, confirmDelete, type MenuItem } from '../ui'

const NO_LAYERS: WorldLayerDef[] = []

/** A world's world layers, kept current. */
export function useWorldLayers(world: string): WorldLayerDef[] {
  return useLive(() => engine('worlds.worldLayers', { id: world }), 'worlds.changed', [world]) ?? NO_LAYERS
}

const save = (world: string, layers: WorldLayerDef[]) =>
  engine('worlds.saveWorldLayers', { id: world, layers }).then(() => undefined, failed('Could not save the world layers'))

/** Asks for a name, then makes a world layer at `depth` (and puts `map` on it when given). */
export function newWorldLayer(world: string, layers: WorldLayerDef[], depth = 0, map?: string): void {
  askText('New world layer', 'Name', '', (name) => {
    const made = addWorldLayer(layers, name, depth)
    const id = made[made.length - 1].id
    return save(world, map ? withMapOnLayer(made, map, id) : made)
  })
}

/** "World layer ›": put `map` on any of the world's layers, on none, or on a new one. */
export function mapWorldLayerItem(world: string, layers: WorldLayerDef[], map: string): MenuItem {
  const on = worldLayerOf(layers, map)?.id ?? null
  const mark = (id: string | null) => (on === id ? <Check /> : undefined)
  return {
    label: 'World layer',
    icon: <Globe />,
    children: [
      ...worldLayersInOrder(layers).map((l) => ({
        label: l.name,
        hint: depthLabel(l.depth),
        icon: mark(l.id),
        onSelect: () => void save(world, withMapOnLayer(layers, map, l.id))
      })),
      { label: 'No layer', icon: mark(null), onSelect: () => void save(world, withMapOnLayer(layers, map, null)) },
      { label: 'New world layer…', icon: <Plus />, separator: true, onSelect: () => newWorldLayer(world, layers, 0, map) }
    ]
  }
}

/** A world layer's own menu: rename, a layer above or below it, delete. */
export function worldLayerItems(world: string, layers: WorldLayerDef[], layer: WorldLayerDef): MenuItem[] {
  return [
    {
      label: 'Rename…',
      icon: <Pencil />,
      onSelect: () => askText('Rename world layer', 'Name', layer.name, (name) => renameWorldLayer(world, layers, layer.id, name))
    },
    { label: 'New world layer above', icon: <Plus />, onSelect: () => newWorldLayer(world, layers, layer.depth + 1) },
    { label: 'New world layer below', icon: <Plus />, onSelect: () => newWorldLayer(world, layers, layer.depth - 1) },
    {
      label: 'Delete',
      icon: <Trash2 />,
      danger: true,
      separator: true,
      onSelect: () =>
        confirmDelete(`Delete ${layer.name}?`, 'Its maps stay in the world, on no layer.', () => save(world, removeWorldLayer(layers, layer.id)))
    }
  ]
}

/** Saves a world layer's new depth. */
export const setWorldLayerDepth = (world: string, layers: WorldLayerDef[], id: string, depth: number) =>
  void save(world, changeWorldLayer(layers, id, { depth }))

/** Saves a world layer's new name. */
export const renameWorldLayer = (world: string, layers: WorldLayerDef[], id: string, name: string) =>
  void save(world, changeWorldLayer(layers, id, { name }))
