import { LinkInlineEdit } from '../../../../data/LinkInlineEdit'
import { registerNodeInspector } from '../../registry'
import { ArtField, Field } from '../../shared'

registerNodeInspector('title_card', function TitleCardEditor({ node, boardTitle, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <ArtField node={node} boardTitle={boardTitle} fieldKey="image" label="Backdrop" onPatchData={onPatchData} />
      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Eyebrow / Act">
          <LinkInlineEdit
            value={d.subtitle ?? ''}
            onSave={(subtitle) => onPatchData({ subtitle })}
            placeholder="ACT I"
          />
        </Field>
        <Field label="Tagline">
          <LinkInlineEdit
            value={d.caption ?? ''}
            onSave={(caption) => onPatchData({ caption })}
            placeholder="Subtitle…"
          />
        </Field>
      </div>
    </div>
  )
})
