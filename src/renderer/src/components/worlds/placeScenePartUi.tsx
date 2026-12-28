import { PlaceMapPortal, PlaceScene } from '@shared/game/components'
import type { ComponentDef } from '@shared/game/core'
import { areaBounds } from '@shared/mapLayers/area'
import { mapSpace, mapSpaces } from '@shared/mapLayers/completeMap'
import { mapCenter } from '@shared/maps'
import { parsePlaceStageRef } from '@shared/stageSet'
import { registerPartExtra } from '../game/parts/partExtras'
import { usePlaceScope, useWorldScope } from '../game/worldScope'
import { useMapIn } from '../maps/useMap'
import { Segmented, VectorField } from '../ui'
import { PlaceStageSummaryCard } from './PlaceStageSummaryCard'
import { openPlaceStageSlate, PlaceStagePicker } from './usePlaceStage'

function PlaceSceneStageControls() {
  const placeScope = usePlaceScope()
  const worldId = useWorldScope()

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

  return <PlaceStageSummaryCard worldId={placeScope.worldId} placeKey={placeScope.placeKey} />
}

function PlacePortalArrivalControls({ def, onChange }: { def: ComponentDef; onChange: (next: ComponentDef) => void }) {
  const worldId = useWorldScope()
  const mapId = typeof def.targetMapId === 'string' ? def.targetMapId : ''
  const map = useMapIn(worldId, mapId)
  const spawnX = typeof def.spawnX === 'number' ? def.spawnX : -1
  const spawnY = typeof def.spawnY === 'number' ? def.spawnY : -1
  const hasExplicitSpot = spawnX >= 0 && spawnY >= 0

  if (!mapId) return null

  const spaces = map ? mapSpaces(map) : []
  const layerId = (typeof def.spawnLayer === 'string' && spaces.some((s) => s.id === def.spawnLayer) ? def.spawnLayer : spaces[0]?.id) ?? ''
  const activeSpace = spaces.find((s) => s.id === layerId)
  const bounds = map && activeSpace ? areaBounds(activeSpace.area, map.tile) : { x: 0, y: 0, w: 2048, h: 2048 }
  const fallbackCenter = map && layerId ? mapCenter(mapSpace(map, layerId)) : { x: 256, y: 256 }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border border-line/45 tone-well-50 p-2">
      <div className="flex items-center gap-2">
        <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Arrival</span>
        <Segmented
          value={hasExplicitSpot ? 'spot' : 'default'}
          options={[
            { value: 'default', label: 'Place / Map Spawn', hint: 'Arrive at the chosen Place or map default arrival' },
            { value: 'spot', label: 'Coordinates', hint: 'Arrive at exact X / Y pixel coordinates on the target map' }
          ]}
          onChange={(mode) => {
            if (mode === 'default') {
              onChange({ ...def, spawnX: -1, spawnY: -1 })
            } else {
              onChange({
                ...def,
                spawnLayer: layerId || def.spawnLayer || '',
                spawnX: Math.round(fallbackCenter.x),
                spawnY: Math.round(fallbackCenter.y)
              })
            }
          }}
        />
      </div>
      {hasExplicitSpot && (
        <VectorField
          dense
          linkable={false}
          value={[Math.round(spawnX), Math.round(spawnY)]}
          labels={['X', 'Y']}
          min={Math.min(0, bounds.x)}
          max={Math.max(512, bounds.x + bounds.w)}
          step={1}
          unit="px"
          onChange={([x, y]) => onChange({ ...def, spawnX: Math.max(0, Math.round(x)), spawnY: Math.max(0, Math.round(y)) })}
        />
      )}
    </div>
  )
}

registerPartExtra(PlaceScene.type, PlaceSceneStageControls)
registerPartExtra(PlaceMapPortal.type, PlacePortalArrivalControls)
