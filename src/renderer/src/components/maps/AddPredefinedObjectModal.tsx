import { useMemo, useState } from 'react'
import { Image, Plus } from 'lucide-react'
import type { CollisionTypeId, ConditionGating, MapData, ObjectLayerData } from '@shared/maps'
import type { Point } from '@shared/shapes'
import { newObject } from '@shared/maps'
import { PREDEFINED_OBJECTS, type PredefinedObject } from '@shared/game/predefinedObjects'
import { objectLayerFrom, type StoredMapObject } from '@shared/game/mapObjects'
import { pieceName } from '@shared/game/core/registry'
import { componentClass } from '@shared/game/core'
import { Button, Input, Modal, SearchBar } from '../ui'
import { MapPicture } from '../pictures/MapPicture'
import { pickMapPicture } from './addImageLayer'
import { FlagSelect } from '../game/FlagSelect'
import { CollisionTypeSelect } from '../game/CollisionTypeSelect'
import { collisionLabel, useCollisionTypes } from '../game/useCollisionTypes'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { cn } from '../../lib/cn'

interface Props {
  world?: string
  map?: MapData
  placeName?: string
  at: Point
  onClose: () => void
  onPlaced: (object: ObjectLayerData, gating?: ConditionGating) => void | Promise<void>
}

export function AddPredefinedObjectPanel({ world = '', at, placeName, onClose, onPlaced }: Props) {
  const libraryObjects: StoredMapObject[] = useLive(() => engine('mapObjects.list'), 'mapObjects.changed') ?? []

  const [selectedTemplate, setSelectedTemplate] = useState<PredefinedObject | StoredMapObject>(PREDEFINED_OBJECTS[0])
  const [name, setName] = useState(PREDEFINED_OBJECTS[0].name)
  const [collision, setCollision] = useState<CollisionTypeId>(placeName ? 'when_allowed' : PREDEFINED_OBJECTS[0].collision)
  const collisionTypes = useCollisionTypes()
  const [needsFlag, setNeedsFlag] = useState('')
  const [hiddenIfFlag, setHiddenIfFlag] = useState('')
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState('')
  const [category, setCategory] = useState<string>('All')
  const [query, setQuery] = useState('')

  const categories = libraryObjects.length > 0
    ? ['All', 'Library', 'Containers', 'Doors & Portals', 'Interactables', 'Environment']
    : ['All', 'Containers', 'Doors & Portals', 'Interactables', 'Environment']

  const filtered = useMemo(() => {
    const byCat =
      category === 'Library'
        ? libraryObjects
        : category === 'All'
          ? [...libraryObjects, ...PREDEFINED_OBJECTS]
          : PREDEFINED_OBJECTS.filter((o) => o.category === category)
    const q = query.trim().toLowerCase()
    if (!q) return byCat
    return byCat.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.description.toLowerCase().includes(q) ||
        ('tags' in o && o.tags.some((t) => t.toLowerCase().includes(q)))
    )
  }, [category, libraryObjects, query])

  const handleSelect = (tmpl: PredefinedObject | StoredMapObject) => {
    setSelectedTemplate(tmpl)
    setName(tmpl.name)
    if (!placeName) setCollision(tmpl.collision)
  }

  const commit = async (object: ObjectLayerData, gating?: ConditionGating) => {
    if (saving) return
    setSaving(true)
    setFailure('')
    try {
      await onPlaced(object, gating)
      onClose()
    } catch (error) {
      setFailure(error instanceof Error ? error.message : String(error))
      setSaving(false)
    }
  }

  const handlePlacePredefined = () => {
    const object = objectLayerFrom({ ...selectedTemplate, collision }, at, name.trim() || selectedTemplate.name)
    const gating = needsFlag.trim() || hiddenIfFlag.trim()
      ? { needsFlag: needsFlag.trim() || undefined, hiddenIfFlag: hiddenIfFlag.trim() || undefined }
      : undefined
    void commit(object, gating)
  }

  const handleCustomPicture = async () => {
    const picked = await pickMapPicture('a picture for the map object')
    if (!picked) return
    const customName = picked.asset.name.replace(/\.[^.]+$/, '')
    const object = newObject(customName, picked.asset.id, picked.size, at)
    object.collision = collision
    await commit(object)
  }

  return (
    <fieldset disabled={saving} className="flex h-full min-h-0 flex-1 flex-col overflow-hidden font-ui select-none">
      {failure && <p role="alert" className="border-b border-alert/40 bg-alert/10 px-3 py-1.5 text-xs text-alert">{failure}</p>}

      {/* SEARCH + CATEGORY CHIPS */}
      <div className="flex shrink-0 flex-col gap-1.5 border-b border-line/50 tone-panel-80 p-2.5">
        <div className="flex items-center gap-1.5">
          <SearchBar
            value={query}
            onChange={setQuery}
            onClear={() => setQuery('')}
            count={filtered.length}
            placeholder="Filter objects…"
            className="min-w-0 flex-1"
          />
          <Button
            size="sm"
            variant="secondary"
            icon={<Image className="h-3.5 w-3.5 text-accent" />}
            onClick={() => void handleCustomPicture()}
            title="Create a new prop directly from any image"
          >
            From Art
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={cn(
                'h-6 cursor-pointer border px-2 font-label text-[10px] font-bold caps-5 transition-colors',
                category === cat
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/45 tone-well-50 text-dim hover:text-ink'
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* SCROLLABLE VISUAL PROP GRID */}
      <div className="grid min-h-0 flex-1 grid-cols-2 content-start gap-1.5 overflow-y-auto p-2.5 phone:grid-cols-1">
        {filtered.map((tmpl) => {
          const isSelected = selectedTemplate.id === tmpl.id
          const pieces = (tmpl.comps ?? []).filter((c) => !componentClass(c.type)?.AUTHORING)
          return (
            <button
              key={tmpl.id}
              type="button"
              onClick={() => handleSelect(tmpl)}
              onDoubleClick={() => {
                handleSelect(tmpl)
                const object = objectLayerFrom({ ...tmpl, collision: placeName ? collision : tmpl.collision }, at, tmpl.name)
                void commit(object)
              }}
              title={`${tmpl.name}${tmpl.description ? ` — ${tmpl.description}` : ''} (double-click to place immediately)`}
              className={cn(
                'flex cursor-pointer items-center gap-2 border p-1.5 text-left transition-colors',
                isSelected
                  ? 'border-accent bg-accent/12 text-ink'
                  : 'border-line/45 tone-well-45 text-dim hover:border-line hover:text-ink'
              )}
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-line/60 tone-well-80 p-1">
                <MapPicture image={tmpl.image} alt={tmpl.name} className="max-h-full max-w-full object-contain" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[11.5px] font-bold text-ink">{tmpl.name}</span>
                <div className="flex flex-wrap items-center gap-1 text-[9.5px]">
                  <span className="border border-secondary-ink/35 px-1 font-label caps text-secondary-ink">
                    {collisionLabel(collisionTypes, tmpl.collision)}
                  </span>
                  <span className="font-data text-faint">
                    {tmpl.size.w}×{tmpl.size.h}
                  </span>
                  {pieces.length > 0 && (
                    <span className="truncate border border-tint-cyan/35 px-1 text-tint-cyan">
                      {pieces.length === 1 ? pieceName(pieces[0].type) : `${pieces.length} pieces`}
                    </span>
                  )}
                </div>
              </div>
            </button>
          )
        })}
      </div>

      {/* PINNED PLACEMENT CONFIG DECK */}
      <div className="flex shrink-0 flex-col gap-2 border-t border-line/60 tone-panel-85 p-2.5">
        <div className="flex items-center gap-2">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-line/70 tone-well-80 p-1">
            <MapPicture image={selectedTemplate.image} alt={name} className="max-h-full max-w-full object-contain" />
          </div>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Object name"
            className="h-7 min-w-0 flex-1 text-[12px] font-bold"
          />
          <div className="w-36 shrink-0">
            <CollisionTypeSelect value={collision} onChange={(v) => setCollision(v ?? '')} />
          </div>
        </div>

        {Boolean(world) && (
          <div className="grid grid-cols-2 gap-1.5 phone:grid-cols-1">
            <FlagSelect
              world={world}
              value={needsFlag}
              onChange={(f) => setNeedsFlag(f ?? '')}
              placeholder="Shown if flag…"
            />
            <FlagSelect
              world={world}
              value={hiddenIfFlag}
              onChange={(f) => setHiddenIfFlag(f ?? '')}
              placeholder="Hidden if flag…"
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <span className="font-data text-[10.5px] text-faint">
            At {Math.round(at.x)}, {Math.round(at.y)} · {selectedTemplate.size.w}×{selectedTemplate.size.h}px
          </span>
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={handlePlacePredefined}
            >
              {saving ? 'Placing…' : placeName ? `Place ${placeName}` : 'Place Object'}
            </Button>
          </div>
        </div>
      </div>
    </fieldset>
  )
}

export function AddPredefinedObjectModal(props: Props) {
  return (
    <Modal
      open
      title={props.placeName ? `Place ${props.placeName}` : `Place Map Object at (${props.at.x}, ${props.at.y})`}
      onClose={props.onClose}
      wide
    >
      <AddPredefinedObjectPanel {...props} />
    </Modal>
  )
}
