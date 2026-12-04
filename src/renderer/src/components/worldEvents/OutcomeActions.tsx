import { useState } from 'react'
import { GitBranch, X } from 'lucide-react'
import { WorldEffects } from '@shared/game/components'
import type { ComponentDef } from '@shared/game/core'
import { starterBlankStoryboard, type Storyboard } from '@shared/game/storyboards'
import { EffectsEditor } from '../game/effects/EffectsEditor'
import { Button } from '../ui'
import { StoryboardGraphEditor } from '../worlds/StoryboardGraphEditor'

export function OutcomeActions({
  worldId = '',
  outcomeLabel = 'Outcome',
  inline,
  graph,
  onInline,
  onGraph
}: {
  worldId?: string
  outcomeLabel?: string
  stored?: string[]
  inline: ComponentDef[]
  graph?: Storyboard | null
  onStored?: (ids: string[]) => void
  onInline: (effects: ComponentDef[]) => void
  onGraph?: (graph: Storyboard | null) => void
}) {
  const [graphOpen, setGraphOpen] = useState(false)

  const openGraph = () => {
    if (!graph && onGraph) {
      const seed = starterBlankStoryboard(worldId, `outcome_${Date.now().toString(36)}`, `${outcomeLabel} Fallout`)
      seed.nodes = [
        {
          id: 'note_1',
          kind: 'chronicle_note',
          title: 'Outcome Triggered',
          x: 120,
          y: 120,
          data: { text: `${outcomeLabel} took effect.` }
        }
      ]
      seed.entryNodeId = 'note_1'
      onGraph(seed)
    }
    setGraphOpen(true)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <EffectsEditor host={WorldEffects.type} value={inline} onChange={onInline} />
        {onGraph && (
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant={graph ? 'primary' : 'secondary'}
              icon={<GitBranch className="h-3.5 w-3.5" />}
              onClick={openGraph}
            >
              {graph ? `Outcome Graph (${graph.nodes.length} nodes)` : 'Build Outcome Graph'}
            </Button>
            {graph && (
              <button
                type="button"
                onClick={() => onGraph(null)}
                className="text-[10.5px] text-dim hover:text-alert cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        )}
      </div>

      {graphOpen && graph && onGraph && (
        <div className="fixed inset-0 z-50 flex flex-col bg-bg">
          <div className="flex shrink-0 items-center justify-between border-b border-line tone-panel-90 px-4 py-2">
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-accent" />
              <span className="font-display text-[14px] font-bold text-ink">
                Outcome Graph — {outcomeLabel || 'Outcome'}
              </span>
            </div>
            <Button size="sm" variant="primary" icon={<X className="h-3.5 w-3.5" />} onClick={() => setGraphOpen(false)}>
              Done
            </Button>
          </div>
          <div className="flex min-h-0 flex-1">
            <StoryboardGraphEditor
              worldId={worldId}
              context="meta_event"
              embeddedBoard={graph}
              onChangeEmbeddedBoard={(next) => onGraph(next)}
              hideBoardBar
            />
          </div>
        </div>
      )}
    </div>
  )
}
