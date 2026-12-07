import { useEffect, useRef } from 'react'
import { CheckCircle2, ImagePlus, Sparkles, XCircle } from 'lucide-react'
import { cn } from '../../lib/cn'
import { VisualEffectsLayer } from '../backdrop/VisualEffectsLayer'
import { AssetMedia } from '../pictures/AssetMedia'
import { Markdown } from '../chat/Markdown'
import { StageBackdrop, openArtMenu } from './stageVisuals'
import { ChoiceRow } from './storyboard/layouts/ChoiceRow'
import { OwnWordsRow } from './storyboard/layouts/OwnWordsRow'
import { useStoryScroll, type StoryScrollViewProps } from './storyboard/layouts/useStoryScroll'

export type { StoryScrollRollFeedback, StoryScrollViewProps } from './storyboard/layouts/useStoryScroll'

/**
 * *Pathfinder: Wrath of the Righteous*–inspired Illustrated Story Scroll (Book Event).
 * Split illustrated folio stage: full-bleed painting on the left, sculpted story scroll
 * with live skill/attribute checks, component-gated choices, and optional DM improvisation on the right.
 */
export function StoryScrollView(props: StoryScrollViewProps) {
  const { node, dayPhase = 'day', activeMoodScope = null, activeWeather = null, onImprovise, onUpdateImage, onClose, onPickPort } = props
  const { busy, rollBanner, outcomeNote, pendingPort, visibleChoices, handleChoice, commitPending } =
    useStoryScroll(props)
  const shellRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      if (busy) return
      if (pendingPort && (e.code === 'Space' || e.key === 'Enter')) {
        e.preventDefault()
        void commitPending()
        return
      }
      if (!pendingPort) {
        const n = Number(e.key)
        if (Number.isInteger(n) && n >= 1 && n <= visibleChoices.length) {
          e.preventDefault()
          void handleChoice(visibleChoices[n - 1])
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, pendingPort, visibleChoices, handleChoice, commitPending])

  return (
    <div ref={shellRef} className="relative flex h-full w-full items-center justify-center overflow-hidden bg-bg p-5 md:p-8 select-none">
      {/* Ambient full-viewport backdrop echo */}
      <StageBackdrop
        backdropImage={node.data.image ?? null}
        dayPhase={dayPhase}
        darken="deep"
        blurBackdrop
        camera={node.data.camera ?? null}
        cameraMove={node.data.cameraMove}
      />
      {node.data.overlayImage && (
        <AssetMedia
          id={node.data.overlayImage}
          className="pointer-events-none absolute inset-0 z-[3] h-full w-full object-cover"
        />
      )}
      <VisualEffectsLayer
        effects={node.data.effects}
        weather={node.data.weather ?? activeWeather}
        moodPreset={node.data.moodPreset ?? activeMoodScope?.preset}
        moodStrength={node.data.moodStrength ?? activeMoodScope?.strength ?? 0.35}
        letterbox={Boolean(node.data.letterbox)}
        lightingZ="z-[1]"
        atmosphereZ="z-[15]"
        impactZ="z-[65]"
        targetRef={shellRef}
        triggerKey={node.id}
        busScope="storyboard"
      />

      {/* Split Illustrated Folio Book */}
      <div
        className={cn(
          'shell-slate relative z-10 grid h-full max-h-[680px] w-full max-w-[1100px] grid-cols-1 overflow-hidden shadow-2xl md:grid-cols-[1.08fr_1fr]',
          node.data.frameImage ? 'p-[3%]' : 'border-t-2 border-t-accent'
        )}
      >
        {node.data.frameImage && (
          <AssetMedia
            id={node.data.frameImage}
            className="pointer-events-none absolute inset-0 z-0 h-full w-full object-fill"
          />
        )}
        {/* LEFT FOLIO: Full-Bleed Scene Illustration */}
        <div className="relative z-10 hidden min-h-[260px] overflow-hidden border-r border-line/35 md:block">
          {node.data.image ? (
            <AssetMedia id={node.data.image} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 tone-well-80 p-8 text-center">
              <Sparkles className="h-9 w-9 text-accent/55" />
              <span className="font-display text-[15px] font-bold text-ink/80">{node.title}</span>
              <span className="max-w-xs font-serif text-[12.5px] italic text-dim">
                Illustrate this Story Scroll page to anchor the scene visually.
              </span>
            </div>
          )}

          {/* Soft vignette feathering into the scroll */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(to right, transparent 62%, color-mix(in srgb, var(--color-panel) 92%, transparent) 100%)'
            }}
          />

          {onUpdateImage && (
            <button
              type="button"
              onClick={(e) =>
                openArtMenu(e, {
                  title: `${node.title} · Illustration`,
                  prompt: `Illustrated fantasy RPG storybook painting: ${node.title}. ${node.data.text || ''}`.trim(),
                  currentImage: node.data.image ?? null,
                  onPicked: (assetId) => onUpdateImage(assetId ?? '')
                })
              }
              className="shell-slate absolute left-3 top-3 flex h-8 items-center gap-1.5 px-2.5 text-[11px] font-semibold text-dim hover:text-accent cursor-pointer"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              Illustrate
            </button>
          )}
        </div>

        {/* RIGHT FOLIO: Sculpted Story Scroll & Branching Choices */}
        <div className="relative z-10 flex min-h-0 flex-col justify-between p-6 md:p-8">
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
            {/* Scroll Heading */}
            <div className="flex items-start justify-between gap-3 border-b border-line/35 pb-3">
              <div className="flex flex-col gap-0.5">
                {node.data.subtitle && (
                  <span className="font-label text-[10px] font-bold caps-8 text-accent">
                    {node.data.subtitle}
                  </span>
                )}
                <h1 className="font-display text-[23px] font-bold leading-tight text-ink">
                  {node.title}
                </h1>
              </div>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
                >
                  Skip
                </button>
              )}
            </div>

            {/* Illustrated Scroll Prose */}
            <div className="font-serif text-[15px] leading-relaxed text-ink/92">
              <Markdown text={node.data.text || 'The page awaits your decision.'} />
            </div>

            {/* Live Skill Check Result Plaque */}
            {rollBanner && (
              <div
                className={cn(
                  'flex items-center justify-between gap-3 border-l-2 px-3.5 py-2.5',
                  rollBanner.passed
                    ? 'border-l-ok bg-ok/10 text-ok'
                    : 'border-l-alert bg-alert/10 text-alert'
                )}
              >
                <div className="flex items-center gap-2">
                  {rollBanner.passed ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}
                  <div className="flex flex-col">
                    <span className="font-display text-[12.5px] font-bold">
                      {rollBanner.label} · {rollBanner.passed ? 'Success' : 'Failed'}
                    </span>
                    <span className="font-data text-[11px] text-ink/80">
                      Rolled {rollBanner.total} ({rollBanner.roll}{rollBanner.bonus >= 0 ? `+${rollBanner.bonus}` : rollBanner.bonus}) vs DC {rollBanner.dc}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {outcomeNote && (
              <div className="border-l-2 border-l-accent/70 bg-accent/8 px-3.5 py-2.5 font-serif text-[14px] italic leading-relaxed text-ink/90">
                <Markdown text={outcomeNote} />
              </div>
            )}
          </div>

          {/* Choice List / Continue */}
          <div className="mt-4 flex flex-col gap-2 border-t border-line/35 pt-4">
            {pendingPort ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void commitPending()}
                className="shell-slate flex h-10 items-center justify-center border-l-2 border-l-accent px-4 font-display text-[13px] font-bold text-ink hover:text-accent cursor-pointer"
              >
                Turn Page →
              </button>
            ) : visibleChoices.length > 0 ? (
              <>
                {visibleChoices.map((choice, idx) => (
                  <ChoiceRow
                    key={choice.id}
                    choice={choice}
                    index={idx}
                    disabled={busy}
                    onPick={() => void handleChoice(choice)}
                  />
                ))}

                {node.data.allowDmImprov !== false && onImprovise && (
                  <OwnWordsRow
                    disabled={busy}
                    placeholder={node.data.promptPlaceholder || 'Describe what you do instead…'}
                    onSend={onImprovise}
                  />
                )}
              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onPickPort('next')}
                className="shell-slate flex h-10 items-center justify-center border-l-2 border-l-accent px-4 font-display text-[13px] font-bold text-ink hover:text-accent cursor-pointer"
              >
                Continue →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
