import { useMemo, useState } from 'react'
import { Compass, Globe, ImagePlus, Layers, MapPin, Pin, RotateCcw, Search, Shield, Sliders, X } from 'lucide-react'
import {
  collectSubGraphSchema,
  formatStoryVarLabel,
  STORY_NODE_BY_KIND,
  type Storyboard,
  type StoryboardInputParam,
  type StoryNode,
  type StoryNodeData,
  type StoryNodeOverridePatch
} from '@shared/game/storyboards'
import { cn } from '../../lib/cn'
import { AssetMedia } from '../pictures/AssetMedia'
import { openArtMenu } from '../play/stageVisuals'
import { Segmented, SliderNumber } from '../ui'
import { StoryNodeInspectorFields } from './StoryNodeInspectorFields'
import type { StoryboardLiveOptions } from './mutations/useStoryboardLiveOptions'
import { VisualActorPicker, VisualEntityPicker, VisualItemPicker } from './inspector/pickers'
import { StoryLinkInput } from './inspector/StoryLinkInput'
import { NODE_ICONS } from './storyboardEditor/icons'

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (a === undefined || b === undefined || a === null || b === null) return false
  if (typeof a !== typeof b) return false
  if (typeof a !== 'object') return false
  try {
    return JSON.stringify(a) === JSON.stringify(b)
  } catch {
    return false
  }
}

/**
 * First-class Sub-Graph (`sub_storyboard`) Inspector:
 * - Visual Sub-Graph card selector (zero plain dropdowns).
 * - Typed Graph Variable editors matching each input's true Seven picker.
 * - Real-Editor Child Node Override Deck: clicking any child node mounts the EXACT SAME
 *   native node editor (`StoryNodeInspectorFields` / `SceneStudioShell`) over a virtual merged
 *   child node, computing minimal overrides automatically with 1-click per-field reset!
 */
export function SubGraphCallInspector({
  worldId = '',
  parentBoard,
  boardTitle = '',
  node,
  targetBoard,
  allBoardOptions,
  opts,
  onPatchData
}: {
  worldId?: string
  parentBoard?: Storyboard
  boardTitle?: string
  node: StoryNode
  targetBoard: Storyboard | null
  allBoardOptions: { value: string; label: string; group: string }[]
  opts: StoryboardLiveOptions
  onPatchData: (patch: Partial<StoryNodeData>) => void
}) {
  const d = node.data
  const subInputs = d.subInputs ?? {}
  const nodeOverrides = d.nodeOverrides ?? {}
  const [filterMode, setFilterMode] = useState<'all' | 'overridden'>('all')
  const [query, setQuery] = useState('')
  const [activeChildId, setActiveChildId] = useState<string | null>(null)

  const schema = useMemo(() => (targetBoard ? collectSubGraphSchema(targetBoard) : null), [targetBoard])
  const declaredKeys = useMemo(() => new Set((schema?.inputs ?? []).map((p) => p.key)), [schema])
  const extraInputKeys = useMemo(
    () => Object.keys(subInputs).filter((k) => !declaredKeys.has(k)),
    [subInputs, declaredKeys]
  )

  const setInputVal = (key: string, val: string, defaultVal?: string) => {
    const next = { ...subInputs }
    if (val === '' || (defaultVal !== undefined && val === defaultVal)) delete next[key]
    else next[key] = val
    onPatchData({ subInputs: Object.keys(next).length ? next : undefined })
  }

  const patchChildOverrides = (child: StoryNode, dataPatch: Partial<StoryNodeData>, titleOverride?: string) => {
    const nextAll: Record<string, StoryNodeOverridePatch> = { ...nodeOverrides }
    const nextChild: Record<string, unknown> = { ...(nextAll[child.id] ?? {}) }

    if (titleOverride !== undefined) {
      if (titleOverride === child.title || titleOverride === '') delete nextChild.title
      else nextChild.title = titleOverride
    }

    for (const [k, v] of Object.entries(dataPatch)) {
      const origVal = (child.data as Record<string, unknown>)[k]
      if (deepEqual(v, origVal)) {
        delete nextChild[k]
      } else if (v === undefined && origVal === undefined) {
        delete nextChild[k]
      } else {
        nextChild[k] = v === undefined ? '' : v
      }
    }

    if (Object.keys(nextChild).length === 0) delete nextAll[child.id]
    else nextAll[child.id] = nextChild as StoryNodeOverridePatch
    onPatchData({ nodeOverrides: Object.keys(nextAll).length ? nextAll : undefined })
  }

  const clearChildFieldOverride = (childId: string, fieldKey: string) => {
    const nextAll: Record<string, StoryNodeOverridePatch> = { ...nodeOverrides }
    const cur = { ...(nextAll[childId] ?? {}) } as Record<string, unknown>
    delete cur[fieldKey]
    if (Object.keys(cur).length === 0) delete nextAll[childId]
    else nextAll[childId] = cur as StoryNodeOverridePatch
    onPatchData({ nodeOverrides: Object.keys(nextAll).length ? nextAll : undefined })
  }

  const clearChildNodeOverrides = (childId: string) => {
    const nextAll: Record<string, StoryNodeOverridePatch> = { ...nodeOverrides }
    delete nextAll[childId]
    onPatchData({ nodeOverrides: Object.keys(nextAll).length ? nextAll : undefined })
  }

  const clearAllOverrides = () => {
    onPatchData({ subInputs: undefined, nodeOverrides: undefined })
  }

  const orderedChildren = useMemo(() => {
    if (!targetBoard) return []
    const q = query.trim().toLowerCase()
    return targetBoard.nodes
      .filter((child) => child.kind !== 'sub_storyboard')
      .map((child) => {
        const meta = STORY_NODE_BY_KIND[child.kind]
        const patch = nodeOverrides[child.id] ?? {}
        const overrideKeys = Object.keys(patch)
        const pinnedCount = child.exposedFields?.length ?? 0
        return {
          child,
          nodeTypeLabel: meta?.label ?? child.kind,
          badge: meta?.badge ?? 'NODE',
          pinnedCount,
          overrideKeys
        }
      })
      .filter((entry) => {
        if (filterMode === 'overridden' && entry.overrideKeys.length === 0) return false
        if (!q) return true
        return (
          entry.child.title.toLowerCase().includes(q) ||
          entry.nodeTypeLabel.toLowerCase().includes(q) ||
          entry.badge.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => {
        const sa = (a.overrideKeys.length > 0 ? 4 : 0) + (a.pinnedCount > 0 ? 2 : 0)
        const sb = (b.overrideKeys.length > 0 ? 4 : 0) + (b.pinnedCount > 0 ? 2 : 0)
        return sb - sa
      })
  }, [targetBoard, nodeOverrides, filterMode, query])

  const selectedChildEntry = useMemo(() => {
    if (!orderedChildren.length) return null
    return orderedChildren.find((e) => e.child.id === activeChildId) ?? orderedChildren[0]
  }, [orderedChildren, activeChildId])

  const totalOverrides =
    Object.keys(subInputs).length +
    Object.values(nodeOverrides).reduce((acc, patch) => acc + Object.keys(patch).length, 0)

  const renderInputParamControl = (param: StoryboardInputParam, effectiveVal: string) => {
    if (param.kind === 'art') {
      return (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) =>
              openArtMenu(e, {
                title: param.label,
                prompt: param.label,
                currentImage: effectiveVal || null,
                onPicked: (assetId) => setInputVal(param.key, assetId || '', param.defaultValue)
              })
            }
            className="flex h-9 w-14 shrink-0 items-center justify-center overflow-hidden border border-line/60 tone-panel-80 hover:border-accent cursor-pointer"
          >
            {effectiveVal ? <AssetMedia id={effectiveVal} className="h-full w-full object-cover" /> : <ImagePlus className="h-3.5 w-3.5 text-faint" />}
          </button>
          <button
            type="button"
            onClick={(e) =>
              openArtMenu(e, {
                title: param.label,
                prompt: param.label,
                currentImage: effectiveVal || null,
                onPicked: (assetId) => setInputVal(param.key, assetId || '', param.defaultValue)
              })
            }
            className="inline-flex h-7 items-center gap-1 border border-line/55 tone-panel-80 px-2 font-ui text-[10.5px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
          >
            <ImagePlus className="h-3 w-3 text-accent" />
            {effectiveVal ? 'Change Art' : 'Pick Art'}
          </button>
        </div>
      )
    }
    if (param.kind === 'actor') {
      return (
        <VisualActorPicker
          value={effectiveVal || null}
          options={opts.actors}
          placeholder={`Pick ${param.label}…`}
          onChange={(v) => setInputVal(param.key, v, param.defaultValue)}
        />
      )
    }
    if (param.kind === 'item') {
      return (
        <VisualItemPicker
          value={effectiveVal || null}
          options={opts.items}
          placeholder={`Pick ${param.label}…`}
          onChange={(v) => setInputVal(param.key, v, param.defaultValue)}
        />
      )
    }
    if (param.kind === 'place') {
      return (
        <VisualEntityPicker
          value={effectiveVal || null}
          options={opts.places}
          icon={<MapPin className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder={`Pick ${param.label}…`}
          onChange={(v) => setInputVal(param.key, v, param.defaultValue)}
        />
      )
    }
    if (param.kind === 'region') {
      return (
        <VisualEntityPicker
          value={effectiveVal || null}
          options={opts.regions}
          icon={<Compass className="h-3.5 w-3.5 text-tint-cyan" />}
          allowCustom
          placeholder={`Pick ${param.label}…`}
          onChange={(v) => setInputVal(param.key, v, param.defaultValue)}
        />
      )
    }
    if (param.kind === 'faction') {
      return (
        <VisualEntityPicker
          value={effectiveVal || null}
          options={opts.factions}
          icon={<Shield className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder={`Pick ${param.label}…`}
          onChange={(v) => setInputVal(param.key, v, param.defaultValue)}
        />
      )
    }
    if (param.kind === 'boolean') {
      return (
        <Segmented
          value={effectiveVal === 'true' ? 'true' : 'false'}
          options={[
            { value: 'true', label: 'True' },
            { value: 'false', label: 'False' }
          ]}
          onChange={(v) => setInputVal(param.key, v, param.defaultValue)}
        />
      )
    }
    if (param.kind === 'number') {
      return (
        <div className="w-28">
          <SliderNumber
            value={Number.isFinite(Number(effectiveVal)) && effectiveVal !== '' ? Number(effectiveVal) : 0}
            min={0}
            max={100}
            openMax
            onChange={(v) => setInputVal(param.key, String(v), param.defaultValue)}
            className="w-full"
          />
        </div>
      )
    }
    return (
      <StoryLinkInput
        value={effectiveVal}
        onValue={(next) => setInputVal(param.key, next, param.defaultValue)}
        placeholder={`Value for ${param.label} (supports @links & {{var}})…`}
      />
    )
  }

  // Construct merged virtual child node so the native registered inspector renders with all real controls!
  const activeVirtualChild: StoryNode | null = useMemo(() => {
    if (!selectedChildEntry) return null
    const { child } = selectedChildEntry
    const patch = nodeOverrides[child.id]
    if (!patch) return child
    const { title: titleOv, ...dataOv } = patch
    return {
      ...child,
      title: typeof titleOv === 'string' && titleOv ? titleOv : child.title,
      data: { ...child.data, ...dataOv }
    }
  }, [selectedChildEntry, nodeOverrides])

  return (
    <div className="flex flex-col gap-3">
      {/* Visual Target Sub-Graph Card Picker */}
      <div className="flex flex-col gap-1.5">
        <VisualEntityPicker
          value={d.storyboardId ?? ''}
          options={allBoardOptions}
          refPrefix="storyboard"
          icon={<Layers className="h-3.5 w-3.5 text-tint-cyan" />}
          placeholder="Pick target Sub-Graph…"
          onChange={(v) => {
            setActiveChildId(null)
            onPatchData({ storyboardId: v || undefined })
          }}
        />
        {targetBoard && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
            <span className="text-dim">
              {targetBoard.nodes.length} node{targetBoard.nodes.length === 1 ? '' : 's'}
              {totalOverrides > 0 ? (
                <>
                  {' · '}
                  <span className="font-semibold text-accent">{totalOverrides} overridden</span>
                </>
              ) : (
                ' · using sub-graph defaults'
              )}
            </span>
            {totalOverrides > 0 && (
              <button
                type="button"
                onClick={clearAllOverrides}
                className="inline-flex items-center gap-1 border border-line/50 tone-panel-80 px-1.5 py-0.5 font-ui text-[10px] font-semibold text-dim hover:border-alert hover:text-alert cursor-pointer"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                Reset All Overrides
              </button>
            )}
          </div>
        )}
      </div>

      {targetBoard && (
        <>
          {/* 1. TYPED GRAPH VARIABLES */}
          {((schema?.inputs.length ?? 0) > 0 || extraInputKeys.length > 0) && (
            <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
              <span className="flex items-center gap-1 font-label text-[9.5px] font-bold caps-8 text-tint-cyan">
                <Sliders className="h-3 w-3" />
                Graph Variables ({(schema?.inputs.length ?? 0) + extraInputKeys.length})
              </span>

              {(schema?.inputs ?? []).map((param) => {
                const isOverridden = subInputs[param.key] !== undefined && subInputs[param.key] !== ''
                const effectiveVal = isOverridden ? subInputs[param.key] : (param.defaultValue ?? '')
                return (
                  <div
                    key={param.key}
                    className={cn(
                      'flex flex-col gap-1.5 border p-2',
                      isOverridden ? 'border-accent/55 tone-panel-70' : 'border-line/40 tone-well-60'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-semibold text-ink">{param.label}</span>
                        <span className="shrink-0 font-data text-[9px] text-tint-cyan">{`{{${param.key}}}`}</span>
                      </div>
                      {isOverridden ? (
                        <button
                          type="button"
                          title="Reset to sub-graph default"
                          onClick={() => setInputVal(param.key, '')}
                          className="inline-flex shrink-0 items-center gap-0.5 border border-accent/45 bg-accent/10 px-1.5 py-0.5 font-ui text-[9.5px] font-semibold text-accent hover:border-alert hover:text-alert cursor-pointer"
                        >
                          <RotateCcw className="h-2.5 w-2.5" />
                          Reset
                        </button>
                      ) : (
                        <span className="shrink-0 font-label text-[8.5px] uppercase text-faint">Default</span>
                      )}
                    </div>
                    {renderInputParamControl(param, effectiveVal)}
                  </div>
                )
              })}

              {extraInputKeys.map((k) => (
                <div key={k} className="flex flex-col gap-1 border border-accent/55 tone-panel-70 p-2">
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="font-semibold text-ink">
                      {formatStoryVarLabel(k)}{' '}
                      <span className="font-data text-[9px] text-tint-cyan">{`{{${k}}}`}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setInputVal(k, '')}
                      className="inline-flex items-center gap-0.5 border border-accent/45 bg-accent/10 px-1.5 py-0.5 font-ui text-[9.5px] font-semibold text-accent hover:border-alert hover:text-alert cursor-pointer"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      Reset
                    </button>
                  </div>
                  <StoryLinkInput value={subInputs[k] ?? ''} onValue={(next) => setInputVal(k, next)} />
                </div>
              ))}
            </div>
          )}

          {/* 2. NATIVE REAL-EDITOR CHILD NODE OVERRIDE DECK */}
          <div className="flex flex-col gap-2 border-t border-line/35 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1 font-label text-[9.5px] font-bold caps-8 text-accent-soft">
                <Pin className="h-3 w-3 text-accent" />
                Child Node Overrides ({orderedChildren.length})
              </span>
              {totalOverrides > 0 && (
                <Segmented
                  value={filterMode}
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'overridden', label: 'Overridden' }
                  ]}
                  onChange={setFilterMode}
                />
              )}
            </div>

            {targetBoard.nodes.length > 5 && (
              <div className="flex items-center gap-1.5 border border-line/50 tone-well-80 px-2 py-1">
                <Search className="h-3 w-3 shrink-0 text-dim" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find child node to override…"
                  className="w-full bg-transparent font-ui text-[11px] text-ink placeholder:text-faint focus:outline-none"
                />
                {query && (
                  <button type="button" onClick={() => setQuery('')} className="text-dim hover:text-ink cursor-pointer">
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}

            {/* Visual Child Node Tile Strip */}
            {orderedChildren.length === 0 ? (
              <p className="py-2 text-[11px] text-faint">
                {filterMode === 'overridden'
                  ? 'No child nodes overridden on this instance yet.'
                  : 'No editable child nodes in this sub-graph.'}
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {orderedChildren.map((entry) => {
                    const selected = selectedChildEntry?.child.id === entry.child.id
                    const hasOv = entry.overrideKeys.length > 0
                    return (
                      <button
                        key={entry.child.id}
                        type="button"
                        onClick={() => setActiveChildId(entry.child.id)}
                        className={cn(
                          'inline-flex items-center gap-1.5 border px-2 py-1 text-left transition-colors cursor-pointer',
                          selected
                            ? 'border-accent bg-accent/18 text-ink'
                            : hasOv
                              ? 'border-accent/55 tone-panel-75 text-ink hover:border-accent'
                              : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
                        )}
                      >
                        <span className={cn('shrink-0', selected || hasOv ? 'text-accent' : 'text-dim')}>
                          {NODE_ICONS[entry.child.kind]}
                        </span>
                        <span className="max-w-[130px] truncate font-ui text-[10.5px] font-semibold">
                          {entry.child.title}
                        </span>
                        {hasOv && (
                          <span className="bg-accent px-1 font-data text-[9px] font-bold text-on-accent">
                            {entry.overrideKeys.length}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>

                {/* Native Real Inspector for Selected Child Node */}
                {selectedChildEntry && activeVirtualChild && (
                  <div className="flex flex-col gap-2 border border-accent/45 tone-well-50 p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/35 pb-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="text-accent">{NODE_ICONS[selectedChildEntry.child.kind]}</span>
                        <StoryLinkInput
                          value={activeVirtualChild.title}
                          onValue={(nextTitle) => patchChildOverrides(selectedChildEntry.child, {}, nextTitle)}
                          placeholder={selectedChildEntry.child.title}
                          className="h-6 max-w-[200px] font-display text-[11.5px] font-bold"
                        />
                        <span className="shrink-0 font-label text-[9px] uppercase text-faint">
                          {selectedChildEntry.nodeTypeLabel}
                        </span>
                      </div>
                      {selectedChildEntry.overrideKeys.length > 0 && (
                        <button
                          type="button"
                          onClick={() => clearChildNodeOverrides(selectedChildEntry.child.id)}
                          className="inline-flex items-center gap-1 border border-accent/45 bg-accent/10 px-1.5 py-0.5 font-ui text-[9.5px] font-semibold text-accent hover:border-alert hover:text-alert cursor-pointer"
                        >
                          <RotateCcw className="h-2.5 w-2.5" />
                          Reset Node
                        </button>
                      )}
                    </div>

                    {/* Active Field Override Chips (1-click per-field reset!) */}
                    {selectedChildEntry.overrideKeys.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-label text-[8.5px] font-bold uppercase text-accent">Overridden:</span>
                        {selectedChildEntry.overrideKeys.map((fk) => (
                          <span
                            key={fk}
                            className="inline-flex items-center gap-1 border border-accent/45 bg-accent/12 px-1.5 py-0.5 font-ui text-[9.5px] font-semibold text-accent"
                          >
                            <span>{formatStoryVarLabel(fk)}</span>
                            <button
                              type="button"
                              title={`Revert "${fk}" back to sub-graph default`}
                              onClick={() => clearChildFieldOverride(selectedChildEntry.child.id, fk)}
                              className="hover:text-alert cursor-pointer"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Exact Same Native Node Editor (Visual Pickers, Stage Studio, Markdown, VFX, Audio!) */}
                    <div className="flex min-h-[260px] flex-col">
                      <StoryNodeInspectorFields
                        key={`${targetBoard.id}:${activeVirtualChild.id}`}
                        worldId={worldId}
                        board={parentBoard ?? targetBoard}
                        node={activeVirtualChild}
                        boardTitle={boardTitle || targetBoard.title}
                        allBoardOptions={allBoardOptions}
                        onPatchData={(patch) => patchChildOverrides(selectedChildEntry.child, patch)}
                      />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}

      {!targetBoard && d.storyboardId && (
        <p className="text-[10.5px] text-faint">Target sub-graph &ldquo;{d.storyboardId}&rdquo; not found in this scope.</p>
      )}
    </div>
  )
}

export { Globe }
