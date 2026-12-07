import { Check } from 'lucide-react'
import type { StoryNodeData } from '@shared/game/storyboards'
import { cn } from '../../../../../lib/cn'
import { ChipInput, MinMaxSlider, Segmented } from '../../../../ui'
import { VarKeyPicker } from '../../pickers'
import { registerNodeInspector } from '../../registry'
import { Field, TXT } from '../../shared'
import { StoryMarkdownInput } from '../../StoryLinkInput'

registerNodeInspector('player_input', function PlayerInputEditor({ node, opts, onPatchData }) {
  const d = node.data
  const mode = d.inputMode ?? 'choices'
  const allowImprov = d.allowDmImprov !== false
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Input Mode">
          <Segmented
            value={mode}
            options={[
              { value: 'choices', label: 'Choices' },
              { value: 'text', label: 'Free Text' },
              { value: 'slider', label: 'Slider' }
            ]}
            onChange={(inputMode) => onPatchData({ inputMode: inputMode as StoryNodeData['inputMode'] })}
          />
        </Field>
        <div className="min-w-[160px] flex-1">
          <Field label="Save to {{var}}">
            <VarKeyPicker
              value={d.varName || 'answer'}
              options={opts.flags}
              placeholder="answer"
              onChange={(v) => onPatchData({ varName: v })}
            />
          </Field>
        </div>
      </div>

      <Field label="Prompt" hint="supports @links & {{var}}">
        <StoryMarkdownInput
          compact
          value={d.text ?? ''}
          onValue={(text) => onPatchData({ text })}
          placeholder="Question shown to the player…"
          className={TXT}
        />
      </Field>

      {mode === 'choices' && (
        <>
          <Field label="Choices">
            <ChipInput
              value={d.choiceOptions ?? []}
              onChange={(choiceOptions) => onPatchData({ choiceOptions })}
              placeholder="Option A"
            />
          </Field>
          <button
            type="button"
            onClick={() => onPatchData({ allowDmImprov: !allowImprov })}
            className={cn(
              'inline-flex items-center gap-1.5 self-start border px-2.5 py-1 font-ui text-[11px] font-semibold cursor-pointer',
              allowImprov
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-line/45 tone-well-60 text-dim hover:text-ink'
            )}
          >
            {allowImprov && <Check className="h-3 w-3" />}
            Allow player to answer in their own words
          </button>
        </>
      )}

      {mode === 'slider' && (
        <div className="flex flex-col gap-1.5">
          <MinMaxSlider
            label="Range"
            minVal={d.min ?? 1}
            maxVal={d.max ?? 10}
            minLimit={0}
            maxLimit={100}
            onChange={(min, max) => onPatchData({ min, max })}
          />
        </div>
      )}
    </div>
  )
})
