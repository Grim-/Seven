import { Plus, Trash2 } from 'lucide-react'
import type { StoryCompareOp } from '@shared/game/storyboards'
import { BrowsePick } from '../../../ui'
import { SubGraphCallInspector } from '../../SubGraphCallInspector'
import { registerNodeInspector } from '../registry'
import { COMPARE_OP_OPTIONS, Field, INP, type NodeInspectorProps } from '../shared'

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
            <input
              type="number"
              min={1}
              max={maxN}
              value={cur}
              onChange={(e) => onPatchData({ branchCount: Math.max(1, Math.min(maxN, Number(e.target.value) || 2)) })}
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

registerNodeInspector('sequence', makeBranchCountEditor(12))
registerNodeInspector('selector', makeBranchCountEditor(12))
registerNodeInspector('parallel', makeBranchCountEditor(8))

registerNodeInspector('switch_var', function SwitchVarEditor({ node, opts, onPatchData }) {
  const d = node.data
  const cases = d.cases ?? []
  return (
    <div className="flex flex-col gap-2">
      <Field label="Switch Variable / Flag">
        <BrowsePick
          value={d.flag || null}
          options={opts.flags}
          allowCustom
          placeholder="Pick or type key…"
          onChange={(v) => onPatchData({ flag: v ?? '' })}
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
            <input
              value={c.label}
              onChange={(e) => onPatchData({ cases: cases.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)) })}
              placeholder="Port label"
              className={`${INP} flex-1`}
            />
            <button
              type="button"
              onClick={() => onPatchData({ cases: cases.filter((_, i) => i !== idx) })}
              className="text-dim hover:text-alert cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <BrowsePick
              value={c.op}
              options={COMPARE_OP_OPTIONS}
              placeholder="Op"
              clearable={false}
              onChange={(v) => v && onPatchData({ cases: cases.map((x, i) => (i === idx ? { ...x, op: v as StoryCompareOp } : x)) })}
            />
            {c.op !== 'is_set' && c.op !== 'is_unset' ? (
              <input
                value={c.value}
                onChange={(e) => onPatchData({ cases: cases.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)) })}
                placeholder="Match value"
                className={INP}
              />
            ) : (
              <span className="flex items-center px-1.5 text-[10px] italic text-faint">no value</span>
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
            <div key={o.id} className="flex items-center gap-1">
              <input
                value={o.label}
                onChange={(e) => onPatchData({ options: optsList.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)) })}
                placeholder="Label"
                className={`${INP} flex-1`}
              />
              {weighted && (
                <>
                  <input
                    type="number"
                    min={1}
                    value={o.weight}
                    onChange={(e) =>
                      onPatchData({
                        options: optsList.map((x, i) => (i === idx ? { ...x, weight: Math.max(1, Number(e.target.value) || 1) } : x))
                      })
                    }
                    title="Relative weight"
                    className="h-7 w-12 border border-line/55 tone-well-70 px-1 text-right font-data text-[11px] text-ink"
                  />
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

registerNodeInspector('sub_storyboard', function SubStoryboardEditor({ node, targetSubBoard, allBoardOptions, onPatchData }) {
  return (
    <SubGraphCallInspector
      node={node}
      targetBoard={targetSubBoard}
      allBoardOptions={allBoardOptions}
      onPatchData={onPatchData}
    />
  )
})