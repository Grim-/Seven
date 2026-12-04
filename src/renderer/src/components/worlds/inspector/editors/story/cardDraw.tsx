import { BrowsePick, SliderNumber } from '../../../../ui'
import { LinkTextarea } from '../../../../data/LinkTextarea'
import { registerNodeInspector } from '../../registry'
import { Field, INP } from '../../shared'

registerNodeInspector('card_draw', function CardDrawEditor({ node, opts, onPatchData }) {
  const d = node.data
  const isRepo = (d.deckKind ?? 'repo') === 'repo'
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[1fr_62px] gap-1.5">
        <Field label="Source Kind">
          <BrowsePick
            value={d.deckKind ?? 'repo'}
            options={[
              { value: 'repo', label: 'Seven Repo', group: 'Source' },
              { value: 'deck', label: 'Card Deck', group: 'Source' }
            ]}
            placeholder="Source"
            clearable={false}
            onChange={(v) => v && onPatchData({ deckKind: v as 'repo' | 'deck' })}
          />
        </Field>
        <Field label="Qty">
          <SliderNumber
            value={d.drawCount ?? 1}
            min={1}
            max={5}
            onChange={(v) => onPatchData({ drawCount: Math.max(1, Math.min(5, v)) })}
            className="w-full"
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Field label={isRepo ? 'Repo' : 'Deck ID'}>
          <BrowsePick
            value={d.sourceId || null}
            options={isRepo ? opts.repos : []}
            allowCustom
            placeholder="Pick or type…"
            onChange={(v) => onPatchData({ sourceId: v ?? '' })}
          />
        </Field>
        <Field label="Save to {{var}}">
          <BrowsePick
            value={d.varName || 'drawn_card'}
            options={opts.flags}
            allowCustom
            clearable={false}
            placeholder="drawn_card"
            onChange={(v) => onPatchData({ varName: v ?? '' })}
          />
        </Field>
      </div>
      <Field label="Caption" hint="optional">
        <LinkTextarea
          rows={1}
          value={d.caption ?? ''}
          onValue={(caption) => onPatchData({ caption })}
          placeholder="Card reveal caption…"
          className={INP}
        />
      </Field>
    </div>
  )
})
