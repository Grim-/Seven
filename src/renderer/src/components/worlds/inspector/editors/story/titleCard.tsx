import { registerNodeCard } from '../../cardRegistry'
import { registerNodeInspector } from '../../registry'
import { Field } from '../../shared'
import { StoryLinkInput } from '../../StoryLinkInput'

registerNodeCard('title_card', { bodyHeight: 112 })

registerNodeInspector('title_card', function TitleCardEditor({ node, onPatchData }) {
  const d = node.data
  return (
    <div className="grid grid-cols-2 gap-2">
      <Field label="Eyebrow / Act">
        <StoryLinkInput
          value={d.subtitle ?? ''}
          onValue={(subtitle) => onPatchData({ subtitle })}
          placeholder="ACT I"
        />
      </Field>
      <Field label="Tagline">
        <StoryLinkInput
          value={d.caption ?? ''}
          onValue={(caption) => onPatchData({ caption })}
          placeholder="Subtitle…"
        />
      </Field>
    </div>
  )
})
