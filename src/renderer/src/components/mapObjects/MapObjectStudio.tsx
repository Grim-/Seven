import { useMemo, useState, type MouseEvent } from 'react'
import { ArrowDown, ArrowUp, Boxes, Flag, GitBranch, Link2, Plus, Trash2, X } from 'lucide-react'
import { toId } from '@shared/ids'
import { pieceName } from '@shared/game/core/registry'
import type { StoredMapObject } from '@shared/game/mapObjects'
import type { ObjectStateRule } from '@shared/maps'
import { useUndoKeys } from '../../lib/commandHistory'
import { useEscapeLayer } from '../../lib/escape'
import { engine } from '../../lib/ipc'
import { useStored } from '../../lib/stored'
import { useLive } from '../../lib/useLive'
import type { KindScreenProps } from '../../registries/kinds'
import { EntityPieces } from '../game/EntityPieces'
import { EntrySelect } from '../game/EntrySelect'
import { ObjectStateFields, newObjectState, reordered } from '../maps/ObjectStatesEditor'
import { StudioItemHeader } from '../studio/StudioItemHeader'
import { tagSuggestions } from '../studio/tagCounts'
import { EmptyState, Gutter, InlineEdit, MainPane, Popover, SaveState, Segmented, SidePane, Split, StageChip, StageChips, openMenu, useUndoableAutosavedState, type MenuItem } from '../ui'
import { StoryboardBindingEditor } from '../worlds/StoryboardBindingEditor'
import { MapObjectStage, type StageMode } from './MapObjectStage'

const EMPTY: StoredMapObject[] = []
const PIECES_WIDTH = 460

const MODES: { value: StageMode; label: string; hint: string }[] = [
  { value: 'select', label: 'Select', hint: 'Click the picture, footprint or a point for its chips [Esc]' },
  { value: 'footprint', label: 'Draw footprint', hint: 'Drag across the picture to draw the footprint [C]' },
  { value: 'point', label: 'Add point', hint: 'Click to drop an interaction point [I]' }
]

/** Map Object Studio's editor: the object on its tile grid; everything is set on the thing itself. */
export function MapObjectStudio({ id }: KindScreenProps) {
  const got = useLive(() => (id ? engine('mapObjects.get', { id }) : Promise.resolve(null)), 'mapObjects.changed', [id])
  if (!id) return null
  if (got === undefined) return <EmptyState title="Loading">One moment.</EmptyState>
  if (!got || toId(got.id) !== toId(id)) return <EmptyState title="Not found">This map object was not found or has been removed.</EmptyState>
  return <Editor key={got.id} start={got} />
}

function Editor({ start }: { start: StoredMapObject }) {
  const all = useLive<StoredMapObject[]>(() => engine('mapObjects.list'), 'mapObjects.changed', []) ?? EMPTY
  const tags = useMemo(() => tagSuggestions(all), [all])
  const { value: object, set, history, status, error } = useUndoableAutosavedState(`map_object:${start.id}`, start, (o) => engine('mapObjects.save', { object: { ...o, updatedAt: Date.now() }, previousId: start.id }), {
    when: (o) => Boolean(o.name.trim())
  })
  useUndoKeys(history)
  const [pieces, setPieces] = useStored('seven.mapObjectStudio.pieces', { open: false, width: PIECES_WIDTH })
  useEscapeLayer(pieces.open, () => setPieces({ ...pieces, open: false }))
  const [mode, setMode] = useState<StageMode>('select')
  const [stateId, setStateId] = useState<string | null>(null)
  const states = object.states ?? []
  const state = states.find((s) => s.id === stateId) ?? null
  const comps = object.comps ?? []

  const setStates = (next: ObjectStateRule[], label: string) => set((o) => ({ ...o, states: next }), label)
  const patchState = (id: string, patch: Partial<ObjectStateRule>, label: string) => setStates(states.map((s) => (s.id === id ? { ...s, ...patch } : s)), label)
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
  const openPieces = () => setPieces({ ...pieces, open: true })
  const pieceMenu = (e: MouseEvent, index: number) =>
    openMenu(e, pieceName(comps[index].type), [
      { label: 'Edit pieces', icon: <Boxes className="h-3.5 w-3.5" />, onSelect: openPieces },
      { label: 'Remove piece', icon: <Trash2 className="h-3.5 w-3.5" />, danger: true, onSelect: () => set((o) => ({ ...o, comps: (o.comps ?? []).filter((_, i) => i !== index) }), 'Remove piece') }
    ])
  const binding = { storyboardId: object.storyboardId, subInputs: object.subInputs, graph: object.graph }
  const menuOn = (items: MenuItem[], title: string) => (e: MouseEvent) => {
    e.preventDefault()
    openMenu(e, title, items)
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-bg">
      <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-line/55 tone-panel-90 px-3 py-1.5">
        <StudioItemHeader
          name={object.name}
          onRename={(name) => set((o) => ({ ...o, name }), 'Rename')}
          tags={object.tags}
          onTags={(next) => set((o) => ({ ...o, tags: next }), 'Edit tags')}
          tagSuggestions={tags}
          description={object.description}
          onDescription={(description) => set((o) => ({ ...o, description }), 'Edit description', 'description')}
        />
        <Segmented value={mode} options={MODES} onChange={setMode} />
        <span className="flex-1" />
        <SaveState status={status} error={error} />
      </header>
      <div className="flex min-h-0 flex-1">
        <Split className="w-full">
          <MainPane id="map-object-stage">
            <div className="relative min-h-0 flex-1">
              <MapObjectStage object={object} state={state} onState={(patch, label) => state && patchState(state.id, patch, label)} mode={mode} onMode={setMode} set={set} />

              <StageChips className="absolute left-3 top-3 justify-start">
                <StageChip label="Base" on={!state} solid title="The object's own look" onClick={() => setStateId(null)} />
                {states.map((rule, index) => (
                  <span key={rule.id} className="flex items-center gap-1" onContextMenu={menuOn(stateItems(rule, index), rule.name || 'State')}>
                    <StageChip label={rule.name || `State ${index + 1}`} on={state?.id === rule.id} solid title="Show and edit this state (right-click for more)" onClick={() => setStateId(rule.id)} />
                    {state?.id === rule.id && (
                      <Popover side="bottom" align="start" className="w-72 p-2" trigger={<StageChip icon={<Flag />} label={rule.flag || 'When…'} on={Boolean(rule.flag)} title="When this state shows" />}>
                        <div className="flex flex-col gap-2">
                          <InlineEdit value={rule.name ?? ''} placeholder={`State ${index + 1}`} onSave={(name) => patchState(rule.id, { name }, 'Rename state')} className="font-bold text-ink" />
                          <ObjectStateFields state={rule} onChange={(patch) => patchState(rule.id, patch, 'Edit state')} />
                        </div>
                      </Popover>
                    )}
                    {state?.id === rule.id && <StageChip icon={<X />} danger title="Delete state" onClick={() => deleteState(rule.id)} />}
                  </span>
                ))}
                <StageChip icon={<Plus />} title="Add a state: another look while a flag holds, like an open door" onClick={addState} />
              </StageChips>

              <StageChips className="absolute bottom-3 left-3 right-3 justify-start">
                {comps.map((c, i) => (
                  <span key={i} onContextMenu={(e) => { e.preventDefault(); pieceMenu(e, i) }}>
                    <StageChip icon={<Boxes />} label={pieceName(c.type)} on={pieces.open} title="Open pieces (right-click to remove)" onClick={openPieces} />
                  </span>
                ))}
                <StageChip icon={<Plus />} label={comps.length ? undefined : 'Piece'} title="What it does in play: open pieces" onClick={openPieces} />
                <span className="w-2" />
                <Popover side="top" align="start" className="w-[28rem] p-2" trigger={<StageChip icon={<GitBranch />} label={object.storyboardId || object.graph ? 'Storyboard' : 'No storyboard'} on={Boolean(object.storyboardId || object.graph)} title="What happens when it is used" />}>
                  <StoryboardBindingEditor worldId="" title={object.name} value={binding} onChange={(next) => set((o) => ({ ...o, storyboardId: next.storyboardId, subInputs: next.subInputs, graph: next.graph }), 'Edit storyboard')} />
                </Popover>
                <Popover side="top" align="start" className="w-72 p-2" trigger={<StageChip icon={<Link2 />} label={object.entry ? 'Linked' : 'No link'} on={Boolean(object.entry)} title="The page or sheet it opens" />}>
                  <EntrySelect value={object.entry ?? undefined} onChange={(entry) => set((o) => ({ ...o, entry: entry ?? null }), 'Link entry')} placeholder="Linked page or sheet" />
                </Popover>
              </StageChips>
            </div>
          </MainPane>
          {pieces.open && (
            <>
              <Gutter resets="map-object-pieces" />
              <SidePane id="map-object-pieces" width={pieces.width} min={340} max={760} reset={PIECES_WIDTH} onWidth={(width) => setPieces({ ...pieces, width })} className="border-l border-line/40 tone-panel-90">
                <div className="flex shrink-0 items-center gap-2 border-b border-line/40 px-3 py-1.5">
                  <Boxes className="h-3.5 w-3.5 text-accent" />
                  <span className="font-label text-[11px] font-bold caps-10 text-ink">Pieces</span>
                  <span className="flex-1" />
                  <StageChip icon={<X />} title="Close [Esc]" onClick={() => setPieces({ ...pieces, open: false })} />
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-3">
                  <EntityPieces value={comps} onChange={(next) => set((o) => ({ ...o, comps: next }), 'Edit pieces')} />
                </div>
              </SidePane>
            </>
          )}
        </Split>
      </div>
    </div>
  )
}
