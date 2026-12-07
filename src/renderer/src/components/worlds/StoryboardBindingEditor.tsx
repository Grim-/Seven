import { useState } from 'react'
import { ArrowUpRight, ChevronDown, GitBranch, Layers, Trash2 } from 'lucide-react'
import {
  STORY_NODE_BY_KIND,
  type Storyboard,
  type StoryboardBinding,
  type StoryNodeContext
} from '@shared/game/storyboards'
import { TRIGGER_STARTERS, type TriggerStarter } from '@shared/game/triggers'
import { toId } from '@shared/ids'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { toast } from '../../store/toasts'
import { StoryboardSelect, useStoryboardOptions } from '../game/StoryboardSelect'
import { Button, Field, Input, Popover, Segmented } from '../ui'
import { NODE_ICONS } from './storyboardEditor/icons'
import { StoryboardFloatingWindow } from './StoryboardFloatingWindow'

type BindingMode = 'linked' | 'inline'

const MODE_OPTIONS: { value: BindingMode; label: string }[] = [
  { value: 'linked', label: 'Linked Storyboard' },
  { value: 'inline', label: 'Inline Storyboard' }
]

const PRESENTATION_LABEL: Record<NonNullable<Storyboard['presentation']>, string> = {
  stage: 'Stage',
  inline: 'Inline',
  background: 'Background'
}

interface Props {
  value: StoryboardBinding
  onChange: (next: StoryboardBinding) => void
  /** World ID (or "" for world-agnostic Blueprint Maps / Library Map Objects). */
  worldId: string
  /** Display name used as default title when seeding/promoting an inline Storyboard. */
  title: string
  context?: StoryNodeContext
  /** Optional atomic callback when a starter template is picked (receives the new binding so callers commit both in one update). */
  onStarterPicked?: (starter: TriggerStarter, binding: StoryboardBinding) => void
  /** Optional flush callback invoked when closing the floating inline editor so debounced parent drafts commit immediately. */
  onFlush?: () => void
}

export function StoryboardBindingEditor({
  value,
  onChange,
  worldId,
  title,
  context = 'trigger',
  onStarterPicked,
  onFlush
}: Props) {
  const initialMode: BindingMode = value.storyboardId ? 'linked' : value.graph ? 'inline' : 'linked'
  const [mode, setMode] = useState<BindingMode>(initialMode)
  const [editorOpen, setEditorOpen] = useState(false)
  const [focusSignal, setFocusSignal] = useState(0)
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null)
  const [promoting, setPromoting] = useState(false)

  const openWindow = (nodeId: string | null = null) => {
    setFocusNodeId(nodeId)
    setFocusSignal((n) => n + 1)
    setEditorOpen(true)
  }

  const { boards } = useStoryboardOptions(worldId)
  const linkedBoard = value.storyboardId ? boards.find((b) => b.id === value.storyboardId) ?? null : null
  const effectiveMode: BindingMode = value.storyboardId ? 'linked' : value.graph ? 'inline' : mode

  const switchMode = (nextMode: BindingMode) => {
    setMode(nextMode)
    if (nextMode === 'linked') {
      setEditorOpen(false)
      if (value.graph && !value.storyboardId) onChange({ ...value, graph: null })
      return
    }
    if (!value.graph) {
      const seed = TRIGGER_STARTERS[TRIGGER_STARTERS.length - 1].build(worldId, title || 'Storyboard')
      onChange({ storyboardId: undefined, subInputs: undefined, graph: seed })
      openWindow(seed.entryNodeId)
      return
    }
    if (value.storyboardId) {
      onChange({ ...value, storyboardId: undefined, subInputs: undefined })
    }
  }

  const applyStarter = (starter: TriggerStarter, openWindowFlag = true) => {
    const graph = starter.build(worldId, title || starter.label)
    const nextBinding: StoryboardBinding = { storyboardId: undefined, subInputs: undefined, graph }
    setMode('inline')
    if (onStarterPicked) onStarterPicked(starter, nextBinding)
    else onChange(nextBinding)
    if (openWindowFlag) openWindow(graph.entryNodeId)
  }

  const clearInline = () => {
    setEditorOpen(false)
    onChange({ storyboardId: undefined, subInputs: undefined, graph: null })
  }

  const promoteToStoryboard = async () => {
    if (!value.graph) return
    setPromoting(true)
    try {
      const targetWorld = worldId.trim()
      const boardTitle = value.graph.title.trim() || title.trim() || 'Storyboard'
      const baseId = toId(boardTitle) || `sb_${Date.now().toString(36)}`
      const promoted: Storyboard = {
        ...value.graph,
        id: baseId,
        worldId: targetWorld,
        title: boardTitle,
        updatedAt: Date.now()
      }
      const saved = await engine('storyboards.save', { world: targetWorld, storyboard: promoted })
      setEditorOpen(false)
      setMode('linked')
      onChange({ storyboardId: saved.id, graph: null })
      toast.success('Promoted to Storyboard', `Saved "${saved.title}" and linked it here.`)
    } catch (err) {
      failed('Could not promote inline Storyboard')(err)
    } finally {
      setPromoting(false)
    }
  }

  const setSubInput = (key: string, val: string) => {
    onChange({ ...value, subInputs: { ...(value.subInputs ?? {}), [key]: val } })
  }

  const visibleNodes = value.graph?.nodes.slice(0, 4) ?? []
  const hiddenNodeCount = Math.max(0, (value.graph?.nodes.length ?? 0) - visibleNodes.length)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented value={effectiveMode} options={MODE_OPTIONS} onChange={switchMode} />
      </div>

      {effectiveMode === 'linked' ? (
        <div className="flex flex-col gap-2.5">
          <Field label="Storyboard">
            <StoryboardSelect
              worldId={worldId}
              context={context}
              value={value.storyboardId ?? null}
              onChange={(id) =>
                onChange({
                  ...value,
                  storyboardId: id || undefined,
                  graph: id ? null : value.graph
                })
              }
              placeholder={worldId ? 'Choose a World or Global Storyboard…' : 'Choose a Global Storyboard…'}
            />
          </Field>

          {linkedBoard?.inputs && linkedBoard.inputs.length > 0 && (
            <div className="flex flex-col gap-2 border border-line/50 tone-panel-40 p-2.5">
              <span className="font-label text-[10px] caps-8 text-dim">Instance Inputs</span>
              {linkedBoard.inputs.map((inp) => (
                <Field key={inp.key} label={inp.label || inp.key}>
                  <Input
                    value={value.subInputs?.[inp.key] ?? inp.defaultValue ?? ''}
                    onChange={(e) => setSubInput(inp.key, e.target.value)}
                    placeholder={inp.defaultValue || inp.key}
                    className="h-7 text-[11.5px]"
                  />
                </Field>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {value.graph ? (
            <div className="flex flex-col gap-2.5 border border-line/60 tone-panel-40 p-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[12.5px] font-semibold text-ink">
                      {value.graph.title || title}
                    </span>
                    {value.graph.presentation && (
                      <span className="shrink-0 border border-line/60 px-1 py-px font-label text-[9px] caps-8 text-dim">
                        {PRESENTATION_LABEL[value.graph.presentation]}
                      </span>
                    )}
                  </div>
                  <div className="text-[10.5px] text-dim">
                    {value.graph.nodes.length} node{value.graph.nodes.length === 1 ? '' : 's'} ·{' '}
                    {value.graph.edges.length} link{value.graph.edges.length === 1 ? '' : 's'}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Popover
                    align="end"
                    side="bottom"
                    className="w-56 p-1"
                    triggerClassName="flex h-6 items-center gap-1 border border-line/60 px-1.5 font-ui text-[10.5px] text-dim hover:border-accent/60 hover:text-ink cursor-pointer"
                    trigger={
                      <>
                        <Layers className="h-3 w-3" />
                        <span>Template</span>
                        <ChevronDown className="h-3 w-3" />
                      </>
                    }
                  >
                    {(close) => (
                      <div className="flex flex-col gap-0.5">
                        <div className="border-b border-line/40 px-2 py-1 font-label text-[9.5px] caps-12 text-faint">
                          Replace with starter
                        </div>
                        {TRIGGER_STARTERS.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              applyStarter(s, true)
                              close()
                            }}
                            className="flex flex-col gap-0.5 px-2 py-1.5 text-left hover:bg-accent/15 cursor-pointer"
                          >
                            <span className="text-[11.5px] font-semibold text-ink">{s.label}</span>
                            <span className="text-[10px] text-dim">{s.description}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </Popover>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                    title="Clear inline Storyboard"
                    onClick={clearInline}
                    className="text-dim hover:text-alert"
                  />
                </div>
              </div>

              {visibleNodes.length > 0 && (
                <div className="flex flex-wrap gap-1 border-t border-line/35 pt-2">
                  {visibleNodes.map((node) => {
                    const meta = STORY_NODE_BY_KIND[node.kind]
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => openWindow(node.id)}
                        title={`Edit "${node.title || meta?.label || node.kind}" in floating Storyboard window`}
                        className="inline-flex max-w-full items-center gap-1 border border-line/55 tone-well-60 px-1.5 py-0.5 font-ui text-[10.5px] text-ink/90 hover:border-accent/65 hover:text-accent cursor-pointer"
                      >
                        <span className="shrink-0 text-accent">{NODE_ICONS[node.kind]}</span>
                        <span className="truncate">{node.title || meta?.label || node.kind}</span>
                      </button>
                    )
                  })}
                  {hiddenNodeCount > 0 && (
                    <span className="inline-flex items-center px-1 font-ui text-[10px] text-faint">
                      +{hiddenNodeCount} more
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  variant="primary"
                  icon={<GitBranch className="h-3.5 w-3.5" />}
                  onClick={() => openWindow(null)}
                >
                  {editorOpen ? 'Focus Storyboard' : 'Edit Storyboard'}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<ArrowUpRight className="h-3.5 w-3.5" />}
                  disabled={promoting}
                  title={
                    worldId
                      ? 'Save this inline graph as a reusable World Storyboard and link it here'
                      : 'Save this inline graph as a reusable Global Storyboard and link it here'
                  }
                  onClick={() => void promoteToStoryboard()}
                >
                  Promote
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5 border border-line/50 tone-panel-40 p-2.5">
              <span className="font-label text-[10px] caps-8 text-dim">Start from a template</span>
              <div className="grid grid-cols-2 gap-1.5">
                {TRIGGER_STARTERS.map((s) => (
                  <Button
                    key={s.id}
                    size="sm"
                    variant="secondary"
                    onClick={() => applyStarter(s, true)}
                    className="justify-start"
                  >
                    {s.label}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {value.graph && (
        <StoryboardFloatingWindow
          open={editorOpen}
          title={title || value.graph.title || 'Inline Storyboard'}
          tag="INLINE STORYBOARD"
          worldId={worldId}
          context={context}
          board={value.graph}
          initialNodeId={focusNodeId}
          focusSignal={focusSignal}
          onChangeBoard={(nextGraph) => onChange({ storyboardId: undefined, graph: nextGraph })}
          onClose={() => {
            setEditorOpen(false)
            onFlush?.()
          }}
          headerActions={
            <button
              type="button"
              disabled={promoting}
              onClick={() => void promoteToStoryboard()}
              title={
                worldId
                  ? 'Save as reusable World Storyboard and link it here'
                  : 'Save as reusable Global Storyboard and link it here'
              }
              className="flex items-center gap-1 border border-line/60 px-1.5 py-0.5 font-label text-[9.5px] caps-8 text-dim hover:border-accent/60 hover:text-accent disabled:opacity-50 cursor-pointer"
            >
              <ArrowUpRight className="h-2.5 w-2.5" />
              <span>Promote</span>
            </button>
          }
        />
      )}
    </div>
  )
}
