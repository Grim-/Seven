import { useState } from 'react'
import { ImagePlus, Pin, Plus, RotateCcw, Sliders, Trash2 } from 'lucide-react'
import {
  collectSubGraphSchema,
  exposableFieldsForNode,
  readNodeFieldValue,
  type ExposableFieldSpec,
  type Storyboard,
  type StoryNode,
  type StoryNodeData
} from '@shared/game/storyboards'
import { AssetMedia } from '../pictures/AssetMedia'
import { openArtMenu } from '../play/stageVisuals'
import { BrowsePick, DraftInput, DraftTextarea } from '../ui'

/**
 * Inspector UI for a parent `Sub-Graph` (`sub_storyboard`) node.
 * Makes Sub-Graphs genuinely reusable by letting each parent call site configure:
 * 1. Declared + auto-detected `{{var}}` Input Parameters (`subInputs`)
 * 2. Pinned "Exposed" fields of child nodes (`nodeOverrides`)
 * 3. Ad-hoc overrides on ANY field of ANY child node inside the target Sub-Graph
 */
export function SubGraphCallInspector({
  node,
  targetBoard,
  allBoardOptions,
  onPatchData
}: {
  node: StoryNode
  targetBoard: Storyboard | null
  allBoardOptions: { value: string; label: string; group: string }[]
  onPatchData: (patch: Partial<StoryNodeData>) => void
}) {
  const d = node.data
  const subInputs = d.subInputs ?? {}
  const nodeOverrides = d.nodeOverrides ?? {}
  const [newVarKey, setNewVarKey] = useState('')
  const [pickChildId, setPickChildId] = useState('')
  const [pickFieldKey, setPickFieldKey] = useState('')

  const schema = targetBoard ? collectSubGraphSchema(targetBoard) : null
  const declaredKeys = new Set((schema?.inputs ?? []).map((p) => p.key))
  const extraInputKeys = Object.keys(subInputs).filter((k) => !declaredKeys.has(k))

  const setInputVal = (key: string, val: string) => {
    const next = { ...subInputs }
    if (val === '') delete next[key]
    else next[key] = val
    onPatchData({ subInputs: next })
  }

  const setNodeOverride = (childId: string, fieldKey: string, val: string | number | boolean | undefined) => {
    const nextAll = { ...nodeOverrides }
    const nextChild = { ...(nextAll[childId] ?? {}) }
    if (val === undefined || val === '') {
      delete nextChild[fieldKey]
    } else {
      nextChild[fieldKey] = val
    }
    if (Object.keys(nextChild).length === 0) delete nextAll[childId]
    else nextAll[childId] = nextChild
    onPatchData({ nodeOverrides: nextAll })
  }

  // Merge exposed nodes + any ad-hoc overridden child nodes into one clean display list
  const overrideBlocks: { child: StoryNode; fields: ExposableFieldSpec[] }[] = []
  if (targetBoard) {
    const byId = new Map(targetBoard.nodes.map((n) => [n.id, n]))
    const seenChild = new Map<string, Set<string>>()

    for (const exp of schema?.exposedNodes ?? []) {
      const fset = new Set(exp.fields.map((f) => f.key))
      seenChild.set(exp.node.id, fset)
      overrideBlocks.push({ child: exp.node, fields: [...exp.fields] })
    }

    for (const [childId, patch] of Object.entries(nodeOverrides)) {
      const child = byId.get(childId)
      if (!child) continue
      const allSpecs = exposableFieldsForNode(child)
      let existing = overrideBlocks.find((b) => b.child.id === childId)
      if (!existing) {
        existing = { child, fields: [] }
        overrideBlocks.push(existing)
        seenChild.set(childId, new Set())
      }
      const fset = seenChild.get(childId)!
      for (const fk of Object.keys(patch)) {
        if (fset.has(fk)) continue
        const spec = allSpecs.find((s) => s.key === fk) ?? { key: fk, label: fk, kind: 'text' as const }
        fset.add(fk)
        existing.fields.push(spec)
      }
    }
  }

  const pickedChild = targetBoard?.nodes.find((n) => n.id === pickChildId) ?? null
  const pickedChildFieldOpts = pickedChild
    ? exposableFieldsForNode(pickedChild).map((f) => ({ value: f.key, label: f.label, group: pickedChild.title }))
    : []

  const renderFieldInput = (
    spec: ExposableFieldSpec,
    child: StoryNode,
    currentOverride: string | number | boolean | undefined,
    defaultVal: string | number | boolean
  ) => {
    const isOverridden = currentOverride !== undefined
    const shownVal = isOverridden ? currentOverride : ''

    if (spec.kind === 'art') {
      const activeArt = isOverridden ? String(currentOverride) : String(defaultVal || '')
      return (
        <div className="flex items-center gap-2">
          {activeArt ? (
            <div className="h-8 w-10 shrink-0 overflow-hidden border border-line/60">
              <AssetMedia id={activeArt} className="h-full w-full object-cover" />
            </div>
          ) : (
            <div className="flex h-8 w-10 shrink-0 items-center justify-center border border-dashed border-line/50 text-[9px] text-faint">
              Art
            </div>
          )}
          <button
            type="button"
            onClick={(e) =>
              openArtMenu(e, {
                title: `${child.title} · ${spec.label}`,
                prompt: `${child.title} ${spec.label}`,
                currentImage: activeArt || null,
                onPicked: (assetId) => setNodeOverride(child.id, spec.key, assetId || undefined)
              })
            }
            className="shell-slate flex h-7 items-center gap-1 px-2 text-[10.5px] font-semibold text-ink hover:text-accent cursor-pointer"
          >
            <ImagePlus className="h-3 w-3 text-accent" />
            {isOverridden ? 'Change Override' : 'Override Art'}
          </button>
        </div>
      )
    }

    if (spec.kind === 'boolean') {
      const checked = isOverridden ? Boolean(currentOverride) : Boolean(defaultVal)
      return (
        <label className="flex items-center gap-2 text-[11px] text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setNodeOverride(child.id, spec.key, e.target.checked)}
          />
          <span>{checked ? 'True' : 'False'}</span>
        </label>
      )
    }

    if (spec.kind === 'textarea') {
      return (
        <DraftTextarea
          value={String(shownVal)}
          onValue={(next) => setNodeOverride(child.id, spec.key, next)}
          rows={2}
          placeholder={defaultVal !== '' ? `Default: ${String(defaultVal).slice(0, 70)}` : 'Override value (supports {{var}})…'}
          className="w-full resize-y border border-line/55 tone-panel-85 p-1.5 font-serif text-[11.5px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
        />
      )
    }

    return (
      <DraftInput
        value={String(shownVal)}
        onValue={(next) => {
          const v = next
          if (spec.kind === 'number' && v.trim() !== '' && Number.isFinite(Number(v))) {
            setNodeOverride(child.id, spec.key, Number(v))
          } else {
            setNodeOverride(child.id, spec.key, v)
          }
        }}
        type={spec.kind === 'number' ? 'text' : 'text'}
        placeholder={defaultVal !== '' ? `Default: ${String(defaultVal)}` : 'Override (or {{parent_var}})…'}
        className={`h-7 w-full border border-line/55 tone-panel-85 px-2 text-[11px] text-ink placeholder:text-faint focus:border-accent focus:outline-none ${spec.kind === 'number' ? 'font-data' : ''}`}
      />
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <BrowsePick
        value={d.storyboardId ?? ''}
        options={allBoardOptions}
        placeholder="Pick target Sub-Graph…"
        clearable
        onChange={(v) => onPatchData({ storyboardId: v || undefined })}
      />

      {targetBoard && (
        <>
          {/* 1. SUB-GRAPH INPUT PARAMETERS (declared inputs[] + auto-detected {{vars}}) */}
          <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1 font-label text-[9.5px] font-bold caps-8 text-tint-cyan">
                <Sliders className="h-3 w-3" />
                Inputs ({(schema?.inputs.length ?? 0) + extraInputKeys.length})
              </span>
            </div>

            {(schema?.inputs ?? []).map((param) => {
              const cur = subInputs[param.key] ?? ''
              return (
                <div key={param.key} className="flex flex-col gap-1 border border-line/40 tone-well-60 p-1.5">
                  <div className="flex items-center justify-between gap-1 text-[10.5px]">
                    <span className="font-semibold text-ink">
                      {param.label}{' '}
                      <span className="font-data text-[9.5px] text-tint-cyan">{`{{${param.key}}}`}</span>
                    </span>
                    {cur !== '' && (
                      <button
                        type="button"
                        title="Reset to default"
                        onClick={() => setInputVal(param.key, '')}
                        className="text-dim hover:text-accent cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  {param.kind === 'art' ? (
                    <div className="flex items-center gap-2">
                      {(cur || param.defaultValue) && (
                        <div className="h-7 w-9 shrink-0 overflow-hidden border border-line/60">
                          <AssetMedia id={cur || param.defaultValue || ''} className="h-full w-full object-cover" />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={(e) =>
                          openArtMenu(e, {
                            title: `Input · ${param.label}`,
                            prompt: param.label,
                            currentImage: cur || param.defaultValue || null,
                            onPicked: (assetId) => setInputVal(param.key, assetId || '')
                          })
                        }
                        className="shell-slate flex h-7 items-center gap-1 px-2 text-[10.5px] font-semibold text-ink hover:text-accent cursor-pointer"
                      >
                        <ImagePlus className="h-3 w-3 text-accent" />
                        Pick Art
                      </button>
                    </div>
                  ) : param.kind === 'boolean' ? (
                    <label className="flex items-center gap-2 text-[11px] text-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cur ? cur === 'true' : param.defaultValue === 'true'}
                        onChange={(e) => setInputVal(param.key, e.target.checked ? 'true' : 'false')}
                      />
                      <span>{(cur ? cur === 'true' : param.defaultValue === 'true') ? 'true' : 'false'}</span>
                    </label>
                  ) : (
                    <DraftInput
                      value={cur}
                      onValue={(next) => setInputVal(param.key, next)}
                      placeholder={param.defaultValue ? `Default: ${param.defaultValue}` : 'Value or {{parent_var}}…'}
                      className={`h-7 w-full border border-line/55 tone-panel-85 px-2 text-[11px] text-ink placeholder:text-faint focus:border-accent focus:outline-none ${param.kind === 'number' ? 'font-data' : ''}`}
                    />
                  )}
                </div>
              )
            })}

            {extraInputKeys.map((k) => (
              <div key={k} className="flex items-center gap-1 border border-line/40 tone-well-60 p-1.5">
                <span className="shrink-0 font-data text-[10px] text-tint-cyan">{`{{${k}}}`}</span>
                <DraftInput
                  value={subInputs[k] ?? ''}
                  onValue={(next) => setInputVal(k, next)}
                  className="h-7 flex-1 border border-line/55 tone-panel-85 px-2 text-[11px] text-ink"
                />
                <button type="button" onClick={() => setInputVal(k, '')} className="text-dim hover:text-alert cursor-pointer">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}

            {/* Quick ad-hoc input var adder */}
            <div className="flex items-center gap-1">
              <DraftInput
                value={newVarKey}
                onValue={(next) => setNewVarKey(next)}
                placeholder="Pass extra {{var}} key…"
                className="h-7 flex-1 border border-line/45 tone-well-70 px-2 font-data text-[10.5px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
              />
              <button
                type="button"
                disabled={!newVarKey.trim()}
                onClick={() => {
                  const key = newVarKey.trim()
                  if (!key) return
                  onPatchData({ subInputs: { ...subInputs, [key]: '' } })
                  setNewVarKey('')
                }}
                className="shell-slate flex h-7 items-center gap-0.5 px-2 text-[10.5px] font-semibold text-accent disabled:opacity-35 cursor-pointer"
              >
                <Plus className="h-3 w-3" /> Add
              </button>
            </div>
          </div>

          {/* 2. EXPOSED & OVERRIDDEN CHILD NODE PROPERTIES */}
          <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
            <span className="flex items-center gap-1 font-label text-[9.5px] font-bold caps-8 text-accent-soft">
              <Pin className="h-3 w-3 text-accent" />
              Child Node Property Overrides
            </span>

            {overrideBlocks.map(({ child, fields }) => (
              <div key={child.id} className="flex flex-col gap-1.5 border border-line/45 tone-well-60 p-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate font-display text-[11.5px] font-bold text-ink">{child.title}</span>
                  <span className="shrink-0 font-data text-[9px] text-faint">{child.kind}</span>
                </div>
                {fields.map((spec) => {
                  const curVal = nodeOverrides[child.id]?.[spec.key]
                  const defVal = readNodeFieldValue(child, spec.key)
                  const isOverridden = curVal !== undefined
                  return (
                    <div key={spec.key} className="flex flex-col gap-0.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className={isOverridden ? 'font-semibold text-accent' : 'text-dim'}>
                          {spec.label}
                          {isOverridden ? ' (overridden)' : ''}
                        </span>
                        {isOverridden && (
                          <button
                            type="button"
                            title="Reset to child node default"
                            onClick={() => setNodeOverride(child.id, spec.key, undefined)}
                            className="flex items-center gap-0.5 text-[9.5px] text-dim hover:text-alert cursor-pointer"
                          >
                            <RotateCcw className="h-2.5 w-2.5" /> Reset
                          </button>
                        )}
                      </div>
                      {renderFieldInput(spec, child, curVal, defVal)}
                    </div>
                  )
                })}
              </div>
            ))}

            {/* 3. Pick ANY child node & field to override per call site (even if not explicitly pinned!) */}
            <div className="flex flex-col gap-1.5 border border-dashed border-line/45 tone-well-40 p-2">
              <span className="text-[10px] font-semibold text-dim">Override any child node field for this instance:</span>
              <BrowsePick
                value={pickChildId}
                options={targetBoard.nodes.map((cn) => ({ value: cn.id, label: `${cn.title} (${cn.kind})`, group: 'Child Nodes' }))}
                placeholder="Pick child node…"
                clearable
                onChange={(val) => {
                  setPickChildId(val || '')
                  setPickFieldKey('')
                }}
              />
              {pickedChild && (
                <div className="flex items-center gap-1">
                  <div className="flex-1">
                    <BrowsePick
                      value={pickFieldKey}
                      options={pickedChildFieldOpts}
                      placeholder="Pick field to override…"
                      clearable={false}
                      onChange={(val) => setPickFieldKey(val || '')}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!pickFieldKey}
                    onClick={() => {
                      if (!pickedChild || !pickFieldKey) return
                      const defVal = readNodeFieldValue(pickedChild, pickFieldKey)
                      setNodeOverride(pickedChild.id, pickFieldKey, defVal === '' ? ' ' : defVal)
                      setPickFieldKey('')
                    }}
                    className="shell-slate flex h-8 items-center gap-1 px-2 text-[10.5px] font-semibold text-accent disabled:opacity-35 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Override
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {!targetBoard && d.storyboardId && (
        <p className="text-[10.5px] text-faint">Target sub-graph "{d.storyboardId}" not found in this scope.</p>
      )}
    </div>
  )
}
