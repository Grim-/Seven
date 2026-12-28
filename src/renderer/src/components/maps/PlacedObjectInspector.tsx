import type { MouseEvent, ReactNode } from 'react'
import { Boxes, DoorOpen, Flag, Images, MapPin, Maximize, Shield, Sparkles } from 'lucide-react'
import { Trait, Traits } from '@shared/game/components'
import { PassagePiece } from '@shared/game/components/world/Passage'
import { componentClass, type ComponentDef } from '@shared/game/core'
import { interactionDefs } from '@shared/game/components/InteractionPoint'
import { objectCenter, type ConditionGating, type ObjectLayerData } from '@shared/maps'
import type { Point } from '@shared/shapes'
import { failed } from '../../lib/notify'
import { FactionSelect } from '../factions/FactionSelect'
import { CollisionTypeSelect } from '../game/CollisionTypeSelect'
import { EntityPieces } from '../game/EntityPieces'
import { EntityTraitsBar } from '../game/EntityTraitsBar'
import { FlagSelect } from '../game/FlagSelect'
import { InteractionPoints } from '../game/InteractionPoints'
import { LinkEventsProvider } from '../game/linkEvents'
import { useCollisionTypes } from '../game/useCollisionTypes'
import { VesselCrewEditor } from '../game/VesselCrewEditor'
import { naturalSize, usePictureChoices } from '../mapObjects/usePictureChoices'
import { MapPicture } from '../pictures/MapPicture'
import { ActionBar, InlineEdit, openMenu, type MenuItem } from '../ui'
import { ThingLinksList, incomingWireEvents, type ThingLinksProps } from '../worlds/mapLayers/ThingWiring'
import { CollisionFootprintEditor } from './CollisionFootprintEditor'
import { InspectorSection } from './InspectorSection'
import { ObjectStatesEditor } from './ObjectStatesEditor'
import { PictureFields } from './PictureFields'
import { placedPropActions } from './placedPropActions'

export interface PlacedObjectInspectorProps {
  object: ObjectLayerData
  /** Map-space center of the object (so click-on-map placement & interaction point picking know its true position). */
  origin?: Point
  world?: string
  placeBound?: boolean
  boundPlace?: { key: string; name: string; onOpen: () => void }
  onMakePlace?: () => void
  gating?: ConditionGating
  onChangeGating?: (gating: ConditionGating | null) => void
  links?: ThingLinksProps
  entrances?: ReactNode
  onChange: (next: ObjectLayerData) => void
  onDuplicate?: () => void
  onBringToFront?: () => void
  onSendToBack?: () => void
  onDelete: () => void
}

/**
 * Unified placed-object inspector shared by World Studio (`WorldObjectInspector`) and Map Studio (`ObjectPanel`).
 * No duplicate header inside `GraphCanvasSlate`, no 6-tab wall: top identity & spatial deck + collapsible sections.
 */
export function PlacedObjectInspector({
  object,
  origin,
  world = '',
  placeBound = false,
  boundPlace,
  onMakePlace,
  gating,
  onChangeGating,
  links,
  entrances,
  onChange,
  onDuplicate,
  onBringToFront,
  onSendToBack,
  onDelete
}: PlacedObjectInspectorProps) {
  const collisionTypes = useCollisionTypes()
  const effectiveOrigin = origin ?? objectCenter(object)
  const comps = object.comps ?? []
  const states = object.states ?? []
  const points = interactionDefs(object.interactionPoints)

  const traitHolder = comps.find((c) => c.type === Traits.type)
  const traitCount = (Array.isArray(traitHolder?.comps) ? (traitHolder.comps as ComponentDef[]) : []).filter((c) => c.type === Trait.type).length
  const hasPassage = comps.some((c) => c.type === PassagePiece.type)
  const pieceCount = comps.filter((c) => !componentClass(c.type)?.AUTHORING && c.type !== PassagePiece.type).length

  const ownSize = () =>
    void naturalSize(object.image)
      .then((own) => onChange({ ...object, size: own }))
      .catch(failed("Could not read the picture's size"))

  const pictures = usePictureChoices(object, object.image, (picked) =>
    onChange({
      ...object,
      image: picked?.image ?? '',
      size: picked?.size ?? object.size
    })
  )
  const pictureItems: MenuItem[] = [
    ...pictures.items,
    { label: "Picture's own size", icon: <Maximize className="h-3.5 w-3.5" />, disabled: !object.image, onSelect: ownSize }
  ]
  const showPictureMenu = (e: MouseEvent) => {
    e.preventDefault()
    openMenu(e, object.name || 'Picture', pictureItems)
  }

  const gate = (patch: ConditionGating) => {
    if (!onChangeGating) return
    const next = { ...gating, ...patch }
    onChangeGating(next.needsFlag || next.hiddenIfFlag ? next : null)
  }

  const gateCount = [gating?.needsFlag, gating?.hiddenIfFlag].filter(Boolean).length
  const wireCount = links ? links.links.filter((l) => l.from === links.thing || l.to === links.thing).length : 0
  const incoming = links ? incomingWireEvents(links.thing, links.links, links.piecesOf) : []

  const actions: MenuItem[] = placedPropActions(
    object,
    { onChange, onDuplicate, onBringToFront, onSendToBack, onDelete, collisionElsewhere: placeBound },
    collisionTypes
  )

  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden font-ui text-[12px] select-none tone-panel-95">
      {pictures.picker}

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {/* TOP IDENTITY & SPATIAL DECK */}
        <div className="flex flex-col gap-2 border-b border-line/50 tone-panel-85 p-2.5">
          <div className="flex items-start gap-2.5">
            <button
              type="button"
              title="Click or right-click to change picture (Seven, sprite sheet, tilesheet, disk, or generate)"
              onClick={showPictureMenu}
              onContextMenu={showPictureMenu}
              className="group relative flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center overflow-hidden border border-line/70 tone-well-80 p-1 transition-colors hover:border-accent"
            >
              {object.image ? (
                <MapPicture image={object.image} alt={object.name} className="max-h-full max-w-full object-contain" />
              ) : (
                <Images className="h-4 w-4 text-faint" />
              )}
              <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-bg/85 py-0.5 text-center font-label text-[8px] caps-5 text-accent opacity-0 transition-opacity group-hover:opacity-100">
                Art
              </span>
            </button>

            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-center justify-between gap-1.5">
                <InlineEdit
                  value={object.name}
                  required
                  placeholder="Object name"
                  onSave={(name) => onChange({ ...object, name })}
                  className="min-w-0 flex-1 truncate text-[13px] font-bold text-ink"
                />
                {!boundPlace && onMakePlace && (
                  <button
                    type="button"
                    onClick={onMakePlace}
                    title="Turn this object into a bound World Place (Visual Scene, Cast, Storyboards & optional Interior Map)"
                    className="inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 border border-line/55 tone-well-60 px-1.5 font-label text-[9px] font-bold caps-5 text-dim transition-colors hover:border-accent hover:text-accent"
                  >
                    <MapPin className="h-2.5 w-2.5" /> + Place
                  </button>
                )}
                <span
                  className="shrink-0 border border-line/45 tone-well-60 px-1.5 py-0.5 font-data text-[10px] text-dim"
                  title={`Base ${object.size.w}×${object.size.h}px · Scaled ${Math.round(object.size.w * object.scale)}×${Math.round(object.size.h * object.scale)}px`}
                >
                  {Math.round(object.size.w * object.scale)}×{Math.round(object.size.h * object.scale)}px
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1 phone:grid-cols-1">
                {placeBound ? (
                  <span
                    className="flex h-7 items-center truncate border border-line/45 tone-well-50 px-2 text-[10.5px] text-dim"
                    title="Collision is set in Place Entrances below"
                  >
                    Entrance collision
                  </span>
                ) : (
                  <CollisionTypeSelect
                    value={object.collision ?? ''}
                    onChange={(collision) => onChange({ ...object, collision: collision ?? '' })}
                  />
                )}
                <FactionSelect
                  value={object.owner ?? null}
                  worldId={world || undefined}
                  placeholder="No owner"
                  onChange={(owner) => onChange({ ...object, owner: owner ?? undefined })}
                />
              </div>
            </div>
          </div>

          <PictureFields layer={object} center={effectiveOrigin} showPictureButton={false} onChange={onChange} />
        </div>

        {/* UNIFIED TRAVEL, PASSAGE & ENTRANCES (Map Studio + World Studio) */}
        {entrances && (
          <InspectorSection
            title="Travel & Entrances"
            icon={<DoorOpen />}
            defaultOpen={placeBound || hasPassage}
          >
            {entrances}
          </InspectorSection>
        )}

        {/* COLLISION FOOTPRINT & INTERACTION POINTS */}
        <InspectorSection
          title="Footprint & Points"
          icon={<Shield />}
          count={points.length || undefined}
          defaultOpen={(!placeBound && Boolean(object.collision)) || points.length > 0}
        >
          {!placeBound && Boolean(object.collision) && (
            <CollisionFootprintEditor
              object={object}
              onChange={(collisionBox) => onChange({ ...object, collisionBox })}
            />
          )}
          <InteractionPoints
            value={object.interactionPoints}
            sources={object.comps}
            actions={['approach', 'interact', 'storyboard', 'inspect']}
            origin={effectiveOrigin}
            onChange={(interactionPoints) => onChange({ ...object, interactionPoints })}
          />
        </InspectorSection>

        {/* TRAITS, PIECES & VESSEL CREW */}
        <InspectorSection
          title="Traits & Pieces"
          icon={<Boxes />}
          count={pieceCount + traitCount || undefined}
          defaultOpen={pieceCount + traitCount > 0}
        >
          <EntityTraitsBar comps={comps} onChange={(next) => onChange({ ...object, comps: next })} />
          <LinkEventsProvider events={incoming}>
            <EntityPieces
              value={comps}
              studioButton={false}
              onChange={(next) => onChange({ ...object, comps: next })}
            />
          </LinkEventsProvider>
          <VesselCrewEditor comps={object.comps} crew={object.crew} onChange={(crew) => onChange({ ...object, crew })} />
        </InspectorSection>

        {/* VISUAL & COLLISION STATES */}
        <InspectorSection
          title="Visual States"
          icon={<Sparkles />}
          count={states.length || undefined}
          defaultOpen={states.length > 0}
        >
          <ObjectStatesEditor
            states={states}
            baseCollision={object.collision ?? ''}
            world={world}
            onChange={(next) => onChange({ ...object, states: next })}
          />
        </InspectorSection>

        {/* WORLD VISIBILITY & SIGNAL LINKS */}
        {(onChangeGating || links) && (
          <InspectorSection
            title="Visibility & Wiring"
            icon={<Flag />}
            count={gateCount + wireCount || undefined}
            defaultOpen={gateCount + wireCount > 0}
          >
            {onChangeGating && (
              <div className="grid grid-cols-2 gap-1.5 phone:grid-cols-1">
                <div className="flex flex-col gap-1">
                  <span className="font-label text-[10px] font-bold caps-8 text-dim">Shown while flag</span>
                  <FlagSelect
                    world={world}
                    value={gating?.needsFlag}
                    onChange={(needsFlag) => gate({ needsFlag })}
                    placeholder="Always"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-label text-[10px] font-bold caps-8 text-dim">Hidden while flag</span>
                  <FlagSelect
                    world={world}
                    value={gating?.hiddenIfFlag}
                    onChange={(hiddenIfFlag) => gate({ hiddenIfFlag })}
                    placeholder="Never"
                  />
                </div>
              </div>
            )}
            {links && <ThingLinksList {...links} />}
          </InspectorSection>
        )}
      </div>

      {actions.length > 0 && (
        <div className="shrink-0 border-t border-line/50 p-2">
          <ActionBar row items={actions} />
        </div>
      )}
    </div>
  )
}
