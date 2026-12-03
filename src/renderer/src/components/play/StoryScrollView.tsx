import { useState } from 'react'
import { CheckCircle2, Dices, ImagePlus, Sparkles, XCircle } from 'lucide-react'
import { Inventory, Equipment } from '@shared/game/components'
import { GameEntity, type Catalog, type EntityRecord } from '@shared/game/core'
import type { StoryNode, StoryScrollChoice } from '@shared/game/storyboards'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { cn } from '../../lib/cn'
import { AssetMedia } from '../pictures/AssetMedia'
import { Markdown } from '../chat/Markdown'
import { MoodGlow } from '../shell/MoodGlow'
import { StageBackdrop, openArtMenu, type StageDayPhase } from './stageVisuals'
import { zoneMoodLight } from './hud/RegionBanner'

export interface StoryScrollRollFeedback {
  choiceLabel: string
  passed: boolean
  total: number
  roll: number
  bonus: number
  label: string
  dc: number
}

interface StoryScrollViewProps {
  world: string
  node: StoryNode
  flags: Record<string, string | number | boolean>
  playerSheet: string | null
  playerGame: EntityRecord | null
  catalog: Catalog | null
  dayPhase?: StageDayPhase
  onPickPort: (portId: string, choice?: StoryScrollChoice, roll?: StoryScrollRollFeedback) => Promise<void>
  onImprovise?: (contextText: string) => void
  onUpdateImage?: (assetId: string) => void
  onClose?: () => void
}

function actorHasComponentType(
  game: EntityRecord | null,
  catalog: Catalog | null,
  compType: string
): boolean {
  if (!compType) return true
  if (!game) return false
  if (game.comps.some((c) => c.type === compType)) return true
  if (!catalog) return false
  const ent = GameEntity.fromRecord(game, catalog)
  const bag = ent.comp(Inventory)?.items ?? []
  const worn = ent.comp(Equipment)?.comps ?? []
  return [...bag, ...worn].some((item) => item.comps.some((c) => c.type === compType))
}

/**
 * *Pathfinder: Wrath of the Righteous*–inspired Illustrated Story Scroll (Book Event).
 * Split illustrated folio stage: full-bleed painting on the left, sculpted story scroll
 * with live skill/attribute checks, component-gated choices, and optional DM improvisation on the right.
 */
export function StoryScrollView({
  world,
  node,
  flags,
  playerSheet,
  playerGame,
  catalog,
  dayPhase = 'day',
  onPickPort,
  onImprovise,
  onUpdateImage,
  onClose
}: StoryScrollViewProps) {
  const [busy, setBusy] = useState(false)
  const [rollBanner, setRollBanner] = useState<StoryScrollRollFeedback | null>(null)
  const [outcomeNote, setOutcomeNote] = useState<string | null>(null)
  const [pendingPort, setPendingPort] = useState<{ portId: string; choice?: StoryScrollChoice; roll?: StoryScrollRollFeedback } | null>(null)

  const moodLight = zoneMoodLight(node.data.moodPreset, 0.35)
  const rawChoices = node.data.choices ?? []
  const visibleChoices = rawChoices.filter((c) => {
    if (c.requireFlag && !flags[c.requireFlag]) return false
    if (c.requireComponent && !actorHasComponentType(playerGame, catalog, c.requireComponent)) return false
    return true
  })

  const handleChoice = async (choice: StoryScrollChoice) => {
    if (busy) return
    setBusy(true)
    try {
      if (choice.checkId && (choice.dc ?? 0) > 0 && playerSheet) {
        const res = await engine('storyboards.rollCheck', {
          world,
          actorSheet: playerSheet,
          checkId: choice.checkId,
          dc: choice.dc!
        })
        const fb: StoryScrollRollFeedback = { choiceLabel: choice.label, ...res }
        setRollBanner(fb)
        const portId = `choice:${choice.id}:${res.passed ? 'pass' : 'fail'}`
        if (choice.outcomeText && res.passed) {
          setOutcomeNote(choice.outcomeText)
          setPendingPort({ portId, choice, roll: fb })
        } else {
          setPendingPort({ portId, choice, roll: fb })
        }
        return
      }

      const portId = `choice:${choice.id}`
      if (choice.outcomeText) {
        setOutcomeNote(choice.outcomeText)
        setPendingPort({ portId, choice })
      } else {
        await onPickPort(portId, choice)
      }
    } catch (err) {
      failed('Could not resolve choice')(err)
    } finally {
      setBusy(false)
    }
  }

  const commitPending = async () => {
    if (!pendingPort || busy) return
    setBusy(true)
    try {
      const p = pendingPort
      setPendingPort(null)
      setRollBanner(null)
      setOutcomeNote(null)
      await onPickPort(p.portId, p.choice, p.roll)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-bg p-5 md:p-8 select-none">
      {/* Ambient full-viewport backdrop echo */}
      <StageBackdrop backdropImage={node.data.image ?? null} dayPhase={dayPhase} darken="deep" blurBackdrop />
      {moodLight && (
        <div className="pointer-events-none absolute inset-0 z-[1] overflow-hidden">
          <MoodGlow light={moodLight} />
        </div>
      )}

      {/* Split Illustrated Folio Book */}
      <div className="shell-slate relative z-10 grid h-full max-h-[680px] w-full max-w-[1100px] grid-cols-1 overflow-hidden border-t-2 border-t-accent shadow-2xl md:grid-cols-[1.08fr_1fr]">
        {/* LEFT FOLIO: Full-Bleed Scene Illustration */}
        <div className="relative hidden min-h-[260px] overflow-hidden border-r border-line/35 md:block">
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
        <div className="flex min-h-0 flex-col justify-between p-6 md:p-8">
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
                {outcomeNote}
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
                  <button
                    key={choice.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleChoice(choice)}
                    className="shell-slate group flex items-center justify-between gap-3 border-l-2 border-l-accent/75 px-4 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-l-accent cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="font-data text-[11px] font-bold text-accent/80">{idx + 1}.</span>
                      <span className="font-serif text-[14px] font-medium text-ink group-hover:text-accent">
                        {choice.label}
                      </span>
                    </span>
                    {choice.checkId && (choice.dc ?? 0) > 0 && (
                      <span className="inline-flex shrink-0 items-center gap-1 font-data text-[10.5px] font-bold text-secondary-ink">
                        <Dices className="h-3.5 w-3.5" />
                        {choice.checkId} DC {choice.dc}
                      </span>
                    )}
                  </button>
                ))}

                {node.data.allowDmImprov !== false && onImprovise && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onImprovise(`[Story Scroll: ${node.title}]\n${node.data.text || ''}\nThe player chooses to improvise a custom approach.`)
                    }
                    className="shell-slate flex items-center gap-2 border-l-2 border-l-dim px-4 py-2 text-left font-serif text-[13px] italic text-dim transition-colors hover:border-l-accent hover:text-ink cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-accent" />
                    Something else — tell the DM what you attempt…
                  </button>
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
