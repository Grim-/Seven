import type { StoryNodeData } from '@shared/game/storyboards'
import { BrowsePick, ChipInput, MinMaxSlider } from '../../../../ui'
import { LinkTextarea } from '../../../../data/LinkTextarea'
import { registerNodeInspector } from '../../registry'
import { Field, INPUT_MODE_OPTIONS, TXT } from '../../shared'

registerNodeInspector('player_input', function PlayerInputEditor({ node, opts, onPatchData }) {
  const d = node.data
  const mode = d.inputMode ?? 'choices'
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Save to Variable">
          <BrowsePick
            value={d.varName || 'answer'}
            options={opts.flags}
            allowCustom
            clearable={false}
            placeholder="answer"
            onChange={(v) => onPatchData({ varName: v ?? '' })}
          />
        </Field>
        <Field label="Input Mode">
          <BrowsePick
            value={mode}
            options={INPUT_MODE_OPTIONS}
            placeholder="Mode"
            clearable={false}
            onChange={(v) => v && onPatchData({ inputMode: v as StoryNodeData['inputMode'] })}
          />
        </Field>
      </div>
      <Field label="Prompt">
        <LinkTextarea
          rows={2}
          value={d.text ?? ''}
          onValue={(text) => onPatchData({ text })}
          placeholder="Question shown to the player…"
          className={TXT}
        />
      </Field>
      {mode === 'choices' && (
        <Field label="Choices">
          <ChipInput
            value={d.choiceOptions ?? []}
            onChange={(choiceOptions) => onPatchData({ choiceOptions })}
            placeholder="Option A"
          />
        </Field>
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
