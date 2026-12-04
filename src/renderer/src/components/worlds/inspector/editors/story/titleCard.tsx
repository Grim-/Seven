import { LinkTextarea } from '../../../../data/LinkTextarea'
import { registerNodeInspector } from '../../registry'
import { ArtField, Field, INP } from '../../shared'

registerNodeInspector('title_card', function TitleCardEditor({ node, boardTitle, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <ArtField node={node} boardTitle={boardTitle} fieldKey="image" label="Backdrop" onPatchData={onPatchData} />
      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Eyebrow / Act">
          <LinkTextarea
            rows={1}
            value={d.subtitle ?? ''}
            onValue={(subtitle) => onPatchData({ subtitle })}
            placeholder="ACT I"
            className={INP}
          />
        </Field>
        <Field label="Tagline">
          <LinkTextarea
            rows={1}
            value={d.caption ?? ''}
            onValue={(caption) => onPatchData({ caption })}
            placeholder="Subtitle…"
            className={INP}
          />
        </Field>
      </div>
    </div>
  )
})
