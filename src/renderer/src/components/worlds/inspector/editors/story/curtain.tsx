import type { StoryNodeData } from '@shared/game/storyboards'
import { BrowsePick } from '../../../../ui'
import { LinkTextarea } from '../../../../data/LinkTextarea'
import { registerNodeInspector } from '../../registry'
import { CURTAIN_OPTIONS, Field, INP } from '../../shared'

registerNodeInspector('curtain', function CurtainEditor({ node, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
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
        <LinkTextarea
          rows={1}
          value={d.caption ?? ''}
          onValue={(caption) => onPatchData({ caption })}
          placeholder="Caption over curtain…"
          className={INP}
        />
      </Field>
    </div>
  )
})
