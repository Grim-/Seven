import type { StoryNodeData } from '@shared/game/storyboards'
import { cn } from '../../../../../lib/cn'
import { ColorRow } from '../../../../ui'
import { registerNodeCard } from '../../cardRegistry'
import { registerNodeInspector } from '../../registry'
import { Field } from '../../shared'
import { StoryLinkInput } from '../../StoryLinkInput'

const CURTAIN_STYLES: readonly { value: NonNullable<StoryNodeData['curtainMode']>; label: string }[] = [
  { value: 'fade_black', label: 'Fade to Black' },
  { value: 'fade_in', label: 'Fade In' },
  { value: 'hold', label: 'Hold Card' }
]

registerNodeCard('curtain', { bodyHeight: 112 })

registerNodeInspector('curtain', function CurtainEditor({ node, onPatchData }) {
  const d = node.data
  const mode = d.curtainMode ?? 'fade_black'
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Curtain Style">
        <div className="grid grid-cols-3 gap-1">
          {CURTAIN_STYLES.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onPatchData({ curtainMode: opt.value })}
              className={cn(
                'border px-2 py-1.5 font-ui text-[11px] font-semibold cursor-pointer',
                mode === opt.value
                  ? 'border-accent bg-accent/15 text-ink'
                  : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Curtain Colour" hint="None uses the theme's shade">
        <ColorRow allowNone value={d.curtainColor ?? null} onChange={(c) => onPatchData({ curtainColor: c ?? undefined })} />
      </Field>
      <Field label="Caption">
        <StoryLinkInput
          value={d.caption ?? ''}
          onValue={(caption) => onPatchData({ caption })}
          placeholder="Caption over curtain…"
        />
      </Field>
    </div>
  )
})
