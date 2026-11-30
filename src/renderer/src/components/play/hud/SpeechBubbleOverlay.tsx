import type { MapToken } from '../../maps/TokenLayer'
import { useDialogue, type ActiveSpeechBubble } from '../dialogue/dialogueStore'
import type { View } from '../../../game/engine/Camera'

interface SpeechBubbleOverlayProps {
  tokens: MapToken[]
  camera: View | null
  tileSize?: number
}

function BubbleItem({
  bubble,
  screenX,
  screenY
}: {
  bubble: ActiveSpeechBubble
  screenX: number
  screenY: number
}) {
  const dismiss = useDialogue((s) => s.dismissBubble)
  const openConversation = useDialogue((s) => s.openConversation)

  return (
    <div
      style={{
        left: `${screenX}px`,
        top: `${screenY - 24}px`,
        transform: 'translate(-50%, -100%)'
      }}
      className="pointer-events-auto absolute z-30 flex max-h-[210px] w-[min(320px,80vw)] flex-col border border-accent/75 tone-panel-95 px-3 py-2 font-ui shadow-[0_10px_28px_color-mix(in_srgb,var(--color-shade)_88%,transparent)] backdrop-blur-[calc(var(--panel-blur)*1.5)]"
    >
      {/* SPEECH TAIL */}
      <div className="pointer-events-none absolute -bottom-[7px] left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b border-r border-accent/75 tone-panel-95" />

      {/* HEADER */}
      <div className="flex items-center justify-between gap-2 border-b border-accent/25 pb-1 text-[9.5px] select-none">
        <span className="truncate font-label font-bold caps-8 text-accent">{bubble.speakerName}</span>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => openConversation(bubble.sheet, bubble.speakerName)}
            title="Open full conversation inside Play View"
            className="text-[9px] font-semibold text-tint-cyan hover:underline cursor-pointer"
          >
            Talk ↗
          </button>
          <button
            type="button"
            onClick={() => dismiss(bubble.sheet)}
            title="Dismiss"
            className="text-faint hover:text-ink cursor-pointer"
          >
            ✕
          </button>
        </div>
      </div>

      {/* BODY CONTENT */}
      <div className="mt-1.5 overflow-y-auto font-body text-[12px] leading-snug text-ink select-text">
        &ldquo;{bubble.text}&rdquo;
      </div>
    </div>
  )
}

export function SpeechBubbleOverlay({ tokens, camera }: SpeechBubbleOverlayProps) {
  const bubbles = useDialogue((s) => s.bubbles)
  const activeEntries = Object.values(bubbles)

  if (!camera || activeEntries.length === 0) return null

  return (
    <div className="pointer-events-none absolute inset-0 z-25 overflow-hidden">
      {activeEntries.map((bubble) => {
        const token = tokens.find((t) => t.visitor.sheet === bubble.sheet)
        if (!token) return null

        const screenX = Math.round(token.at.x * camera.zoom + camera.x)
        const screenY = Math.round(token.at.y * camera.zoom + camera.y)

        return (
          <BubbleItem
            key={bubble.id}
            bubble={bubble}
            screenX={screenX}
            screenY={screenY}
          />
        )
      })}
    </div>
  )
}
