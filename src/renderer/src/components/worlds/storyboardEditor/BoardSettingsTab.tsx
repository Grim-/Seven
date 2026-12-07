import { useMemo, type ReactNode } from 'react'
import { BookOpen, Check, ChevronDown, ChevronRight, GitBranch, Globe, Plus, Trash2, Zap } from 'lucide-react'
import type {
  Storyboard,
  StoryboardInputParam,
  StoryboardInputParamKind,
  StoryboardKind,
  StoryboardTriggerMode
} from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { engine } from '../../../lib/ipc'
import { useLive } from '../../../lib/useLive'
import { ChipInput, Segmented } from '../../ui'
import { VisualEntityPicker } from '../inspector/pickers'
import { StoryLinkInput, StoryMarkdownInput } from '../inspector/StoryLinkInput'

const BOARD_KINDS: readonly { id: StoryboardKind; label: string; hint: string; icon: ReactNode }[] = [
  { id: 'story', label: 'Story / Scene', hint: 'Visual novel, comic, prose & stage craft', icon: <BookOpen className="h-3.5 w-3.5" /> },
  { id: 'world_reaction', label: 'World Reaction', hint: 'React to & mutate a target World', icon: <Globe className="h-3.5 w-3.5" /> },
  { id: 'decision', label: 'Decision Tree', hint: 'Branching checks, conditions & outcomes', icon: <GitBranch className="h-3.5 w-3.5" /> },
  { id: 'trigger_action', label: 'Trigger Action', hint: 'Headless trigger & character action graph', icon: <Zap className="h-3.5 w-3.5" /> }
]

const TRIGGER_OPTIONS: readonly { value: StoryboardTriggerMode; label: string }[] = [
  { value: 'manual', label: 'Manual' },
  { value: 'new_save', label: 'New Save' },
  { value: 'enter_place', label: 'Enter Place' },
  { value: 'enter_region', label: 'Enter Region' },
  { value: 'on_flag', label: 'When Flag Set' }
]

const INPUT_KINDS: readonly StoryboardInputParamKind[] = [
  'text',
  'number',
  'boolean',
  'art',
  'actor',
  'item',
  'place',
  'region',
  'faction'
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
  const worlds =
    useLive<{ id: string; title?: string; name?: string }[]>(
      () => engine('worlds.list').catch(() => []),
      'worlds.changed',
      []
    ) ?? []

  const worldOptions = useMemo(
    () =>
      worlds.map((w) => ({
        value: w.id,
        label: w.title || w.name || w.id,
        group: 'Worlds'
      })),
    [worlds]
  )

  const boardKind: StoryboardKind = activeBoard.boardKind ?? 'story'
  const targetMode = activeBoard.targetWorldMode ?? 'running'

  return (
    <div className="flex flex-col gap-3">
      {/* Board Type Selector */}
      <div className="flex flex-col gap-1">
        <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Storyboard Type</span>
        <div className="grid grid-cols-2 gap-1.5">
          {BOARD_KINDS.map((bk) => {
            const active = boardKind === bk.id
            return (
              <button
                key={bk.id}
                type="button"
                onClick={() => persistBoard({ ...activeBoard, boardKind: bk.id })}
                className={cn(
                  'flex items-start gap-2 border p-2 text-left transition-colors cursor-pointer',
                  active
                    ? 'border-accent bg-accent/15 text-ink'
                    : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
                )}
              >
                <span className={cn('mt-0.5 shrink-0', active ? 'text-accent' : 'text-dim')}>{bk.icon}</span>
                <div className="flex min-w-0 flex-col">
                  <span className="font-display text-[11px] font-bold text-ink">{bk.label}</span>
                  <span className="line-clamp-1 font-ui text-[9.5px] text-faint">{bk.hint}</span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Target World Binding (Running World vs Specific World) */}
      <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
        <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Target World</span>
        <Segmented
          value={targetMode}
          options={[
            { value: 'running', label: 'Active / Running World' },
            { value: 'specific', label: 'Specific World' }
          ]}
          onChange={(nextMode) =>
            persistBoard({
              ...activeBoard,
              targetWorldMode: nextMode,
              ...(nextMode === 'running' ? { targetWorldId: undefined } : {})
            })
          }
        />
        {targetMode === 'specific' && (
          <VisualEntityPicker
            value={activeBoard.targetWorldId || null}
            options={worldOptions}
            refPrefix="world"
            icon={<Globe className="h-3.5 w-3.5 text-accent" />}
            allowCustom
            placeholder="Pick target World for reactions & mutations…"
            onChange={(v) => persistBoard({ ...activeBoard, targetWorldId: v || undefined })}
          />
        )}
      </div>

      <div className="flex max-w-[280px] flex-col gap-0.5 border-t border-line/35 pt-2">
        <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Title</span>
        <StoryLinkInput
          value={activeBoard.title}
          onValue={(next) => persistBoard({ ...activeBoard, title: next })}
          placeholder="Storyboard title"
          className="font-display text-[12px] font-bold"
        />
      </div>

      <div className="flex flex-col gap-0.5">
        <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Description</span>
        <StoryMarkdownInput
          compact
          value={activeBoard.description}
          onValue={(next) => persistBoard({ ...activeBoard, description: next })}
          placeholder="When should players or agents run this storyboard…"
          className="min-h-[54px] text-[11px] leading-snug"
        />
      </div>

      {isStandalone && (
        <div className="flex max-w-md flex-col gap-0.5">
          <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Tags</span>
          <ChipInput
            value={activeBoard.tags ?? []}
            onChange={(tags) => persistBoard({ ...activeBoard, tags })}
            placeholder="prelude"
          />
        </div>
      )}

      {(!isStandalone || targetMode === 'specific') && (
        <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
          <div className="flex flex-col gap-1">
            <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Auto-Trigger</span>
            <div className="flex flex-wrap gap-1">
              {TRIGGER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => persistBoard({ ...activeBoard, trigger: { ...activeBoard.trigger, on: opt.value } })}
                  className={cn(
                    'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                    activeBoard.trigger.on === opt.value
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            {activeBoard.trigger.on !== 'manual' && activeBoard.trigger.on !== 'new_save' && (
              <div className="w-52">
                <span className="font-label text-[9.5px] font-bold caps-8 text-dim">
                  {activeBoard.trigger.on === 'on_flag' ? 'Flag Key' : 'Target Key'}
                </span>
                <StoryLinkInput
                  value={activeBoard.trigger.refId ?? ''}
                  onValue={(next) => persistBoard({ ...activeBoard, trigger: { ...activeBoard.trigger, refId: next } })}
                  placeholder={activeBoard.trigger.on === 'on_flag' ? 'flag_key' : 'place_key'}
                />
              </div>
            )}
            <button
              type="button"
              onClick={() =>
                persistBoard({ ...activeBoard, trigger: { ...activeBoard.trigger, once: activeBoard.trigger.once === false } })
              }
              className={cn(
                'inline-flex h-7 items-center gap-1.5 border px-2 font-ui text-[10.5px] font-semibold cursor-pointer',
                activeBoard.trigger.once !== false
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              {activeBoard.trigger.once !== false && <Check className="h-3 w-3" />}
              Play once per save
            </button>
          </div>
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
                Define typed inputs here so parent Sub-Graph nodes pass values as{' '}
                <code className="font-data text-tint-cyan">{'{{key}}'}</code>.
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
                  <div key={pIdx} className="flex flex-col gap-1.5 border-l-2 border-l-tint-cyan/50 tone-well-50 p-1.5">
                    <div className="flex items-center gap-1">
                      <StoryLinkInput
                        value={param.key}
                        onValue={(next) => updateParam({ key: next })}
                        placeholder="var_key"
                        className="h-6 max-w-[110px] font-data text-[10.5px] text-tint-cyan"
                      />
                      <StoryLinkInput
                        value={param.label}
                        onValue={(next) => updateParam({ label: next })}
                        placeholder="Display label"
                        className="h-6 text-[10.5px]"
                      />
                      <button
                        type="button"
                        onClick={() => persistBoard({ ...activeBoard, inputs: list.filter((_, i) => i !== pIdx) })}
                        className="text-dim hover:text-alert cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {INPUT_KINDS.map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => updateParam({ kind: k })}
                          className={cn(
                            'border px-1.5 py-0.5 font-label text-[8.5px] uppercase cursor-pointer',
                            param.kind === k
                              ? 'border-tint-cyan bg-tint-cyan/20 text-ink'
                              : 'border-line/40 tone-panel-50 text-dim hover:text-ink'
                          )}
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                    <StoryLinkInput
                      value={param.defaultValue ?? ''}
                      onValue={(next) => updateParam({ defaultValue: next })}
                      placeholder="Default value (optional)"
                      className="h-6 text-[10.5px] text-dim"
                    />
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
