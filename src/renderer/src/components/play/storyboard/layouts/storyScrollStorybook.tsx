import { useEffect, useRef } from 'react'
import { VisualEffectsLayer } from '../../../backdrop/VisualEffectsLayer'
import { AssetMedia } from '../../../pictures/AssetMedia'
import { Markdown } from '../../../chat/Markdown'
import { StageBackdrop } from '../../stageVisuals'
import { registerStageLayout } from '../layouts'
import { ChoiceRow } from './ChoiceRow'
import { OwnWordsRow } from './OwnWordsRow'
import { useStoryScroll, type StoryScrollViewProps } from './useStoryScroll'

/**
 * Single-page storybook: the page's own framing art holds the prose, the illustration sits inside it,
 * and each option is a line in the book rather than a button on a panel.
 */
function StoryScrollStorybook(props: StoryScrollViewProps) {
  const { node, dayPhase = 'day', activeMoodScope = null, activeWeather = null, onImprovise, onClose } = props
  const { busy, rollBanner, outcomeNote, pendingPort, visibleChoices, handleChoice, commitPending } =
    useStoryScroll(props)
  const framed = Boolean(node.data.frameImage)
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
    <div ref={shellRef} className="relative flex h-full w-full items-center justify-center overflow-hidden bg-bg p-5 md:p-10 select-none">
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

      <div className="relative z-10 flex h-full max-h-[720px] w-full max-w-[760px] items-center justify-center">
        {framed && (
          <AssetMedia
            id={node.data.frameImage!}
            className="pointer-events-none absolute inset-0 z-0 h-full w-full object-fill"
          />
        )}

        <div
          className={
            framed
              ? 'relative z-10 flex h-full w-full flex-col gap-3 overflow-y-auto p-[12%]'
              : 'shell-slate relative z-10 flex h-full w-full flex-col gap-3 overflow-y-auto border-t-2 border-t-accent p-8 shadow-2xl'
          }
        >
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex flex-col">
              {node.data.subtitle && (
                <span className="font-label text-[10px] font-bold caps-8 text-accent">{node.data.subtitle}</span>
              )}
              <h1 className="font-display text-[22px] font-bold leading-tight text-ink">{node.title}</h1>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
              >
                Skip
              </button>
            )}
          </div>

          {node.data.image && !framed && (
            <AssetMedia id={node.data.image} className="h-40 w-full shrink-0 object-cover" />
          )}

          <div className="font-serif text-[15px] leading-relaxed text-ink/92 first-letter:float-left first-letter:mr-1.5 first-letter:font-display first-letter:text-[40px] first-letter:leading-[0.85] first-letter:text-accent">
            <Markdown text={node.data.text || 'The page awaits your decision.'} />
          </div>

          {rollBanner && (
            <p
              className={`font-data text-[11.5px] ${rollBanner.passed ? 'text-ok' : 'text-alert'}`}
            >
              {rollBanner.label} · rolled {rollBanner.total} vs DC {rollBanner.dc} —{' '}
              {rollBanner.passed ? 'success' : 'failed'}
            </p>
          )}

          {outcomeNote && (
            <div className="font-serif text-[14px] italic leading-relaxed text-ink/90">
              <Markdown text={outcomeNote} />
            </div>
          )}

          <div className="mt-auto flex flex-col pt-3">
            {pendingPort ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void commitPending()}
                className="self-end font-display text-[13px] font-bold text-accent hover:text-ink cursor-pointer"
              >
                Turn the page →
              </button>
            ) : visibleChoices.length > 0 ? (
              <>
                {visibleChoices.map((choice, idx) => (
                  <ChoiceRow
                    key={choice.id}
                    choice={choice}
                    index={idx}
                    disabled={busy}
                    tone="page"
                    onPick={() => void handleChoice(choice)}
                  />
                ))}
                {node.data.allowDmImprov !== false && onImprovise && (
                  <OwnWordsRow
                    tone="page"
                    disabled={busy}
                    label="Something else…"
                    placeholder={node.data.promptPlaceholder || 'Describe what you do instead…'}
                    onSend={onImprovise}
                  />
                )}
              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void props.onPickPort('next')}
                className="self-end font-display text-[13px] font-bold text-accent hover:text-ink cursor-pointer"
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

registerStageLayout(
  {
    kind: 'story_scroll',
    id: 'storybook',
    label: 'Storybook Page',
    description: 'One framed page: its own border art, drop-cap prose and options written into the page.'
  },
  StoryScrollStorybook
)
