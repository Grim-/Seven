import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react'
import type {
  Storyboard,
  StoryboardInputParam,
  StoryboardTriggerMode
} from '@shared/game/storyboards'
import { BrowsePick, ChipInput, DraftInput, DraftTextarea } from '../../ui'

const TRIGGER_OPTIONS: { value: StoryboardTriggerMode; label: string; group: string }[] = [
  { value: 'manual', label: 'Manual / DM Tool', group: 'Triggers' },
  { value: 'new_save', label: 'New Save Opening', group: 'Triggers' },
  { value: 'enter_place', label: 'On Enter Place', group: 'Triggers' },
  { value: 'enter_region', label: 'On Enter Region', group: 'Triggers' },
  { value: 'on_flag', label: 'When Flag Set', group: 'Triggers' }
]

export function BoardSettingsTab({
  activeBoard,
  isStandalone,
  inputsOpen,
  setInputsOpen,
  persistBoard
}: {
  activeBoard: Storyboard
  isStandalone: boolean
  inputsOpen: boolean
  setInputsOpen: (next: boolean | ((prev: boolean) => boolean)) => void
  persistBoard: (next: Storyboard) => void
}) {
  return (

    <div className="flex flex-col gap-2.5">
      <div className={isStandalone ? 'grid grid-cols-[1fr_auto] items-end gap-1.5' : 'flex flex-col gap-1'}>
        <label className="flex flex-col gap-0.5">
          <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Title</span>
          <DraftInput
            value={activeBoard.title}
            onValue={(next) => persistBoard({ ...activeBoard, title: next })}
            placeholder="Storyboard title"
            className="h-7 border border-line/55 tone-well-70 px-2 font-display text-[12px] font-bold text-ink focus:border-accent focus:outline-none"
          />
        </label>
        {isStandalone && (
          <div className="flex h-7 items-center border border-line/50 tone-well-50">
            {(['stage', 'inline'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                title={mode === 'inline' ? 'Render inline inside the Chat thread' : 'Render on the full illustrated stage'}
                onClick={() => persistBoard({ ...activeBoard, presentation: mode })}
                className={`h-full px-2 font-label text-[9px] font-bold uppercase cursor-pointer ${
                  (activeBoard.presentation ?? 'stage') === mode
                    ? 'bg-accent/20 text-accent'
                    : 'text-dim hover:text-ink'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        )}
      </div>

      <label className="flex flex-col gap-0.5">
        <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Description</span>
        <DraftTextarea
          value={activeBoard.description}
          onValue={(next) => persistBoard({ ...activeBoard, description: next })}
          rows={2}
          placeholder="When should players or agents run this storyboard…"
          className="resize-y border border-line/50 tone-well-70 px-2 py-1.5 text-[11px] leading-snug text-ink placeholder:text-faint focus:border-accent focus:outline-none"
        />
      </label>

      {isStandalone && (
        <label className="flex flex-col gap-0.5">
          <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Tags</span>
          <ChipInput
            value={activeBoard.tags ?? []}
            onChange={(tags) => persistBoard({ ...activeBoard, tags })}
            placeholder="prelude"
          />
        </label>
      )}

      {!isStandalone && (
        <div className="grid grid-cols-2 gap-1.5">
          <div className="flex flex-col gap-0.5">
            <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Trigger</span>
            <BrowsePick
              value={activeBoard.trigger.on}
              options={TRIGGER_OPTIONS}
              placeholder="Trigger"
              clearable={false}
              onChange={(val) => {
                if (!val) return
                persistBoard({ ...activeBoard, trigger: { ...activeBoard.trigger, on: val as StoryboardTriggerMode } })
              }}
            />
          </div>
          {activeBoard.trigger.on !== 'manual' && activeBoard.trigger.on !== 'new_save' ? (
            <label className="flex flex-col gap-0.5">
              <span className="font-label text-[9.5px] font-bold caps-8 text-dim">
                {activeBoard.trigger.on === 'on_flag' ? 'Flag Key' : 'Target Key'}
              </span>
              <DraftInput
                value={activeBoard.trigger.refId ?? ''}
                onValue={(next) => persistBoard({ ...activeBoard, trigger: { ...activeBoard.trigger, refId: next } })}
                placeholder={activeBoard.trigger.on === 'on_flag' ? 'flag_key' : 'place_key'}
                className="h-7 border border-line/55 tone-well-70 px-2 text-[11px] text-ink focus:border-accent focus:outline-none"
              />
            </label>
          ) : (
            <label className="flex items-end gap-1.5 pb-1 text-[11px] text-dim cursor-pointer">
              <input
                type="checkbox"
                checked={activeBoard.trigger.once !== false}
                onChange={(e) => persistBoard({ ...activeBoard, trigger: { ...activeBoard.trigger, once: e.target.checked } })}
              />
              Play once per save
            </label>
          )}
        </div>
      )}

      {/* Collapsible Reusable Graph Inputs (`inputs[]`) */}
      <div className="border-t border-line/35 pt-2">
        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => setInputsOpen((v) => !v)}
            className="flex items-center gap-1 font-label text-[9.5px] font-bold caps-8 text-tint-cyan hover:text-ink cursor-pointer"
          >
            {inputsOpen || (activeBoard.inputs?.length ?? 0) > 0 ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
            <span>Graph Inputs ({(activeBoard.inputs ?? []).length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const cur = activeBoard.inputs ?? []
              const nextParam: StoryboardInputParam = {
                key: `param_${cur.length + 1}`,
                label: `Param ${cur.length + 1}`,
                kind: 'text',
                defaultValue: ''
              }
              setInputsOpen(true)
              persistBoard({ ...activeBoard, inputs: [...cur, nextParam] })
            }}
            className="flex items-center gap-0.5 text-[10.5px] font-semibold text-tint-cyan hover:underline cursor-pointer"
          >
            <Plus className="h-3 w-3" /> Add
          </button>
        </div>
        {(inputsOpen || (activeBoard.inputs?.length ?? 0) > 0) && (
          <div className="mt-1.5 flex flex-col gap-1.5">
            {(activeBoard.inputs ?? []).length === 0 ? (
              <p className="text-[10.5px] text-faint">
                Define inputs here so parent Sub-Graph nodes can pass values as <code className="font-data text-tint-cyan">{'{{key}}'}</code>.
              </p>
            ) : (
              (activeBoard.inputs ?? []).map((param, pIdx) => {
                const list = activeBoard.inputs ?? []
                const updateParam = (patch: Partial<StoryboardInputParam>) =>
                  persistBoard({
                    ...activeBoard,
                    inputs: list.map((p, i) => (i === pIdx ? { ...p, ...patch } : p))
                  })
                return (
                  <div key={pIdx} className="flex flex-col gap-1 border-l-2 border-l-tint-cyan/50 tone-well-50 p-1.5">
                    <div className="flex items-center gap-1">
                      <DraftInput
                        value={param.key}
                        onValue={(next) => updateParam({ key: next })}
                        placeholder="var_key"
                        className="h-6 w-24 border border-line/45 tone-panel-80 px-1.5 font-data text-[10.5px] text-tint-cyan"
                      />
                      <DraftInput
                        value={param.label}
                        onValue={(next) => updateParam({ label: next })}
                        placeholder="Display label"
                        className="h-6 min-w-0 flex-1 border border-line/45 tone-panel-80 px-1.5 text-[10.5px] text-ink"
                      />
                      <button
                        type="button"
                        onClick={() => persistBoard({ ...activeBoard, inputs: list.filter((_, i) => i !== pIdx) })}
                        className="text-dim hover:text-alert cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1">
                      {(['text', 'number', 'boolean', 'art'] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => updateParam({ kind: k })}
                          className={`border px-1 py-0.5 font-label text-[8.5px] uppercase cursor-pointer ${
                            param.kind === k
                              ? 'border-tint-cyan bg-tint-cyan/20 text-ink'
                              : 'border-line/40 tone-panel-50 text-dim hover:text-ink'
                          }`}
                        >
                          {k}
                        </button>
                      ))}
                      <DraftInput
                        value={param.defaultValue ?? ''}
                        onValue={(next) => updateParam({ defaultValue: next })}
                        placeholder="Default"
                        className="h-6 min-w-0 flex-1 border border-line/45 tone-panel-80 px-1.5 text-[10.5px] text-dim"
                      />
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )}
      </div>
    </div>

  )
}
