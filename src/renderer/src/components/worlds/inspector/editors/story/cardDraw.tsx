import { Layers } from 'lucide-react'
import { Segmented, SliderNumber } from '../../../../ui'
import { VarKeyPicker, VisualEntityPicker } from '../../pickers'
import { registerNodeInspector } from '../../registry'
import { Field } from '../../shared'
import { StoryLinkInput } from '../../StoryLinkInput'

registerNodeInspector('card_draw', function CardDrawEditor({ node, opts, onPatchData }) {
  const d = node.data
  const kind = d.deckKind ?? 'repo'
  const isRepo = kind === 'repo'
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Source">
          <Segmented
            value={kind}
            options={[
              { value: 'repo', label: 'Seven Repo' },
              { value: 'deck', label: 'Card Deck' }
            ]}
            onChange={(deckKind) => onPatchData({ deckKind })}
          />
        </Field>
        <div className="w-20">
          <Field label="Draw Qty">
            <SliderNumber
              value={d.drawCount ?? 1}
              min={1}
              max={5}
              onChange={(v) => onPatchData({ drawCount: Math.max(1, Math.min(5, v)) })}
              className="w-full"
            />
          </Field>
        </div>
      </div>

      <Field label={isRepo ? 'Repo' : 'Card Deck'}>
        <VisualEntityPicker
          value={d.sourceId || null}
          options={isRepo ? opts.repos : opts.decks}
          refPrefix={isRepo ? 'repo' : 'deck'}
          icon={<Layers className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder={isRepo ? 'Pick repo…' : 'Pick deck…'}
          onChange={(v) => onPatchData({ sourceId: v })}
        />
      </Field>

      <Field label="Save to {{var}}">
        <VarKeyPicker
          value={d.varName || 'drawn_card'}
          options={opts.flags}
          placeholder="drawn_card"
          onChange={(v) => onPatchData({ varName: v })}
        />
      </Field>

      <Field label="Caption" hint="supports @links & {{var}}">
        <StoryLinkInput
          value={d.caption ?? ''}
          onValue={(caption) => onPatchData({ caption })}
          placeholder="Card reveal caption…"
        />
      </Field>
    </div>
  )
})
