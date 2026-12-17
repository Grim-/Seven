import { ArrowUpRight, Plus, Trash2 } from 'lucide-react'
import { DraftInput, SliderNumber } from '../../../ui'
import { SubGraphCallInspector } from '../../SubGraphCallInspector'
import { VarKeyPicker } from '../pickers'
import { registerNodeCard, type NodeCardBodyProps, type NodeCardFooterProps } from '../cardRegistry'
import { registerNodeInspector } from '../registry'
import { CompareOpBar, Field, type NodeInspectorProps } from '../shared'
import { StoryLinkInput } from '../StoryLinkInput'

function makeBranchCountEditor(maxN: number) {
  return function BranchCountEditor({ node, onPatchData }: NodeInspectorProps) {
    const cur = Math.max(1, Math.min(maxN, node.data.branchCount ?? 2))
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Outputs (1–{maxN})</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={cur <= 1}
              onClick={() => onPatchData({ branchCount: Math.max(1, cur - 1) })}
              className="flex h-7 w-7 items-center justify-center border border-line/55 tone-well-70 text-dim hover:text-ink disabled:opacity-30 cursor-pointer"
            >
              −
            </button>
            <DraftInput
              value={cur != null ? String(cur) : ''}
              onValue={(next) => onPatchData({ branchCount: Math.max(1, Math.min(maxN, Number(next) || 2)) })}
              type="number"
              min={1}
              max={maxN}
              className="h-7 w-14 border border-line/55 tone-well-70 px-1.5 text-center font-data text-[11px] text-ink focus:border-accent focus:outline-none"
            />
            <button
              type="button"
              disabled={cur >= maxN}
              onClick={() => onPatchData({ branchCount: Math.min(maxN, cur + 1) })}
              className="flex h-7 w-7 items-center justify-center border border-line/55 tone-well-70 text-dim hover:text-accent disabled:opacity-30 cursor-pointer"
            >
              +
            </button>
          </div>
        </div>
        <p className="text-[10.5px] leading-snug text-faint">
          Tip: click or drag the <span className="font-semibold text-tint-cyan">+</span> socket at the bottom of the node to add an output and spawn a connected node in one step.
        </p>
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

registerNodeInspector('sequence', makeBranchCountEditor(12))
registerNodeInspector('selector', makeBranchCountEditor(12))
registerNodeInspector('parallel', makeBranchCountEditor(8))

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
                  <div className="w-16 shrink-0">
                    <SliderNumber
                      value={o.weight}
                      min={1}
                      max={100}
                      openMax
                      onChange={(v) =>
                        onPatchData({
                          options: optsList.map((x, i) => (i === idx ? { ...x, weight: Math.max(1, v) } : x))
                        })
                      }
                      className="w-full"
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
