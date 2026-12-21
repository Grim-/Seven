import { useState } from 'react'
import { GitBranch } from 'lucide-react'
import type { Storyboard } from '@shared/game/storyboards'
import { logicRecipeRegistry } from '@shared/extensions/logicBoards/recipes'
import '@shared/game/logicBoards/recipes'
import { StoryboardSelect } from '../game/StoryboardSelect'
import { Button } from '../ui'
import { StoryboardFloatingWindow } from '../worlds/StoryboardFloatingWindow'

export function OutcomeActions({
  worldId = '',
  outcomeLabel = 'Outcome',
  storyboardId,
  graph,
  onStoryboardId,
  onGraph
}: {
  worldId?: string
  outcomeLabel?: string
  storyboardId?: string
  graph?: Storyboard | null
  onStoryboardId: (id: string | undefined) => void
  onGraph: (graph: Storyboard | null) => void
}) {
  const [graphOpen, setGraphOpen] = useState(false)

  const openGraph = () => {
    if (!graph) {
      const seed = logicRecipeRegistry
        .get('outcome')!
        .build(worldId, `outcome_${Date.now().toString(36)}`, `${outcomeLabel || 'Outcome'} Fallout`)
      onGraph(seed)
    }
    setGraphOpen(true)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-[200px] flex-1">
          <StoryboardSelect
            worldId={worldId}
            value={storyboardId ?? null}
            onChange={(id) => onStoryboardId(id || undefined)}
            placeholder="Link a Logic Board or Storyboard…"
            className="h-7 text-[11px]"
          />
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant={graph ? 'primary' : 'secondary'}
            icon={<GitBranch className="h-3.5 w-3.5" />}
            onClick={openGraph}
          >
            {graph ? `Inline Storyboard (${graph.nodes.length} nodes)` : 'Inline Storyboard'}
          </Button>
          {graph && (
            <button
              type="button"
              onClick={() => {
                setGraphOpen(false)
                onGraph(null)
              }}
              className="text-[10.5px] text-dim hover:text-alert cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {graph && (
        <StoryboardFloatingWindow
          open={graphOpen}
          title={`Outcome — ${outcomeLabel || 'Outcome'}`}
          tag="OUTCOME STORYBOARD"
          worldId={worldId}
          board={graph}
          onChangeBoard={(next) => onGraph(next)}
          onClose={() => setGraphOpen(false)}
        />
      )}
    </div>
  )
}
