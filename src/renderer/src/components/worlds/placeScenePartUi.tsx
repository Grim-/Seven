import { Layers, MapPin } from 'lucide-react'
import { PlaceScene } from '@shared/game/components'
import { formatPlaceStageRef, parsePlaceStageRef } from '@shared/stageSet'
import { assetUrl, useAsset } from '../../store/data'
import { registerPartExtra } from '../game/parts/partExtras'
import { usePlaceScope, useWorldScope } from '../game/worldScope'
import { Button } from '../ui'
import { openPlaceStageSlate, PlaceStagePicker, usePlaceStage } from './usePlaceStage'

function PlaceStageThumb({ backdrop }: { backdrop?: string }) {
  const isDirect = Boolean(backdrop && (backdrop.startsWith('data:') || backdrop.startsWith('http') || backdrop.includes('/')))
  const asset = useAsset(isDirect ? '' : backdrop ?? '')
  const src = isDirect ? backdrop : asset ? assetUrl(asset) : ''
  if (!src) {
    return (
      <div className="flex h-11 w-16 shrink-0 items-center justify-center border border-line/50 tone-well-70 text-faint">
        <MapPin className="h-4 w-4" />
      </div>
    )
  }
  return (
    <img
      src={src}
      alt="Place stage backdrop"
      className="h-11 w-16 shrink-0 border border-line/60 object-cover"
    />
  )
}

function PlaceSceneStageControls() {
  const placeScope = usePlaceScope()
  const worldId = useWorldScope()
  const ref = placeScope ? formatPlaceStageRef(placeScope.worldId, placeScope.placeKey) : null
  const resolved = usePlaceStage(ref, placeScope?.worldId ?? worldId)

  if (!placeScope) {
    return (
      <div className="flex flex-col gap-1.5 border border-line/50 tone-well-50 p-2.5">
        <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">
          Place Stage (Backdrop, Camera, VFX, Audio &amp; Props)
        </span>
        <PlaceStagePicker
          value={null}
          defaultWorldId={worldId}
          onChange={(nextRef) => {
            const parsed = parsePlaceStageRef(nextRef, worldId)
            if (parsed) openPlaceStageSlate(parsed.worldId, parsed.placeKey, undefined, { preview: true })
          }}
        />
      </div>
    )
  }

  const stage = resolved?.stage
  const summaryParts = [
    stage?.backdrop ? 'Backdrop' : null,
    stage?.effects?.length ? `${stage.effects.length} FX` : null,
    stage?.audio ? 'Audio' : null,
    stage?.props?.length ? `${stage.props.length} Props` : null
  ].filter(Boolean)

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 border border-line/50 tone-well-50 p-2">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <PlaceStageThumb backdrop={stage?.backdrop} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Place Stage</span>
          <span className="truncate font-ui text-[11px] text-dim">
            {summaryParts.length > 0 ? summaryParts.join(' · ') : 'Backdrop, camera, VFX, audio & click zones'}
          </span>
        </div>
      </div>
      <Button
        size="sm"
        variant="secondary"
        icon={<Layers className="h-3.5 w-3.5" />}
        onClick={() =>
          openPlaceStageSlate(placeScope.worldId, placeScope.placeKey, resolved?.placeName, { preview: true })
        }
        title="Open the Place Stage Editor slate (backdrop, camera, VFX, audio & interactive props)"
      >
        Edit Stage
      </Button>
    </div>
  )
}

registerPartExtra(PlaceScene.type, PlaceSceneStageControls)
