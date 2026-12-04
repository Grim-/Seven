import { useState } from 'react'
import { GitBranch, List, Sparkles } from 'lucide-react'
import { Effects } from '@shared/game/components'
import { convertTriggerActionToGraph } from '@shared/game/storyboardConverters'
import { starterTriggerGraph } from '@shared/game/storyboards'
import { triggerActionEffects, type StoredTriggerAction } from '@shared/game/triggerActions'
import { Button, Field, Input, TagInput } from '../ui'
import { EffectsEditor } from '../game/effects/EffectsEditor'
import { LinkTextarea } from '../data/LinkTextarea'
import { StoryboardGraphEditor } from '../worlds/StoryboardGraphEditor'

export function TriggerActionEditor({
  value,
  onChange
}: {
  value: StoredTriggerAction
  onChange: (next: StoredTriggerAction) => void
}) {
  const [mode, setMode] = useState<'graph' | 'list'>(() => (value.graph ? 'graph' : 'list'))

  const openGraphMode = () => {
    if (!value.graph) {
      const converted =
        triggerActionEffects(value).length > 0
          ? convertTriggerActionToGraph(value)
          : starterTriggerGraph(`tg_${value.id || 'trigger'}`, value.name || 'Trigger Graph')
      onChange({ ...value, graph: converted })
    }
    setMode('graph')
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-[220px] flex-1">
          <Field label="Name">
            <Input
              value={value.name}
              placeholder="Goblin loot, Trap damage…"
              onChange={(e) => onChange({ ...value, name: e.target.value })}
            />
          </Field>
        </div>

        <div className="flex items-center gap-1 pb-0.5">
          <Button
            size="sm"
            variant={mode === 'graph' ? 'primary' : 'ghost'}
            icon={<GitBranch className="h-3.5 w-3.5" />}
            onClick={openGraphMode}
          >
            Node Graph{value.graph ? ` (${value.graph.nodes.length})` : ''}
          </Button>
          <Button
            size="sm"
            variant={mode === 'list' ? 'primary' : 'ghost'}
            icon={<List className="h-3.5 w-3.5" />}
            onClick={() => setMode('list')}
          >
            Quick List
          </Button>
        </div>
      </div>

      {mode === 'graph' && value.graph ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 text-[11px] text-dim">
            <span className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              Headless Trigger Logic Graph (Composites, Decorators, Conditions &amp; Game Effects)
            </span>
            <button
              type="button"
              onClick={() => {
                onChange({ ...value, graph: null })
                setMode('list')
              }}
              className="text-[10.5px] font-semibold text-dim hover:text-alert cursor-pointer"
            >
              Clear Graph &amp; Use Flat List
            </button>
          </div>
          <div className="flex h-[520px] min-h-[420px] overflow-hidden border border-line/60">
            <StoryboardGraphEditor
              worldId=""
              context="trigger"
              embeddedBoard={value.graph}
              onChangeEmbeddedBoard={(nextGraph) => onChange({ ...value, graph: nextGraph })}
              hideBoardBar
            />
          </div>
        </div>
      ) : (
        <EffectsEditor
          host={Effects.type}
          value={value.effects}
          onChange={(effects) => onChange({ ...value, effects, actionType: undefined, params: undefined })}
        />
      )}

      <Field label="Notes">
        <LinkTextarea
          rolls={false}
          value={value.description}
          placeholder="When and where it is used"
          rows={2}
          onValue={(v) => onChange({ ...value, description: v })}
        />
      </Field>
      <Field label="Tags">
        <TagInput value={value.tags} onChange={(tags) => onChange({ ...value, tags })} />
      </Field>
    </div>
  )
}
