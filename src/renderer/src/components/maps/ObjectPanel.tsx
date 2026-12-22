import { MapPicture } from '../pictures/MapPicture'
import { InteractionPoints } from '../game/InteractionPoints'
import { VesselCrewEditor } from '../game/VesselCrewEditor'
import { useState } from 'react'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Boxes,
  Check,
  Copy,
  GitBranch,
  Layers,
  Maximize2,
  Minimize2,
  RotateCw,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import { objectCenter, type ObjectLayerData } from '@shared/maps'
import { ActionBar, Button, Eyebrow, Input, Segmented, ShellTabs, type MenuItem } from '../ui'
import { PictureFields } from './PictureFields'
import { CollisionFootprintEditor } from './CollisionFootprintEditor'
import { COLLISION_CHOICES } from './collisionChoices'
import { ObjectStatesEditor } from './ObjectStatesEditor'
import { FactionSelect } from '../factions/FactionSelect'
import { StoryboardBindingEditor } from '../worlds/StoryboardBindingEditor'
import { EntityPieces } from '../game/EntityPieces'
import { pickMapPicture } from './addImageLayer'

interface Props {
  object: ObjectLayerData
  world?: string
  isExpanded?: boolean
  onToggleExpand?: () => void
  onChange: (next: ObjectLayerData) => void
  onClose: () => void
  onDuplicate: () => void
  onDelete: () => void
  onBringToFront?: () => void
  onSendToBack?: () => void
}

type ObjectTab = 'attributes' | 'behaviors' | 'logic' | 'pieces'

export function ObjectPanel({
  object,
  world = '',
  isExpanded = false,
  onToggleExpand,
  onChange,
  onClose,
  onDuplicate,
  onDelete,
  onBringToFront,
  onSendToBack
}: Props) {
  const [activeTab, setActiveTab] = useState<ObjectTab>('attributes')

  const actions: MenuItem[] = [
    { label: 'Done', icon: <Check />, onSelect: onClose },
    { label: 'Duplicate', icon: <Copy />, onSelect: onDuplicate },
    { label: 'Delete', icon: <Trash2 />, danger: true, onSelect: onDelete }
  ]

  const rotate90 = () => {
    onChange({ ...object, rotation: (object.rotation + 90) % 360 })
  }

  const states = object.states ?? []


  return (
    <div className="flex min-h-0 flex-1 flex-col font-ui select-none tone-panel-95 text-[12px]">
      {/* HEADER BAR */}
      <div className="flex items-center justify-between border-b border-line px-3 py-2.5 tone-panel-80">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="h-4 w-4 text-secondary-ink shrink-0" />
          <span className="font-bold caps-5 text-ink truncate max-w-[200px]">
            {object.name || 'Map Prop'}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="text-dim hover:text-ink p-1 transition-colors"
              title={isExpanded ? 'Collapse panel (360px)' : 'Expand panel (680px)'}
            >
              {isExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="text-dim hover:text-ink p-1 transition-colors"
            title="Close Panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* SUB-TABS */}
      <ShellTabs
        value={activeTab}
        options={[
          { value: 'attributes' as const, label: 'Attributes', icon: <Sliders className="h-3 w-3" /> },
          { value: 'behaviors', label: 'States', icon: <Sparkles className="h-3 w-3" />, count: states.length },
          { value: 'logic', label: 'Storyboard', icon: <GitBranch className="h-3 w-3" /> },
          { value: 'pieces', label: 'Pieces', icon: <Boxes className="h-3 w-3" />, count: (object.comps ?? []).length }
        ]}
        onChange={setActiveTab}
      />

      {/* BODY SCROLL CONTAINER */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        {/* TAB 1: ATTRIBUTES */}
        {activeTab === 'attributes' && (
          <div className="flex flex-col gap-3">
            {/* PICTURE-FIRST PROP HEADER */}
            <div className="flex items-start gap-2.5">
              <button
                type="button"
                title="Click to replace prop artwork"
                onClick={async () => {
                  const picked = await pickMapPicture('artwork for this prop template')
                  if (picked) {
                    onChange({ ...object, image: picked.asset.id, size: picked.size })
                  }
                }}
                className="group relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden border border-line/70 tone-well-80 p-1 hover:border-accent transition-colors cursor-pointer"
              >
                {object.image ? <MapPicture image={object.image} className="max-h-full max-w-full" /> : <span className="text-[9px] text-faint">Base</span>}
                <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-bg/85 py-0.5 text-center font-label text-[8px] caps-5 text-accent opacity-0 group-hover:opacity-100 transition-opacity">
                  Swap
                </span>
              </button>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Eyebrow>Prop Template Name</Eyebrow>
                <Input
                  value={object.name}
                  placeholder="Prop Name (e.g. Wooden Chest, Campfire)"
                  onChange={(e) => onChange({ ...object, name: e.target.value })}
                  className="h-7 text-[12px]"
                />
                <FactionSelect
                  value={object.owner ?? null}
                  worldId={world || undefined}
                  placeholder="Owned by nobody"
                  onChange={(owner) => onChange({ ...object, owner: owner ?? undefined })}
                />
              </div>
            </div>

            {/* BASE COLLISION & PASSABILITY */}
            <div className="flex flex-col gap-1.5 border-t border-line/40 pt-2.5">
              <div className="flex items-center gap-1.5 text-faint">
                <Shield className="h-3 w-3 text-secondary-ink" />
                <span className="text-[10px] caps-5 ">Base Collision / Passability</span>
              </div>
              <Segmented
                value={object.collision ?? 'solid'}
                options={COLLISION_CHOICES}
                onChange={(collision) => onChange({ ...object, collision })}
              />
              {((object.collision ?? 'solid') === 'solid' || object.collision === 'bridge') && (
                <CollisionFootprintEditor
                  object={object}
                  onChange={(collisionBox) => onChange({ ...object, collisionBox })}
                />
              )}
            </div>

            {/* SPATIAL & VISUAL ATTRIBUTES */}
            <div className="flex flex-col gap-2 border-t border-line/40 pt-2.5">
              <PictureFields layer={object} onChange={onChange} />
            </div>

            <InteractionPoints
              value={object.interactionPoints}
              sources={object.comps}
              actions={['approach', 'interact', 'storyboard', 'inspect']}
              origin={objectCenter(object)}
              onChange={(interactionPoints) => onChange({ ...object, interactionPoints })}
            />
            <VesselCrewEditor comps={object.comps} crew={object.crew} onChange={(crew) => onChange({ ...object, crew })} />
            {/* QUICK TRANSFORMS & LAYERING */}
            <div className="flex flex-col gap-1.5 border-t border-line/40 pt-2.5">
              <span className="text-[10px] caps-5 text-faint">Arrangement</span>
              <div className="grid grid-cols-3 gap-1">
                <Button size="sm" variant="ghost" icon={<RotateCw className="h-3 w-3" />} onClick={rotate90} title="Rotate 90 degrees clockwise">
                  +90°
                </Button>
                {onBringToFront && (
                  <Button size="sm" variant="ghost" icon={<ArrowUpToLine className="h-3 w-3" />} onClick={onBringToFront} title="Bring prop in front of other layers">
                    Top
                  </Button>
                )}
                {onSendToBack && (
                  <Button size="sm" variant="ghost" icon={<ArrowDownToLine className="h-3 w-3" />} onClick={onSendToBack} title="Send prop behind other layers">
                    Back
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: STATE BEHAVIORS */}
        {activeTab === 'behaviors' && (
          <ObjectStatesEditor states={states} baseCollision={object.collision ?? 'solid'} world={world} onChange={(next) => onChange({ ...object, states: next })} />
        )}

        {/* TAB 3: STORYBOARD */}
        {activeTab === 'logic' && (
          <div className="flex flex-col gap-3">
            <StoryboardBindingEditor
              worldId={world}
              title={object.name}
              value={{
                storyboardId: object.storyboardId,
                subInputs: object.subInputs,
                graph: object.graph
              }}
              onChange={(binding) =>
                onChange({
                  ...object,
                  storyboardId: binding.storyboardId,
                  subInputs: binding.subInputs,
                  graph: binding.graph
                })
              }
            />
          </div>
        )}

        {activeTab === 'pieces' && (
          <EntityPieces
            value={object.comps ?? []}
            onChange={(comps) => onChange({ ...object, comps })}
          />
        )}
      </div>

      {/* FOOTER ACTIONS */}
      <ActionBar items={actions} className="shrink-0 border-t border-line/40 p-2.5" />
    </div>
  )
}
