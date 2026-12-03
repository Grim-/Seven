import { useState, type CSSProperties } from 'react'
import { ArrowLeft, BookOpen, Sparkles } from 'lucide-react'
import { Markdown } from '../../chat/Markdown'
import { AssetMedia } from '../../pictures/AssetMedia'
import { useEscapeLayer } from '../../../lib/escape'
import type { LorePlatePayload } from '../state/playModeStore'
import { StageBackdrop, openArtMenu } from '../stageVisuals'

/**
 * Full-Viewport Illustrated Lore / Handout / Artifact Folio Stage.
 * Replaces the plain bordered modal box with a painted ambient backdrop, large uncropped
 * artwork showcase (with 1-click Generate/Pick Art), and crisp serif book typography —
 * keeping the player 100% immersed in Play View.
 */
export function LorePlateModal({
  payload,
  onClose
}: {
  payload: LorePlatePayload
  onClose: () => void
}) {
  useEscapeLayer(true, onClose)
  const [customImage, setCustomImage] = useState<string | null>(null)
  const shownImage = customImage ?? payload.image ?? null

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-50 flex flex-col overflow-hidden bg-bg font-ui text-ink"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      {/* AMBIENT BACKDROP ECHOING THE ARTIFACT / HANDOUT IMAGE */}
      <StageBackdrop
        backdropImage={null}
        ambientImage={shownImage && !shownImage.startsWith('data:') ? shownImage : null}
        dayPhase="dusk"
        darken="deep"
      />

      {/* FLOATING TOP BAR */}
      <header className="relative z-20 flex shrink-0 items-center justify-between gap-4 px-7 pt-5 pb-3 select-none">
        <div className="flex min-w-0 items-baseline gap-3">
          <BookOpen className="h-5 w-5 shrink-0 text-accent drop-shadow" />
          <div className="min-w-0">
            <h1 className="truncate font-display text-[28px] font-bold leading-tight text-ink drop-shadow">
              {payload.title}
            </h1>
            {payload.subtitle && (
              <span className="font-display text-[12px] italic text-accent/90">{payload.subtitle}</span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={(e) =>
              openArtMenu(e, {
                title: `${payload.title} Illustration`,
                currentImage: shownImage && !shownImage.startsWith('data:') ? shownImage : null,
                prompt: `Richly illustrated fantasy RPG codex plate / artifact artwork for "${payload.title}"${payload.subtitle ? ` (${payload.subtitle})` : ''}, dramatic candlelit parchment and oil-painted detail, no text`,
                onPicked: (assetId) => setCustomImage(assetId)
              })
            }
            title="Generate or pick an illustration for this lore plate"
            className="shell-slate inline-flex h-8 items-center gap-1.5 px-3 text-[11px] font-semibold text-dim hover:text-accent cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            <span className="hidden sm:inline">Illustrate</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close [Esc]"
            className="shell-slate inline-flex h-8 items-center gap-1.5 px-3.5 text-[11px] font-semibold text-ink hover:text-accent cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Close</span>
          </button>
        </div>
      </header>

      {/* MAIN ILLUSTRATED FOLIO SPREAD */}
      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1160px] flex-1 flex-col gap-6 overflow-hidden px-7 pb-7 pt-2 lg:flex-row">
        {shownImage && (
          <div className="flex shrink-0 items-center justify-center lg:w-[44%]">
            <div className="relative max-h-[68vh] w-full overflow-hidden shadow-[0_24px_60px_color-mix(in_srgb,var(--color-shade)_92%,transparent)]">
              {shownImage.startsWith('data:') ? (
                <img src={shownImage} alt={payload.title} className="max-h-[68vh] w-full object-contain" />
              ) : (
                <AssetMedia id={shownImage} className="max-h-[68vh] w-full object-cover" />
              )}
            </div>
          </div>
        )}

        <article
          style={{ '--c': 'var(--color-accent)' } as CSSProperties}
          className="shell-slate flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-7 shadow-[0_20px_54px_color-mix(in_srgb,var(--color-shade)_88%,transparent)] select-text"
        >
          <div className="mx-auto w-full max-w-[64ch] font-body text-[15.5px] leading-[1.82] text-ink/95">
            <Markdown text={payload.markdown || 'The page lies faint and weathered.'} />
          </div>
        </article>
      </div>
    </div>
  )
}
