import type { StoryNodeData } from '@shared/game/storyboards'
import { BrowsePick } from '../../../../ui'
import { LinkInlineEdit } from '../../../../data/LinkInlineEdit'
import { registerNodeInspector } from '../../registry'
import { ArtField, CURTAIN_OPTIONS, Field } from '../../shared'

registerNodeInspector('curtain', function CurtainEditor({ node, boardTitle, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <ArtField node={node} boardTitle={boardTitle} fieldKey="image" label="Held Still" onPatchData={onPatchData} />
      <Field label="Curtain Style">
        <BrowsePick
          value={d.curtainMode ?? 'fade_black'}
          options={CURTAIN_OPTIONS}
          placeholder="Style"
          clearable={false}
          onChange={(v) => v && onPatchData({ curtainMode: v as StoryNodeData['curtainMode'] })}
        />
      </Field>
      <Field label="Caption">
        <LinkInlineEdit
          value={d.caption ?? ''}
          onSave={(caption) => onPatchData({ caption })}
          placeholder="Caption over curtain…"
        />
      </Field>
    </div>
  )
})
