import { useMemo, useState, type MouseEvent } from 'react'
import { ArrowDown, ArrowUp, Box, Boxes, Flag, Grid, Plus, SlidersHorizontal, Sparkles, Trash2, X } from 'lucide-react'
import { toId } from '@shared/ids'
import { Trait, Traits } from '@shared/game/components'
import { componentClass, pieceName, type ComponentDef } from '@shared/game/core/registry'
import { blankStoredMapObject, type StoredMapObject } from '@shared/game/mapObjects'
import type { ObjectStateRule } from '@shared/maps'
import { cn } from '../../lib/cn'
import { useUndoableState } from '../../lib/commandHistory'
import { useEscapeLayer } from '../../lib/escape'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { useUnsaved } from '../../lib/useUnsaved'
import { useViewPlace } from '../../lib/viewPlace'
import { forgetUnsaved } from '../../store/unsaved'
import type { KindScreenProps } from '../../registries/kinds'
import { toast } from '../../store/toasts'
import { CanvasStudio, type CanvasStudioSlateDef } from '../canvasEditor'
import { EntityPieces } from '../game/EntityPieces'
import { EntityTraitsBar } from '../game/EntityTraitsBar'
import { ObjectStateFields, newObjectState, reordered } from '../maps/ObjectStatesEditor'
import { openPortableExport, openPortableImport } from '../portability/portabilityStore'
import { StudioHeader } from '../studio/StudioHeader'
import { tagSuggestions } from '../studio/tagCounts'
import { EmptyState, InlineEdit, Popover, Segmented, StageChip, StageChips, confirmDelete, openMenu, type MenuItem } from '../ui'
import { MapObjectInspectorSlate } from './MapObjectInspectorSlate'
import { clearMapObjectDraft, getMapObjectDraft, isMapObjectDraftId, newMapObjectId, stashMapObjectDraft } from './mapObjectNewSource'
import { MapObjectStage, type PickedObjectPart, type StageMode } from './MapObjectStage'
import { ObjectPlayerView } from './ObjectPlayerView'

const EMPTY: StoredMapObject[] = []

const MODES: { value: StageMode; label: string; hint: string }[] = [
  { value: 'select', label: 'Select', hint: 'Pan, zoom, and click picture, footprint or points [Esc]' },
  { value: 'footprint', label: 'Draw footprint', hint: 'Drag across the picture to draw the footprint [C]' },
  { value: 'point', label: 'Add point', hint: 'Click on the picture to drop an interaction point [I]' },
  { value: 'player', label: 'Player view', hint: 'See and try it as a player meets it in play [P]' }
]

/** Map Object Studio's editor on `CanvasStudio`: zoomable `Viewport` stage + dockable/floating `GraphCanvasSlate` windows. */
export function MapObjectStudio({ id, select }: KindScreenProps) {
  const isDraft = isMapObjectDraftId(id)
  const draft = isDraft && id ? getMapObjectDraft(id) : null
  const got = useLive(
    () => (id && !isDraft ? engine('mapObjects.get', { id }) : Promise.resolve(null)),
    'mapObjects.changed',
    [id, isDraft]
  )
  if (!id) return null
  if (isDraft) {
    if (!draft) return <EmptyState title="Draft closed">Pick a starter or press New in Map Object Studio.</EmptyState>
    return <Editor key={id} draftId={id} start={draft.object} savedId={null} fromTemplate={draft.fromTemplate} select={select} />
  }
  if (got === undefined) return <EmptyState title="Loading">One moment.</EmptyState>
  if (!got || toId(got.id) !== toId(id)) return <EmptyState title="Not found">This map object was not found or has been removed.</EmptyState>
  return <Editor key={got.id} draftId={null} start={got} savedId={got.id} select={select} />
}

function Editor({
  draftId,
  start,
  savedId: initialSavedId,
  fromTemplate,
  select
}: {
  draftId: string | null
  start: StoredMapObject
  savedId: string | null
  fromTemplate?: string
  select: KindScreenProps['select']
}) {
  const all = useLive<StoredMapObject[]>(() => engine('mapObjects.list'), 'mapObjects.changed', []) ?? EMPTY
  const tags = useMemo(() => tagSuggestions(all), [all])
  const [savedId, setSavedId] = useState<string | null>(initialSavedId)
  const [saving, setSaving] = useState(false)
  const [object, set, history] = useUndoableState<StoredMapObject>(`map_object:${start.id}`, () => structuredClone(start))
  /** The object as opened or last saved. */
  const [snapshot, setSnapshot] = useState<string>(() => JSON.stringify(start))

  const savedEntry = useMemo(() => (savedId ? all.find((o) => o.id === savedId) ?? null : null), [all, savedId])
  const edited = useMemo(() => JSON.stringify(object) !== snapshot, [object, snapshot])
  const isDirty = savedId === null || edited

  const [showGrid, setShowGrid] = useViewPlace<boolean>('mapObjectStudio.showGrid', true)
  const [slatesOpen, setSlatesOpen] = useViewPlace<Record<string, boolean>>('mapObjectStudio.slates.v2', {
    inspector: true,
    pieces: false
  })
  const [mode, setMode] = useState<StageMode>('select')
  const [picked, setPicked] = useState<PickedObjectPart>(null)
  const [focus, setFocus] = useState<number | null>(null)
  useEscapeLayer(mode === 'player', () => setMode('select'))

  const [stateId, setStateId] = useState<string | null>(null)
  const states = object.states ?? []
  const state = states.find((s) => s.id === stateId) ?? null
  const comps = object.comps ?? []

  const traitHolder = comps.find((c) => c.type === Traits.type)
  const traitCount = (Array.isArray(traitHolder?.comps) ? (traitHolder.comps as ComponentDef[]) : []).filter((c) => c.type === Trait.type).length
  const pieceCount = comps.filter((c) => !componentClass(c.type)?.AUTHORING).length

  const setStates = (next: ObjectStateRule[], label: string) => set((o) => ({ ...o, states: next }), label)
  const patchState = (id: string, patch: Partial<ObjectStateRule>, label: string) =>
    setStates(states.map((s) => (s.id === id ? { ...s, ...patch } : s)), label)
  const addState = () => {
    const made = newObjectState(states, object.collision)
    setStates(reordered([made, ...states]), 'Add state')
    setStateId(made.id)
  }
  const moveState = (index: number, by: number) => {
    const next = [...states]
    const [rule] = next.splice(index, 1)
    next.splice(index + by, 0, rule)
    setStates(reordered(next), 'Reorder states')
  }
  const deleteState = (id: string) => {
    if (stateId === id) setStateId(null)
    setStates(states.filter((s) => s.id !== id), 'Delete state')
  }
  const stateItems = (rule: ObjectStateRule, index: number): MenuItem[] => [
    { label: 'Checked earlier', icon: <ArrowUp className="h-3.5 w-3.5" />, disabled: index === 0, onSelect: () => moveState(index, -1) },
    { label: 'Checked later', icon: <ArrowDown className="h-3.5 w-3.5" />, disabled: index === states.length - 1, onSelect: () => moveState(index, 1) },
    { label: 'Delete state', icon: <Trash2 className="h-3.5 w-3.5" />, danger: true, onSelect: () => deleteState(rule.id) }
  ]

  const openPieces = () => setSlatesOpen({ ...slatesOpen, pieces: true })
  const openPiece = (index: number) => {
    setFocus(index)
    openPieces()
  }
  const pieceMenu = (e: MouseEvent, index: number) =>
    openMenu(e, pieceName(comps[index].type), [
      { label: 'Edit in Pieces Slate', icon: <Boxes className="h-3.5 w-3.5" />, onSelect: () => openPiece(index) },
      {
        label: 'Remove piece',
        icon: <Trash2 className="h-3.5 w-3.5" />,
        danger: true,
        onSelect: () => set((o) => ({ ...o, comps: (o.comps ?? []).filter((_, i) => i !== index) }), 'Remove piece')
      }
    ])
  const menuOn = (items: MenuItem[], title: string) => (e: MouseEvent) => {
    e.preventDefault()
    openMenu(e, title, items)
  }

  /** Saves over the saved object; false when it could not. */
  const handleOverwrite = async (): Promise<boolean> => {
    if (!savedId || saving) return false
    const nextName = object.name.trim() || savedEntry?.name || 'Map Object'
    setSaving(true)
    try {
      const saved = await engine('mapObjects.save', {
        object: { ...structuredClone(object), id: savedId, name: nextName, updatedAt: Date.now() },
        previousId: savedId
      })
      set(() => structuredClone(saved), `Overwrite "${saved.name}"`)
      setSavedId(saved.id)
      setSnapshot(JSON.stringify(saved))
      toast.success('Map Object Saved', `Updated "${saved.name}"`)
      return true
    } catch (err) {
      failed('Could not save map object')(err)
      return false
    } finally {
      setSaving(false)
    }
  }

  /** Saves it as a new object; null when it could not. */
  const storeAsNew = async (rawName: string): Promise<StoredMapObject | null> => {
    if (saving) return null
    const name = rawName.trim() || object.name.trim() || 'New Object'
    setSaving(true)
    try {
      const saved = await engine('mapObjects.save', {
        object: { ...structuredClone(object), id: newMapObjectId(), name, updatedAt: Date.now() }
      })
      if (draftId) clearMapObjectDraft(draftId)
      set(() => structuredClone(saved), `Save "${saved.name}"`)
      setSavedId(saved.id)
      setSnapshot(JSON.stringify(saved))
      toast.success('Saved New Map Object', `"${saved.name}" saved to vault`)
      return saved
    } catch (err) {
      failed('Could not save map object')(err)
      return null
    } finally {
      setSaving(false)
    }
  }

  const { hold, leave } = useUnsaved({
    name: object.name || 'Map Object',
    unsaved: edited,
    partOf: savedId ? [{ kind: 'map_object', id: savedId }] : undefined,
    save: async () => (savedId ? handleOverwrite() : (await storeAsNew(object.name)) !== null),
    discard: () => setSnapshot(JSON.stringify(object))
  })

  const handleSaveAsNew = async (name: string) => {
    const saved = await storeAsNew(name)
    if (!saved) return
    hold(false)
    select({ kind: 'map_object', id: saved.id })
  }

  const handleNewBlank = () =>
    leave(() => {
      const fresh = stashMapObjectDraft({ ...blankStoredMapObject(), name: 'New Object' })
      select({ kind: 'map_object', id: fresh.id })
    })

  const handleImport = () => {
    openPortableImport({
      targetKind: 'map_object',
      onImported: (imported) => {
        const hit = imported.find((i) => i.kind === 'map_object' && i.id)
        if (hit?.id) select({ kind: 'map_object', id: hit.id })
      }
    })
  }

  const handleExport = () => {
    if (!savedId) {
      toast.info('Save First', 'Save this map object before exporting it.')
      return
    }
    openPortableExport({ kind: 'map_object', entries: [savedId] })
  }

  const handleDelete = () => {
    if (!savedId) return
    confirmDelete(`Delete "${object.name || 'Map Object'}"?`, 'This saved map object template will be removed from your vault.', async () => {
      try {
        await engine('mapObjects.delete', { id: savedId })
        toast.info('Deleted Map Object', `"${object.name}" removed`)
        forgetUnsaved('map_object', savedId)
        select(null)
      } catch (err) {
        failed('Could not delete map object')(err)
      }
    })
  }

  const slates: CanvasStudioSlateDef[] = [
    {
      id: 'inspector',
      label: 'Object',
      title: `Object · ${object.name || 'Unnamed'}`,
      shortTitle: 'Object',
      tag: 'OBJECT',
      group: 'slates',
      icon: <SlidersHorizontal />,
      defaultOpen: true,
      defaultDock: 'right',
      defaultWidth: 410,
      defaultHeight: 620,
      minWidth: 340,
      render: () => (
        <MapObjectInspectorSlate
          object={object}
          state={state}
          onSelectState={setStateId}
          onPatchState={patchState}
          picked={picked}
          onPick={setPicked}
          onMode={setMode}
          onOpenPiecesSlate={openPieces}
          set={set}
        />
      )
    },
    {
      id: 'pieces',
      label: 'Pieces',
      title: `Pieces & Traits · ${object.name || 'Object'}`,
      shortTitle: 'Pieces',
      tag: 'PIECES',
      group: 'slates',
      tone: 'cyan',
      icon: <Boxes />,
      badge: pieceCount + traitCount || undefined,
      defaultOpen: false,
      defaultDock: 'left',
      defaultWidth: 400,
      defaultHeight: 580,
      minWidth: 330,
      render: () => (
        <div className="flex h-full min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3 tone-panel-95">
          <EntityTraitsBar comps={comps} onChange={(next) => set((o) => ({ ...o, comps: next }), 'Edit traits')} />
          <EntityPieces
            value={comps}
            focus={focus}
            studioButton={false}
            onChange={(next) => set((o) => ({ ...o, comps: next }), 'Edit pieces')}
          />
        </div>
      )
    }
  ]

  const currentName = savedEntry?.name ?? object.name ?? 'New Object'
  const statusLabel = savedId === null ? (fromTemplate ? 'Template Draft' : 'Unsaved') : isDirty ? 'Modified' : 'Saved'

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
      <StudioHeader
        className="border-line/50"
        onBack={() => leave(() => select(null))}
        backLabel="Map Objects"
        lead={<Box className="h-4 w-4 text-accent" />}
        name={object.name}
        onRename={(name) => set((o) => ({ ...o, name }), 'Rename')}
        tags={object.tags}
        onTags={(next) => set((o) => ({ ...o, tags: next }), 'Edit tags')}
        tagSuggestions={tags}
        description={object.description}
        onDescription={(description) => set((o) => ({ ...o, description }), 'Edit description', 'description')}
        status={
          <span
            className={cn(
              'border px-1.5 py-0.5 font-label text-[9.5px] caps-8',
              savedId && !isDirty ? 'border-accent/45 bg-accent/12 text-accent' : 'border-line/45 tone-well-70 text-dim'
            )}
            title={
              savedId === null
                ? 'Not saved to vault yet — open Save As when ready'
                : isDirty
                  ? 'Unsaved edits — open Save to overwrite or Save as New'
                  : 'All changes saved'
            }
          >
            {statusLabel}
          </span>
        }
        onNew={handleNewBlank}
        newTitle="Start a new unsaved blank map object"
        save={{
          current: currentName,
          suggestedNewName: savedId
            ? object.name.trim() && object.name.trim() !== currentName
              ? object.name.trim()
              : `${currentName} (Copy)`
            : object.name.trim() || 'New Object',
          canUpdate: savedId !== null,
          isBuiltin: savedId === null && Boolean(fromTemplate),
          primaryWhenUpdatable: true,
          busy: saving,
          onUpdate: () => void handleOverwrite(),
          onSaveCopy: (name) => void handleSaveAsNew(name)
        }}
        portability={{
          onImport: handleImport,
          importLabel: 'Import Map Object…',
          onExport: handleExport,
          exportLabel: `Export "${object.name || 'Map Object'}"…`
        }}
        onDelete={savedId ? handleDelete : undefined}
        deleteTitle={savedId ? `Delete "${currentName}"` : undefined}
        editorControls={
          <>
            <Segmented value={mode} options={MODES} onChange={setMode} />
            <button
              type="button"
              onClick={() => setShowGrid(!showGrid)}
              title="Toggle 32px map tile grid overlay"
              className={cn(
                'inline-flex h-6 cursor-pointer items-center gap-1 border px-2 font-ui text-[10px] font-semibold transition-colors',
                showGrid ? 'border-accent/60 bg-accent/15 text-accent' : 'border-line/55 tone-panel-90 text-dim hover:text-ink'
              )}
            >
              <Grid className="h-3 w-3" /> Grid
            </button>
          </>
        }
      />

      <CanvasStudio
        studioId="map-object-studio"
        history={history}
        slates={slates}
        controlledOpenSlates={slatesOpen}
        onToggleSlate={(slateId, nextOpen) => setSlatesOpen({ ...slatesOpen, [slateId]: nextOpen })}
      >
          <div className="relative flex min-h-0 flex-1 overflow-hidden">
            {mode === 'player' ? (
              <ObjectPlayerView object={object} state={state} onPiece={openPiece} onExit={() => setMode('select')} />
            ) : (
              <MapObjectStage
                object={object}
                state={state}
                onState={(patch, label) => state && patchState(state.id, patch, label)}
                mode={mode}
                onMode={setMode}
                picked={picked}
                onPick={setPicked}
                showGrid={showGrid}
                set={set}
              />
            )}

            {/* TOP-LEFT STATE SWITCHER CHIPS */}
            <StageChips className="absolute left-3 top-3 z-20 justify-start">
              <StageChip label="Base" on={!state} solid title="The object's base look" onClick={() => setStateId(null)} />
              {states.map((rule, index) => (
                <span key={rule.id} className="flex items-center gap-1" onContextMenu={menuOn(stateItems(rule, index), rule.name || 'State')}>
                  <StageChip
                    label={rule.name || `State ${index + 1}`}
                    on={state?.id === rule.id}
                    solid
                    title="Preview and edit this state (right-click to reorder or delete)"
                    onClick={() => setStateId(rule.id)}
                  />
                  {state?.id === rule.id && (
                    <Popover
                      side="bottom"
                      align="start"
                      className="w-72 p-2"
                      trigger={<StageChip icon={<Flag />} label={rule.flag || 'When…'} on={Boolean(rule.flag)} title="Flag condition for this state" />}
                    >
                      <div className="flex flex-col gap-2">
                        <InlineEdit
                          value={rule.name ?? ''}
                          placeholder={`State ${index + 1}`}
                          onSave={(name) => patchState(rule.id, { name }, 'Rename state')}
                          className="font-bold text-ink"
                        />
                        <ObjectStateFields state={rule} onChange={(patch) => patchState(rule.id, patch, 'Edit state')} />
                      </div>
                    </Popover>
                  )}
                  {state?.id === rule.id && <StageChip icon={<X />} danger title="Delete state" onClick={() => deleteState(rule.id)} />}
                </span>
              ))}
              <StageChip icon={<Plus />} title="Add a flag-driven visual/collision state" onClick={addState} />
            </StageChips>

            {/* BOTTOM-LEFT QUICK TRAIT & PIECE TOKENS */}
            {mode !== 'player' && (
              <StageChips className="absolute bottom-3 left-3 right-14 z-20 justify-start">
                <Popover
                  side="top"
                  align="start"
                  className="w-80 p-2"
                  trigger={
                    <StageChip
                      icon={<Sparkles />}
                      label={traitCount ? `Traits (${traitCount})` : 'Traits'}
                      on={traitCount > 0}
                      title="Assign Trait definitions to this map object"
                    />
                  }
                >
                  <EntityTraitsBar comps={comps} onChange={(next) => set((o) => ({ ...o, comps: next }), 'Edit traits')} />
                </Popover>
                {comps.map((c, i) =>
                  componentClass(c.type)?.AUTHORING ? null : (
                    <span
                      key={i}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        pieceMenu(e, i)
                      }}
                    >
                      <StageChip
                        icon={<Boxes />}
                        label={pieceName(c.type)}
                        on={Boolean(slatesOpen.pieces) && focus === i}
                        title="Focus in Pieces Slate (right-click to remove)"
                        onClick={() => openPiece(i)}
                      />
                    </span>
                  )
                )}
                <StageChip
                  icon={<Plus />}
                  label={pieceCount > 0 ? undefined : 'Piece'}
                  title="Open Pieces Slate to add or configure gameplay pieces"
                  onClick={openPieces}
                />
              </StageChips>
            )}
          </div>
        </CanvasStudio>
    </div>
  )
}
