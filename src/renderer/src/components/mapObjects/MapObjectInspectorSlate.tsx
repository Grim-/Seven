import type { MouseEvent } from 'react'
import { Aperture, Boxes, Crosshair, DoorOpen, Grid, HardDrive, Images, Maximize, RotateCcw, Shield, Sparkles, X } from 'lucide-react'
import { Trait, Traits } from '@shared/game/components'
import { PassagePiece } from '@shared/game/components/world/Passage'
import { componentClass, type ComponentDef } from '@shared/game/core'
import { cleanInteractionPoints } from '@shared/game/core/params'
import type { StoredMapObject } from '@shared/game/mapObjects'
import type { CollisionTypeId, ObjectStateRule } from '@shared/maps'
import { cn } from '../../lib/cn'
import type { UndoableSetter } from '../../lib/commandHistory'
import { failed } from '../../lib/notify'
import { FactionSelect } from '../factions/FactionSelect'
import { CollisionTypeSelect } from '../game/CollisionTypeSelect'
import { EntityPieces } from '../game/EntityPieces'
import { EntityTraitsBar } from '../game/EntityTraitsBar'
import { InteractionPoints } from '../game/InteractionPoints'
import { CollisionFootprintEditor } from '../maps/CollisionFootprintEditor'
import { InspectorSection } from '../maps/InspectorSection'
import { MAP_CELL } from '../maps/mapNewSource'
import { ObjectStatesEditor } from '../maps/ObjectStatesEditor'
import { PassageEditor } from '../maps/PassageEditor'
import { MapPicture } from '../pictures/MapPicture'
import { InlineEdit, VectorField, openMenu, type MenuItem } from '../ui'
import { StoryMarkdownInput } from '../worlds/inspector/StoryLinkInput'
import type { PickedObjectPart, StageMode } from './MapObjectStage'
import { naturalSize, usePictureChoices, type PickedLook } from './usePictureChoices'

const TILE_PRESETS: { label: string; w: number; h: number }[] = [
  { label: '1×1', w: MAP_CELL, h: MAP_CELL },
  { label: '1×2', w: MAP_CELL, h: MAP_CELL * 2 },
  { label: '2×2', w: MAP_CELL * 2, h: MAP_CELL * 2 },
  { label: '3×3', w: MAP_CELL * 3, h: MAP_CELL * 3 }
]

interface Props {
  object: StoredMapObject
  state: ObjectStateRule | null
  onSelectState: (id: string | null) => void
  onPatchState: (id: string, patch: Partial<ObjectStateRule>, label: string) => void
  picked: PickedObjectPart
  onPick: (picked: PickedObjectPart) => void
  onMode: (mode: StageMode) => void
  onOpenPiecesSlate: () => void
  set: UndoableSetter<StoredMapObject>
}

export function MapObjectInspectorSlate({
  object,
  state,
  onSelectState,
  onPatchState,
  picked,
  onPick,
  onMode,
  onOpenPiecesSlate,
  set
}: Props) {
  const comps = object.comps ?? []
  const states = object.states ?? []
  const points = cleanInteractionPoints(object.interactionPoints)

  const traitHolder = comps.find((c) => c.type === Traits.type)
  const traitCount = (Array.isArray(traitHolder?.comps) ? (traitHolder.comps as ComponentDef[]) : []).filter((c) => c.type === Trait.type).length
  const hasPassage = comps.some((c) => c.type === PassagePiece.type)
  const pieceCount = comps.filter((c) => !componentClass(c.type)?.AUTHORING && c.type !== PassagePiece.type).length

  const activeImage = state?.image || object.image
  const activeCollision = state?.collision ?? object.collision

  const applyLook = (pick: PickedLook | null) =>
    state
      ? onPatchState(state.id, { image: pick?.image || undefined }, 'State picture')
      : set(
          (o) => ({
            ...o,
            image: pick?.image ?? '',
            size: pick?.size ?? o.size,
            graphicSource: pick?.source
          }),
          pick ? 'Pick picture' : 'Clear picture'
        )

  const pictures = usePictureChoices(object, activeImage, applyLook)

  const ownSize = () =>
    void naturalSize(object.image, object.graphicSource)
      .then((own) => set((o) => ({ ...o, size: own }), "Picture's own size"))
      .catch(failed("Could not read the picture's size"))

  const setCollision = (next: CollisionTypeId) =>
    state ? onPatchState(state.id, { collision: next }, 'State collision') : set((o) => ({ ...o, collision: next }), 'Collision')

  const pictureItems: MenuItem[] = [
    ...pictures.items,
    ...(state
      ? [
          {
            label: 'Use base picture',
            icon: <RotateCcw className="h-3.5 w-3.5" />,
            disabled: !state.image,
            onSelect: () => onPatchState(state.id, { image: undefined }, 'State picture')
          }
        ]
      : [{ label: "Picture's own size", icon: <Maximize className="h-3.5 w-3.5" />, disabled: !object.image, onSelect: ownSize }])
  ]

  const showPictureMenu = (e: MouseEvent) => {
    e.preventDefault()
    openMenu(e, state ? `${state.name || 'State'} picture` : 'Picture', pictureItems)
  }

  const tilesW = Number((object.size.w / MAP_CELL).toFixed(2))
  const tilesH = Number((object.size.h / MAP_CELL).toFixed(2))

  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-y-auto font-ui text-[12px] select-none tone-panel-95">
      {pictures.picker}

      {/* TOP IDENTITY, ARTWORK, DESCRIPTION & DIMENSIONS DECK */}
      <div className="flex flex-col gap-2 border-b border-line/50 tone-panel-85 p-2.5">
        {state && (
          <div className="flex items-center justify-between gap-2 border border-accent/50 bg-accent/10 px-2 py-1 text-[11px]">
            <span className="truncate font-semibold text-accent">
              Editing state: {state.name || 'Unnamed state'}
            </span>
            <button
              type="button"
              onClick={() => onSelectState(null)}
              title="Return to Base look"
              className="inline-flex cursor-pointer items-center gap-1 font-label text-[9.5px] font-bold caps-5 text-dim hover:text-ink"
            >
              Base <X className="h-3 w-3" />
            </button>
          </div>
        )}

        <div className="flex items-start gap-2.5">
          <button
            type="button"
            title="Click or right-click to pick artwork (Seven, sprite sheet, tilesheet, disk, or generate)"
            onClick={showPictureMenu}
            onContextMenu={showPictureMenu}
            className="group relative flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden border border-line/70 tone-well-80 p-1 transition-colors hover:border-accent"
          >
            {activeImage ? (
              <MapPicture image={activeImage} alt={object.name} className="max-h-full max-w-full object-contain" />
            ) : (
              <Images className="h-5 w-5 text-faint" />
            )}
            <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-bg/85 py-0.5 text-center font-label text-[8px] caps-5 text-accent opacity-0 transition-opacity group-hover:opacity-100">
              {state ? 'State Art' : 'Art'}
            </span>
          </button>

          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <InlineEdit
                value={object.name}
                required
                placeholder="Object name"
                onSave={(name) => set((o) => ({ ...o, name }), 'Rename')}
                className="min-w-0 flex-1 truncate text-[13px] font-bold text-ink"
              />
              <span
                className="shrink-0 border border-line/45 tone-well-60 px-1.5 py-0.5 font-data text-[10px] text-dim"
                title={`Covers ${tilesW} × ${tilesH} map tiles (${MAP_CELL}px grid)`}
              >
                {tilesW}×{tilesH}t
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1 phone:grid-cols-1">
              <CollisionTypeSelect value={activeCollision} onChange={(c) => setCollision(c ?? '')} />
              <FactionSelect
                value={object.owner ?? null}
                placeholder="No owner"
                onChange={(owner) => set((o) => ({ ...o, owner: owner ?? undefined }), 'Owner')}
              />
            </div>
          </div>
        </div>

        {/* DIRECT 1-CLICK PICTURE SOURCE STRIP */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => pictures.items[0]?.onSelect?.()}
            title="Pick from Seven library or a Sprite Studio sheet"
            className="inline-flex h-6 cursor-pointer items-center gap-1 border border-line/50 tone-well-60 px-1.5 text-[10px] font-semibold text-dim transition-colors hover:border-accent hover:text-ink"
          >
            <Images className="h-3 w-3 text-accent" /> Library / Sprite
          </button>
          <button
            type="button"
            onClick={() => pictures.items[1]?.onSelect?.()}
            title="Slice a tile directly from a tilesheet"
            className="inline-flex h-6 cursor-pointer items-center gap-1 border border-line/50 tone-well-60 px-1.5 text-[10px] font-semibold text-dim transition-colors hover:border-accent hover:text-ink"
          >
            <Grid className="h-3 w-3 text-secondary-ink" /> Tilesheet
          </button>
          <button
            type="button"
            onClick={() => pictures.items[2]?.onSelect?.()}
            title="Import image from disk"
            className="inline-flex h-6 cursor-pointer items-center gap-1 border border-line/50 tone-well-60 px-1.5 text-[10px] font-semibold text-dim transition-colors hover:border-accent hover:text-ink"
          >
            <HardDrive className="h-3 w-3" /> Disk
          </button>
          <button
            type="button"
            onClick={() => pictures.items[3]?.onSelect?.()}
            title="Generate artwork"
            className="inline-flex h-6 cursor-pointer items-center gap-1 border border-line/50 tone-well-60 px-1.5 text-[10px] font-semibold text-dim transition-colors hover:border-accent hover:text-ink"
          >
            <Aperture className="h-3 w-3 text-tint-purple" /> Generate
          </button>
          {state && state.image && (
            <button
              type="button"
              onClick={() => onPatchState(state.id, { image: undefined }, 'State picture')}
              title="Revert state to base picture"
              className="inline-flex h-6 cursor-pointer items-center gap-1 border border-line/50 tone-well-60 px-1.5 text-[10px] font-semibold text-dim transition-colors hover:border-accent hover:text-ink"
            >
              <RotateCcw className="h-3 w-3" /> Base art
            </button>
          )}
        </div>

        {/* ALWAYS-VISIBLE DESCRIPTION */}
        <StoryMarkdownInput
          value={object.description}
          onValue={(description) => set((o) => ({ ...o, description }), 'Edit description', 'description')}
          placeholder="Description (what players & agents see when inspecting or talking to it)…"
          className="min-h-14 text-[11.5px] leading-snug"
        />

        {/* CANVAS PIXEL DIMENSIONS + QUICK TILE PRESETS */}
        <div className="flex flex-col gap-1 pt-0.5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Dimensions</span>
            <div className="flex items-center gap-1">
              {TILE_PRESETS.map((preset) => {
                const active = object.size.w === preset.w && object.size.h === preset.h
                return (
                  <button
                    key={preset.label}
                    type="button"
                    title={`${preset.w}×${preset.h} px (${preset.label} tiles)`}
                    onClick={() => set((o) => ({ ...o, size: { w: preset.w, h: preset.h } }), `Size ${preset.label}`)}
                    className={cn(
                      'h-5 cursor-pointer border px-1.5 font-data text-[9.5px] transition-colors',
                      active
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
                    )}
                  >
                    {preset.label}
                  </button>
                )
              })}
              <button
                type="button"
                disabled={!object.image}
                title="Reset to the picture's natural pixel dimensions"
                onClick={ownSize}
                className="h-5 cursor-pointer border border-line/45 tone-well-60 px-1.5 font-label text-[9px] font-bold caps-5 text-dim transition-colors hover:border-accent hover:text-ink disabled:cursor-default disabled:opacity-35"
              >
                Own
              </button>
            </div>
          </div>
          <VectorField
            value={[object.size.w, object.size.h]}
            labels={['W', 'H']}
            min={8}
            max={512}
            step={1}
            unit="px"
            proportional
            initialLink="all"
            onChange={([w, h]) =>
              set(
                (o) => ({
                  ...o,
                  size: { w: Math.max(4, Math.round(w)), h: Math.max(4, Math.round(h)) }
                }),
                'Resize picture'
              )
            }
          />
        </div>
      </div>

      {/* TRAVEL & PASSAGE */}
      <InspectorSection title="Travel & Passage" icon={<DoorOpen />} defaultOpen={hasPassage}>
        <PassageEditor
          object={{
            id: object.id,
            kind: 'object',
            name: object.name,
            visible: true,
            opacity: 1,
            image: object.image,
            offset: { x: 0, y: 0 },
            zoom: { min: null, max: null },
            size: object.size,
            scale: 1,
            rotation: 0,
            comps: object.comps
          }}
          onChange={(next) => set((o) => ({ ...o, comps: next.comps ?? [] }), 'Passage')}
        />
      </InspectorSection>

      {/* COLLISION FOOTPRINT */}
      <InspectorSection
        title="Collision Footprint"
        icon={<Shield />}
        defaultOpen={Boolean(activeCollision)}
        actions={
          Boolean(activeCollision) ? (
            <button
              type="button"
              onClick={() => onMode('footprint')}
              title="Drag a new footprint rectangle directly on the stage [C]"
              className="h-5 cursor-pointer border border-line/50 tone-well-60 px-1.5 font-label text-[9px] font-bold caps-5 text-dim transition-colors hover:border-accent hover:text-accent"
            >
              Draw [C]
            </button>
          ) : undefined
        }
      >
        {activeCollision ? (
          <CollisionFootprintEditor
            object={{ ...object, image: activeImage, collision: activeCollision }}
            hidePreview
            onChange={(collisionBox) => set((o) => ({ ...o, collisionBox }), 'Footprint')}
          />
        ) : (
          <span className="text-[11px] text-faint">
            Walkable ground — select a collision type above to block or shape movement.
          </span>
        )}
      </InspectorSection>

      {/* INTERACTION POINTS */}
      <InspectorSection
        title="Interaction Points"
        icon={<Crosshair />}
        count={points.length || undefined}
        defaultOpen={points.length > 0}
      >
        <InteractionPoints
          value={object.interactionPoints}
          sources={object.comps}
          actions={['approach', 'interact', 'storyboard', 'inspect']}
          onPickStage={() => onMode('point')}
          selectedIndex={typeof picked === 'number' ? picked : null}
          onSelectIndex={(idx) => onPick(idx)}
          onChange={(interactionPoints) => set((o) => ({ ...o, interactionPoints }), 'Interaction points')}
        />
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
          baseCollision={object.collision}
          activeStateId={state?.id ?? null}
          onSelectState={onSelectState}
          onChange={(next) => set((o) => ({ ...o, states: next }), 'Edit states')}
        />
      </InspectorSection>

      {/* TRAITS & PIECES */}
      <InspectorSection
        title="Traits & Pieces"
        icon={<Boxes />}
        count={pieceCount + traitCount || undefined}
        defaultOpen={pieceCount + traitCount > 0}
        actions={
          <button
            type="button"
            onClick={onOpenPiecesSlate}
            title="Open dedicated Pieces Slate alongside the stage"
            className="h-5 cursor-pointer border border-line/50 tone-well-60 px-1.5 font-label text-[9px] font-bold caps-5 text-dim transition-colors hover:border-accent hover:text-accent"
          >
            Slate
          </button>
        }
      >
        <EntityTraitsBar comps={comps} onChange={(next) => set((o) => ({ ...o, comps: next }), 'Edit traits')} />
        <EntityPieces
          value={comps}
          studioButton={false}
          onChange={(next) => set((o) => ({ ...o, comps: next }), 'Edit pieces')}
        />
      </InspectorSection>
    </div>
  )
}
