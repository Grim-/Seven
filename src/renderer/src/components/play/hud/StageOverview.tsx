import type { HeldMap } from '@shared/mapLayers'
import type { MapSpace } from '@shared/maps'
import { useHasForm } from '../../../lib/form'
import { MapOverview, needsOverview } from '../../maps/MapOverview'
import type { SteeredCamera } from '../../space/ViewCamera'

/** Its longest side in screen pixels, on desktop and on phone and tablet. */
const SIDE = 160
const SMALL_SIDE = 104

/** The overview map on the stage: the whole map layer with the box the camera shows, only for one too big to be seen whole. */
export function StageOverview({ held, space, camera }: { held: HeldMap; space: MapSpace; camera: SteeredCamera | undefined }) {
  const small = useHasForm()
  if (!camera || !needsOverview(held, space)) return null
  return <MapOverview held={held} space={space} camera={camera} side={small ? SMALL_SIDE : SIDE} className="shell-slate shadow-lg" />
}
