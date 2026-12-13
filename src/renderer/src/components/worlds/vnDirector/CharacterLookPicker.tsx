import { useMemo } from 'react'
import { FlipHorizontal2, FlipVertical2, RotateCcw, Timer } from 'lucide-react'
import { isDynamicActorRef, STAGE_EXPRESSION_DEFAULT, STAGE_MOTION_SHEET } from '@shared/game/storyboards'
import { POSE_OPTIONS } from '@shared/moods'
import { cn } from '../../../lib/cn'
import { useSheetCharacter, useSheetVisuals } from '../../data/sheet/useSheetVisuals'
import { MOTION_SETTING } from '@shared/avatars/lookSettings'
import { asNumber } from '../../avatars/posedValues'
import { Slider } from '../../ui'

/** A change to a stage character's look; an `expression` key that is present but `undefined` means Hold. */
export interface CharacterLookPatch {
  expression?: string
  flipX?: boolean
  flipY?: boolean
  /** Avatar Motion; a `motion` key that is present but `undefined` goes back to the sheet's own Motion. */
  motion?: number
  /** The chosen expression has its own sheet picture, so a per-line portrait override should give way to it. */
  clearImage?: boolean
  /** The look lasts for this line only; the character then goes back to their earlier look. */
  once?: boolean
}

/** The picker's callbacks as one look patch, for callers that apply looks in one place. */
export function lookPickerHandlers(onLook: (patch: CharacterLookPatch) => void) {
  return {
    onExpression: (key: string | undefined, hasMedia: boolean) => onLook({ expression: key, ...(hasMedia ? { clearImage: true } : {}) }),
    onFlip: (p: { flipX?: boolean; flipY?: boolean }) => onLook(p),
    onMotion: (motion: number | undefined) => onLook({ motion }),
    onReset: () => onLook(LOOK_RESET),
    onOnce: (once: boolean) => onLook({ once })
  }
}

/** Everything back to the character sheet's own look from this line on. */
export const LOOK_RESET: Readonly<Required<Pick<CharacterLookPatch, 'expression' | 'flipX' | 'flipY' | 'motion'>>> = {
  expression: STAGE_EXPRESSION_DEFAULT,
  flipX: false,
  flipY: false,
  motion: STAGE_MOTION_SHEET
}

export interface ExpressionState {
  key: string
  label: string
  hasMedia: boolean
  assetId?: string
}

/** Every mood, activity and reaction pose, then the sheet's own custom expressions, marking those with their own picture. */
export function useExpressionStates(sheetId: string | null | undefined): ExpressionState[] {
  const visuals = useSheetVisuals(sheetId && !isDynamicActorRef(sheetId) ? sheetId : null)
  return useMemo(() => {
    const map = visuals?.expressions ?? {}
    const list: ExpressionState[] = POSE_OPTIONS.map((p) => ({
      key: p.value,
      label: p.label,
      hasMedia: Boolean(map[p.value]?.assetId),
      assetId: map[p.value]?.assetId
    }))
    const seen = new Set(list.map((x) => x.key))
    for (const [k, v] of Object.entries(map)) {
      if (seen.has(k) || k === STAGE_EXPRESSION_DEFAULT) continue
      seen.add(k)
      list.push({ key: k, label: k.replace(/[_-]+/g, ' '), hasMedia: Boolean(v.assetId), assetId: v.assetId })
    }
    return list
  }, [visuals])
}

const chip = (active: boolean) =>
  cn(
    'inline-flex h-5 items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold capitalize cursor-pointer',
    active ? 'border-accent bg-accent/18 text-accent' : 'border-line/45 tone-well-60 text-dim hover:border-accent hover:text-ink'
  )

/**
 * A stage character's look on one line: Hold (keep the earlier expression), Default, every mood / pose / sheet
 * expression, and Flip X / Flip Y. Used by the line dock, the quick bar above stage characters and stage-direction
 * chips, so every place a character's look is set offers the same choices.
 */
export function CharacterLookPicker({
  sheetId,
  expression,
  flipX,
  flipY,
  held,
  label = 'Mood / Expression',
  motion,
  onExpression,
  onFlip,
  onMotion,
  ownMotion,
  onReset,
  once,
  onOnce
}: {
  sheetId: string | null | undefined
  expression?: string
  flipX?: boolean
  flipY?: boolean
  /** The expression carried from earlier lines, shown on Hold. */
  held?: string | null
  label?: string
  /** `undefined` holds the earlier expression; `hasMedia` says the sheet has its own picture for it. */
  onExpression: (key: string | undefined, hasMedia: boolean) => void
  onFlip: (patch: { flipX?: boolean; flipY?: boolean }) => void
  /** The Motion the story gives this character here (own or held); unset uses the sheet's own. */
  motion?: number
  /** Set Motion from this line on; `undefined` goes back to the sheet's own. */
  onMotion?: (motion: number | undefined) => void
  /** The Motion this line itself sets (unset = held); marks Hold / Sheet. */
  ownMotion?: number
  /** Clear mood, flips and Motion back to the sheet's own from this line on. */
  onReset?: () => void
  /** This line's look lasts for this line only. */
  once?: boolean
  onOnce?: (once: boolean) => void
}) {
  const states = useExpressionStates(sheetId)
  const sheet = useSheetCharacter(sheetId && !isDynamicActorRef(sheetId) ? sheetId : null)
  const sheetMotion = asNumber(sheet?.avatarLook?.settings?.motion ?? MOTION_SETTING.default)
  const shownMotion = motion === undefined || motion === STAGE_MOTION_SHEET ? sheetMotion : motion
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-1">
        <span className="font-label text-[8.5px] font-bold caps-8 text-dim">{label}</span>
        <div className="flex items-center gap-0.5">
          {onOnce && (
            <button
              type="button"
              title="This mood, flips and Motion last for this line only; the character goes back to their earlier look on the next line"
              onClick={() => onOnce(!once)}
              className={chip(Boolean(once))}
            >
              <Timer className="h-2.5 w-2.5" />
              <span>This line only</span>
            </button>
          )}
          {onReset && (
            <button type="button" title="Clear mood, flips and Motion back to the character sheet's own from this line on" onClick={onReset} className={chip(false)}>
              <RotateCcw className="h-2.5 w-2.5" />
              <span>Reset</span>
            </button>
          )}
          <button type="button" title="Mirror horizontally" onClick={() => onFlip({ flipX: !flipX })} className={chip(Boolean(flipX))}>
            <FlipHorizontal2 className="h-2.5 w-2.5" />
            <span>Flip X</span>
          </button>
          <button type="button" title="Flip vertically" onClick={() => onFlip({ flipY: !flipY })} className={chip(Boolean(flipY))}>
            <FlipVertical2 className="h-2.5 w-2.5" />
            <span>Flip Y</span>
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          title={held ? `Keep the expression from earlier lines (${held})` : 'Keep whatever expression the character already has'}
          onClick={() => onExpression(undefined, false)}
          className={cn(chip(!expression), 'border-dashed')}
        >
          Hold
          {held && <span className="font-normal italic opacity-80">{held}</span>}
        </button>
        <button
          type="button"
          title="Go back to the character sheet's default look from this line on"
          onClick={() => onExpression(STAGE_EXPRESSION_DEFAULT, false)}
          className={chip(expression === STAGE_EXPRESSION_DEFAULT)}
        >
          Default
        </button>
        {states.map((st) => {
          const active = expression === st.key
          return (
            <button
              key={st.key}
              type="button"
              title={st.hasMedia ? `Use "${st.label}" picture from the Character Sheet` : `Set mood "${st.label}"`}
              onClick={() => onExpression(active ? undefined : st.key, st.hasMedia)}
              className={cn(chip(active), !active && st.hasMedia && 'border-tint-cyan/55 bg-tint-cyan/10 text-ink')}
            >
              {st.hasMedia && <span className="h-1.5 w-1.5 rounded-full bg-tint-cyan" />}
              <span>{st.label}</span>
            </button>
          )
        })}
      </div>
      {onMotion && (
        <div className="flex items-center gap-1.5">
          <span className="w-12 shrink-0 font-label text-[8.5px] font-bold caps-8 text-dim">Motion</span>
          <span className="min-w-0 flex-1">
            <Slider
              value={shownMotion}
              min={MOTION_SETTING.min ?? 0}
              max={MOTION_SETTING.max ?? 2}
              step={MOTION_SETTING.step ?? 0.1}
              onChange={(v) => onMotion(v)}
            />
          </span>
          <span className="w-7 shrink-0 text-right font-data text-[9.5px] text-ink">{shownMotion.toFixed(1)}</span>
          <button
            type="button"
            title="Keep the Motion from earlier lines"
            onClick={() => onMotion(undefined)}
            className={cn(chip(ownMotion === undefined), 'border-dashed')}
          >
            Hold
          </button>
          <button
            type="button"
            title="Back to the character sheet's own Motion from this line on"
            onClick={() => onMotion(STAGE_MOTION_SHEET)}
            className={chip(ownMotion === STAGE_MOTION_SHEET)}
          >
            Sheet
          </button>
        </div>
      )}
    </div>
  )
}
