import { Star } from 'lucide-react'
import type { WorldMeta } from '@shared/world'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import type { MenuItem } from '../ui'

type Main = Pick<WorldMeta, 'id' | 'mainMap'>

/** Marks a world's main map on its chip; nothing on the others. */
export const mainMapMark = (world: Main, map: string) => (map === world.mainMap ? <Star className="h-3 w-3 text-accent" /> : undefined)

/** Makes a map the world's main one: the map used wherever none is named. */
export const mainMapItem = (world: Main, map: string): MenuItem => ({
  label: map === world.mainMap ? 'Is the main map' : 'Make main map',
  icon: <Star />,
  disabled: map === world.mainMap,
  onSelect: () => void engine('worlds.setMainMap', { id: world.id, map }).catch(failed('Could not set the main map'))
})
