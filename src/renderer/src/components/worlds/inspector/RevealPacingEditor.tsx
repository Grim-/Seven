import { Play, RotateCcw } from 'lucide-react'
import { STAGE_REVEAL_MODES, stageRevealMode, type StageTextReveal } from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { NumCell, StyleGroup, StyleRow, styleChipCls } from './styleControls'

/** Reveal and pacing settings one scope (a line or a whole scene) can hold. */
export interface RevealPacingValue {
  reveal?: StageTextReveal
  autoAdvanceMs?: number
  pauseBeforeMs?: number
  interruptAtPct?: number
}

const SPEED_LABEL: Record<'char' | 'word' | 'whole', string> = {
  char: 'ms / letter',
  word: 'ms / word',
  whole: 'Fade ms'
}

function ResetChip({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 text-[10px] font-semibold text-dim hover:text-accent cursor-pointer"
    >
      <RotateCcw className="h-2.5 w-2.5" /> {label}
    </button>
  )
}

/**
 * Text reveal cadence, speed, punctuation pauses and auto-advance for a scene or a line; with `lineControls` it also
 * edits the line's dramatic pause and cut-in. When `inherited` is given, unset values follow it and say so.
 */
export function RevealPacingEditor({
  value,
  onPatch,
  inherited,
  inheritLabel = 'Scene',
  lineControls = false,
  onPreview
}: {
  value: RevealPacingValue
  onPatch: (patch: RevealPacingValue) => void
  inherited?: { reveal: StageTextReveal; autoAdvanceMs: number }
  inheritLabel?: string
  lineControls?: boolean
  onPreview?: () => void
}) {
  const effective = value.reveal ?? inherited?.reveal ?? { mode: 'instant' as const }
  const def = stageRevealMode(effective.mode)
  const following = Boolean(inherited) && !value.reveal
  const setReveal = (next: Partial<StageTextReveal>) => onPatch({ reveal: { ...effective, ...next } })
  const autoMs = value.autoAdvanceMs ?? inherited?.autoAdvanceMs ?? 0
  const autoFollowing = Boolean(inherited) && value.autoAdvanceMs === undefined

  return (
    <div className="flex flex-col gap-2.5">
      <StyleGroup
        title="Text Reveal"
        actions={
          <div className="flex items-center gap-2">
            {onPreview && (
              <button
                type="button"
                onClick={onPreview}
                title="Play this line's reveal on the stage"
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-dim hover:text-accent cursor-pointer"
              >
                <Play className="h-2.5 w-2.5" /> Preview
              </button>
            )}
            {inherited && value.reveal && <ResetChip label={`Use ${inheritLabel}`} onClick={() => onPatch({ reveal: undefined })} />}
          </div>
        }
      >
        <div className="flex flex-wrap gap-1">
          {STAGE_REVEAL_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              title={m.tip}
              onClick={() => onPatch({ reveal: { mode: m.id } })}
              className={cn(styleChipCls(effective.mode === m.id), following && effective.mode === m.id && 'border-dashed opacity-80')}
            >
              {m.label}
            </button>
          ))}
        </div>
        {following && <span className="text-[10px] text-faint">Following the {inheritLabel.toLowerCase()} ({def.label}).</span>}
        {def.unit !== 'none' && (
          <div className="grid grid-cols-2 gap-2">
            <NumCell
              label={SPEED_LABEL[def.unit]}
              value={effective.speedMs ?? def.defaultSpeedMs}
              min={def.minSpeedMs}
              max={def.maxSpeedMs}
              defaultValue={def.defaultSpeedMs}
              onChange={(speedMs) => setReveal({ speedMs })}
            />
            {def.unit !== 'whole' && (
              <NumCell
                label="Pause at . ! ? ms"
                value={effective.punctuationPauseMs ?? 0}
                min={0}
                max={2000}
                step={10}
                defaultValue={0}
                onChange={(punctuationPauseMs) => setReveal({ punctuationPauseMs })}
              />
            )}
          </div>
        )}
      </StyleGroup>

      <StyleGroup
        title="Pacing"
        actions={
          inherited && value.autoAdvanceMs !== undefined ? (
            <ResetChip label={`Use ${inheritLabel}`} onClick={() => onPatch({ autoAdvanceMs: undefined })} />
          ) : undefined
        }
      >
        <div className="grid grid-cols-[4.5rem_1fr] gap-x-1.5 gap-y-1.5">
          <StyleRow label="Advance">
            <button type="button" onClick={() => onPatch({ autoAdvanceMs: 0 })} className={cn(styleChipCls(autoMs === 0), autoFollowing && 'border-dashed')}>
              On Click
            </button>
            {[1000, 2000, 4000].map((ms) => (
              <button
                key={ms}
                type="button"
                onClick={() => onPatch({ autoAdvanceMs: ms })}
                className={cn(styleChipCls(autoMs === ms), autoFollowing && 'border-dashed')}
              >
                {ms / 1000}s
              </button>
            ))}
          </StyleRow>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <NumCell
            label="Auto-advance ms"
            value={autoMs}
            min={0}
            max={60000}
            step={100}
            defaultValue={0}
            onChange={(autoAdvanceMs) => onPatch({ autoAdvanceMs })}
          />
          {lineControls && (
            <NumCell
              label="Pause before ms"
              value={value.pauseBeforeMs ?? 0}
              min={0}
              max={10000}
              step={50}
              defaultValue={0}
              onChange={(pauseBeforeMs) => onPatch({ pauseBeforeMs: pauseBeforeMs || undefined })}
            />
          )}
        </div>
        {lineControls && (
          <div className="grid grid-cols-[4.5rem_1fr] gap-x-1.5 gap-y-1.5">
            <StyleRow label="Cut-in">
              <button type="button" onClick={() => onPatch({ interruptAtPct: undefined })} className={styleChipCls(!value.interruptAtPct)}>
                Off
              </button>
              {[40, 60, 80].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  title={`The next line cuts this one off at ${pct}% of its text`}
                  onClick={() => onPatch({ interruptAtPct: pct })}
                  className={styleChipCls(value.interruptAtPct === pct)}
                >
                  {pct}%
                </button>
              ))}
              {value.interruptAtPct !== undefined && ![40, 60, 80].includes(value.interruptAtPct) && (
                <span className={styleChipCls(true)}>{value.interruptAtPct}%</span>
              )}
            </StyleRow>
          </div>
        )}
      </StyleGroup>
    </div>
  )
}
