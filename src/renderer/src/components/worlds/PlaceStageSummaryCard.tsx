import { ImagePlus, Layers, MapPin } from 'lucide-react'
import { PLACE_TYPE_KEY } from '@shared/world'
import { formatPlaceStageRef, serializePlaceStage } from '@shared/stageSet'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { assetUrl, useAsset } from '../../store/data'
import { openArtMenu } from '../play/stageVisuals'
import { Button } from '../ui'
import { openPlaceStageSlate, usePlaceStage } from './usePlaceStage'

function PlaceStageThumb({ backdrop }: { backdrop?: string }) {
  const isDirect = Boolean(backdrop && (backdrop.startsWith('data:') || backdrop.startsWith('http') || backdrop.includes('/')))
  const asset = useAsset(isDirect ? '' : backdrop ?? '')
  const src = isDirect ? backdrop : asset ? assetUrl(asset) : ''
  if (!src) {
    return (
      <div className="flex h-12 w-20 shrink-0 items-center justify-center border border-line/60 tone-well-80 text-faint">
        <MapPin className="h-4 w-4" />
      </div>
    )
  }
  return <img src={src} alt="Place stage backdrop" className="h-12 w-20 shrink-0 border border-line/60 object-cover" />
}

/**
 * Shared Visual Scene (`StageSet`) summary and quick-launch card for a World Place.
 * Used in `AtlasInspector` (Place Scene tab) and `placeScenePartUi` (`place.scene` piece).
 */
export function PlaceStageSummaryCard({
  worldId,
  placeKey,
  placeName,
  looksHint = ''
}: {
  worldId: string
  placeKey: string
  placeName?: string
  looksHint?: string
}) {
  const ref = formatPlaceStageRef(worldId, placeKey)
  const resolved = usePlaceStage(ref, worldId)
  const stage = resolved?.stage
  const title = placeName || resolved?.placeName || placeKey

  const summaryParts = [
    stage?.backdrop ? 'Backdrop' : null,
    stage?.camera ? 'Camera' : null,
    stage?.effects?.length ? `${stage.effects.length} FX` : null,
    stage?.audio ? 'Audio' : null,
    stage?.props?.length ? `${stage.props.length} Click Props` : null
  ].filter(Boolean)

  const pickBackdrop = (e: React.MouseEvent) => {
    openArtMenu(e, {
      title: `${title} · Visual Stage Backdrop`,
      prompt: `Atmospheric illustrated RPG location scene: ${title}. ${looksHint}`.trim(),
      currentImage: stage?.backdrop ?? null,
      onPicked: async (assetId) => {
        const next = serializePlaceStage({ ...(stage ?? {}), backdrop: assetId || undefined })
        await engine('worlds.put', {
          id: worldId,
          type: PLACE_TYPE_KEY,
          key: placeKey,
          entity: { Stage: next }
        }).catch(failed('Could not save stage backdrop'))
      }
    })
  }

  return (
    <div className="flex flex-col gap-2 border border-line/55 tone-well-50 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <button
            type="button"
            onClick={pickBackdrop}
            title="Click to pick or generate backdrop art"
            className="group relative shrink-0 cursor-pointer"
          >
            <PlaceStageThumb backdrop={stage?.backdrop} />
            <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-bg/85 py-0.5 text-center font-label text-[8px] caps-5 text-accent opacity-0 transition-opacity group-hover:opacity-100">
              Backdrop
            </span>
          </button>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="font-label text-[10px] font-bold caps-8 text-accent">Visual Scene Stage</span>
            <span className="truncate font-ui text-[11px] text-dim">
              {summaryParts.length > 0 ? summaryParts.join(' · ') : 'No backdrop, FX, audio, or click props yet'}
            </span>
            <span className="truncate text-[10px] text-faint">
              Shared by Play Room Entry, Play Dialogue &amp; Chat Dressing
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            icon={<ImagePlus className="h-3.5 w-3.5" />}
            onClick={pickBackdrop}
            title="Pick or generate stage backdrop image"
          />
          <Button
            size="sm"
            variant="secondary"
            icon={<Layers className="h-3.5 w-3.5 text-accent" />}
            onClick={() => openPlaceStageSlate(worldId, placeKey, title, { preview: true })}
            title="Open the Visual Stage Editor (backdrop, camera, VFX, 3-channel audio & clickable props)"
          >
            Edit Stage
          </Button>
        </div>
      </div>
    </div>
  )
}
