import { ArrowUpRight, Plus, Trash2 } from 'lucide-react'
import { nextNodesForPort } from '@shared/game/storyboards'
import { ScrubNumber } from '../../../ui'
import { SubGraphCallInspector } from '../../SubGraphCallInspector'
import { VarKeyPicker } from '../pickers'
import { registerNodeCard, type NodeCardBodyProps, type NodeCardFooterProps } from '../cardRegistry'
import { registerNodeInspector } from '../registry'
import { CompareOpBar, Field, type NodeInspectorProps } from '../shared'
import { StoryLinkInput } from '../StoryLinkInput'

function makeOrderedStepsInspector(portId: string, heading: string) {
  return function OrderedStepsInspector({ board, node }: NodeInspectorProps) {
    const targets = nextNodesForPort(board, node.id, portId)
    return (
      <div className="flex flex-col gap-1.5">
        <span className="font-label text-[9.5px] font-bold caps-8 text-dim">
          {heading} ({targets.length})
        </span>
        {targets.length === 0 ? (
          <p className="text-[10.5px] leading-snug text-faint">
            Click <span className="font-semibold text-accent">+ Add</span> on the node or drag a wire from its output socket to add steps.
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {targets.map((target, idx) => (
              <div key={`${target.id}_${idx}`} className="flex items-center gap-2 border border-line/40 tone-well-60 px-2 py-1">
                <span className="inline-flex h-4 min-w-4 items-center justify-center bg-accent/15 px-1 font-data text-[9.5px] font-bold text-accent">
                  {idx + 1}
                </span>
                <span className="truncate font-ui text-[11px] font-semibold text-ink">{target.title}</span>
              </div>
            ))}
            <p className="pt-0.5 text-[10px] text-faint">Drag steps directly on the node card or on the canvas to change their run order.</p>
          </div>
        )}
      </div>
    )
  }
}

// Pin composites show only their ports.
registerNodeCard('sequence', { bodyHeight: 0 })
registerNodeCard('selector', { bodyHeight: 0 })
registerNodeCard('parallel', { bodyHeight: 0 })

function SwitchVarCardBody({ node: { data: d } }: NodeCardBodyProps) {
  return (
    <div className="text-[10.5px] text-tint-cyan">
      Switch on <span className="font-data text-ink">{d.flag || 'var'}</span> ({(d.cases ?? []).length} cases)
    </div>
  )
}

registerNodeCard('switch_var', { Body: SwitchVarCardBody })

function SubStoryboardCardBody({ node: { data: d }, boardById }: NodeCardBodyProps) {
  const target = d.storyboardId ? boardById.get(d.storyboardId) : null
  const inputPairs = Object.entries(d.subInputs ?? {}).filter(([, v]) => v !== '')
  const overrideEntries = Object.entries(d.nodeOverrides ?? {}).flatMap(([, fields]) => Object.entries(fields))
  const previewChips = [
    ...inputPairs.slice(0, 2).map(([k, v]) => `${k}=${v}`),
    ...overrideEntries.slice(0, 2).map(([k, v]) => `${k}=${String(v)}`)
  ]
  const totalCustom = inputPairs.length + overrideEntries.length
  return (
    <div className="flex h-full flex-col justify-center gap-0.5">
      <span className="truncate font-display text-[11.5px] font-bold text-tint-cyan">
        {target ? target.title : 'Unlinked Sub-Graph'}
      </span>
      {previewChips.length > 0 ? (
        <span className="truncate font-data text-[9.5px] text-accent">
          {previewChips.slice(0, 2).join(' · ')}
          {totalCustom > 2 ? ` (+${totalCustom - 2})` : ''}
        </span>
      ) : (
        <span className="text-[10px] text-dim">
          {target
            ? `${target.nodes.length} node${target.nodes.length === 1 ? '' : 's'} · Double-click to enter`
            : 'Click + New below or pick in Inspector'}
        </span>
      )}
    </div>
  )
}

function SubStoryboardCardFooter(props: NodeCardFooterProps) {
  const { node: n, openSubGraph, createAndLinkSubGraph } = props
  return subGraphLinked(props) ? (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => openSubGraph(n.data.storyboardId!)}
      className="flex w-full items-center justify-center gap-1 font-ui text-[10.5px] font-semibold text-tint-cyan hover:text-ink cursor-pointer"
    >
      <ArrowUpRight className="h-3 w-3" />
      Open Sub-Graph
    </button>
  ) : (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => void createAndLinkSubGraph(n)}
      className="flex w-full items-center justify-center gap-1 font-ui text-[10.5px] font-semibold text-accent hover:text-ink cursor-pointer"
    >
      <Plus className="h-3 w-3" />
      New Sub-Graph
    </button>
  )
}

function subGraphLinked({ node, boardById }: NodeCardFooterProps): boolean {
  return Boolean(node.data.storyboardId && boardById.has(node.data.storyboardId))
}

registerNodeCard('sub_storyboard', {
  Body: SubStoryboardCardBody,
  Footer: SubStoryboardCardFooter,
  footerHeight: 30,
  onOpen: (p) => {
    if (subGraphLinked(p)) p.openSubGraph(p.node.data.storyboardId!)
    else void p.createAndLinkSubGraph(p.node)
  },
  menuItems: (p) =>
    subGraphLinked(p)
      ? [
          {
            label: 'Open Sub-Graph ↗',
            icon: <ArrowUpRight className="h-3.5 w-3.5 text-tint-cyan" />,
            onSelect: () => p.openSubGraph(p.node.data.storyboardId!)
          }
        ]
      : [
          {
            label: 'Create & Open Sub-Graph',
            icon: <Plus className="h-3.5 w-3.5 text-tint-cyan" />,
            onSelect: () => void p.createAndLinkSubGraph(p.node)
          }
        ]
})

registerNodeInspector('sequence', makeOrderedStepsInspector('then', 'Steps in Order'))
registerNodeInspector('selector', makeOrderedStepsInspector('try', 'Options Tried in Order'))
registerNodeInspector('parallel', makeOrderedStepsInspector('branches', 'Branches Fired Together'))

registerNodeInspector('switch_var', function SwitchVarEditor({ node, opts, onPatchData }) {
  const d = node.data
  const cases = d.cases ?? []
  return (
    <div className="flex flex-col gap-2">
      <Field label="Switch Variable / Flag">
        <VarKeyPicker
          value={d.flag || null}
          options={opts.flags}
          placeholder="Pick or type key…"
          onChange={(v) => onPatchData({ flag: v })}
        />
      </Field>
      <div className="flex items-center justify-between pt-0.5">
        <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Cases ({cases.length})</span>
        <button
          type="button"
          onClick={() =>
            onPatchData({
              cases: [...cases, { id: `c_${Date.now().toString(36)}`, label: `Case ${cases.length + 1}`, op: 'eq', value: '' }]
            })
          }
          className="flex items-center gap-0.5 text-[10.5px] font-semibold text-accent hover:underline cursor-pointer"
        >
          <Plus className="h-3 w-3" /> Add Case
        </button>
      </div>
      {cases.map((c, idx) => (
        <div key={c.id} className="flex flex-col gap-1 border-l-2 border-l-accent/55 tone-well-50 p-1.5">
          <div className="flex items-center gap-1">
            <StoryLinkInput
              value={c.label}
              onValue={(next) => onPatchData({ cases: cases.map((x, i) => (i === idx ? { ...x, label: next } : x)) })}
              placeholder="Port label"
            />
            <button
              type="button"
              onClick={() => onPatchData({ cases: cases.filter((_, i) => i !== idx) })}
              className="text-dim hover:text-alert cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <CompareOpBar
              value={c.op}
              onChange={(op) => onPatchData({ cases: cases.map((x, i) => (i === idx ? { ...x, op } : x)) })}
            />
            {c.op !== 'is_set' && c.op !== 'is_unset' && (
              <StoryLinkInput
                value={c.value}
                onValue={(next) => onPatchData({ cases: cases.map((x, i) => (i === idx ? { ...x, value: next } : x)) })}
                placeholder="Match value or {{var}}"
              />
            )}
          </div>
        </div>
      ))}
    </div>
  )
})

function makePathOptionsEditor({
  heading,
  itemPrefix,
  weighted,
  defaultWeight
}: {
  heading: string
  itemPrefix: string
  weighted: boolean
  defaultWeight: number
}) {
  return function PathOptionsEditor({ node, onPatchData }: NodeInspectorProps) {
    const optsList = node.data.options ?? []
    const totalWeight = optsList.reduce((sum, o) => sum + Math.max(1, o.weight), 0)
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="font-label text-[9.5px] font-bold caps-8 text-dim">
            {heading} ({optsList.length})
          </span>
          <button
            type="button"
            onClick={() =>
              onPatchData({
                options: [
                  ...optsList,
                  { id: `o_${Date.now().toString(36)}`, label: `${itemPrefix} ${optsList.length + 1}`, weight: defaultWeight }
                ]
              })
            }
            className="flex items-center gap-0.5 text-[10.5px] font-semibold text-accent hover:underline cursor-pointer"
          >
            <Plus className="h-3 w-3" /> Add
          </button>
        </div>
        {optsList.map((o, idx) => {
          const pct = totalWeight > 0 ? Math.round((Math.max(1, o.weight) / totalWeight) * 100) : 0
          return (
            <div key={o.id} className="flex items-center gap-1.5">
              <StoryLinkInput
                value={o.label}
                onValue={(next) => onPatchData({ options: optsList.map((x, i) => (i === idx ? { ...x, label: next } : x)) })}
                placeholder="Label"
              />
              {weighted && (
                <>
                  <div className="w-20 shrink-0">
                    <ScrubNumber
                      value={o.weight}
                      min={1}
                      max={100}
                      step={1}
                      onChange={(v) =>
                        onPatchData({
                          options: optsList.map((x, i) => (i === idx ? { ...x, weight: Math.max(1, Math.round(v)) } : x))
                        })
                      }
                      className="h-6 w-full"
                    />
                  </div>
                  <span className="w-8 shrink-0 text-right font-data text-[10px] text-faint">{pct}%</span>
                </>
              )}
              <button
                type="button"
                onClick={() => onPatchData({ options: optsList.filter((_, i) => i !== idx) })}
                className="text-dim hover:text-alert cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          )
        })}
      </div>
    )
  }
}

registerNodeInspector(
  'random_branch',
  makePathOptionsEditor({ heading: 'Weighted Branches', itemPrefix: 'Branch', weighted: true, defaultWeight: 10 })
)
registerNodeInspector(
  'shuffle_bag',
  makePathOptionsEditor({ heading: 'Deck Paths', itemPrefix: 'Path', weighted: false, defaultWeight: 1 })
)

registerNodeInspector('sub_storyboard', function SubStoryboardEditor({
  worldId,
  board,
  node,
  boardTitle,
  targetSubBoard,
  allBoardOptions,
  opts,
  onPatchData
}) {
  return (
    <SubGraphCallInspector
      worldId={worldId}
      parentBoard={board}
      boardTitle={boardTitle}
      node={node}
      targetBoard={targetSubBoard}
      allBoardOptions={allBoardOptions}
      opts={opts}
      onPatchData={onPatchData}
    />
  )
})
