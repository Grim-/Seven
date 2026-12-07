import { useCallback, useEffect, useState } from 'react'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { OwnWordsRow } from '../../layouts/OwnWordsRow'
import { registerStoryNode } from '../../registry'
import { StageShell } from '../../StageShell'
import { useStagePropHandler } from '../../StagePropsLayer'
import type { StageProps } from '../../types'

function PlayerInputStage(stageProps: StageProps) {
  const { node, engine: vm, mergedFlags, dayPhase, activeMoodScope, activeWeather } = stageProps
  const onInteractProp = useStagePropHandler(stageProps)
  const min = node.data.min ?? 1
  const max = node.data.max ?? 10
  const [inputText, setInputText] = useState('')
  const [sliderVal, setSliderVal] = useState(() => Math.round((min + max) / 2))

  const title = interpolateStoryVars(node.title, mergedFlags)
  const prompt = interpolateStoryVars(node.data.text ?? '', mergedFlags)
  const inputMode = node.data.inputMode ?? 'choices'
  const varName = node.data.varName?.trim() || 'player_choice'

  const commit = useCallback(
    (val: string | number) => {
      vm.setFlagValue(varName, val)
      vm.recordBeat(`**${title}:** ${String(val)}`)
      vm.advanceFromStage(node, 'next')
    },
    [vm, varName, title, node]
  )

  const choices = node.data.choiceOptions ?? []
  useEffect(() => {
    if (inputMode !== 'choices' || !choices.length) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      const n = Number(e.key)
      if (Number.isInteger(n) && n >= 1 && n <= choices.length) {
        e.preventDefault()
        commit(interpolateStoryVars(choices[n - 1], mergedFlags))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [inputMode, choices, mergedFlags, commit])

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      activeWeather={activeWeather}
      flags={mergedFlags}
      onInteractProp={onInteractProp}
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-bg p-6 select-none"
    >
      <div className="shell-slate relative z-10 flex w-full max-w-xl flex-col gap-4 border-t-2 border-t-accent p-7 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1">
            <h2 className="font-display text-[22px] font-bold text-ink">{title}</h2>
            {prompt && <p className="font-serif text-[14.5px] leading-relaxed text-dim">{prompt}</p>}
          </div>
          <button type="button" onClick={vm.handleExit} className="text-[11px] font-semibold text-dim hover:text-ink cursor-pointer">
            Exit
          </button>
        </div>

        {inputMode === 'choices' && (
          <div className="flex flex-col gap-2">
            {(node.data.choiceOptions ?? []).map((opt, idx) => {
              const label = interpolateStoryVars(opt, mergedFlags)
              return (
                <button
                  key={`${idx}-${label}`}
                  type="button"
                  onClick={() => commit(label)}
                  className="shell-slate flex items-center justify-between border-l-2 border-l-accent/60 px-4 py-3 text-left font-serif text-[14.5px] text-ink transition-colors hover:border-l-accent hover:text-accent cursor-pointer"
                >
                  <span>{label}</span>
                  <span className="font-data text-[11px] text-dim">{idx + 1}</span>
                </button>
              )
            })}
            {node.data.allowDmImprov !== false && (
              <OwnWordsRow
                label="Something else — answer in your own words…"
                placeholder={
                  interpolateStoryVars(node.data.promptPlaceholder ?? '', mergedFlags) || 'Write your own answer…'
                }
                onSend={(text) => commit(text)}
              />
            )}
            {choices.length === 0 && node.data.allowDmImprov === false && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => vm.advanceFromStage(node, 'next')}
                  className="shell-slate flex h-9 items-center gap-2 border-l-2 border-l-accent px-5 font-display text-[12.5px] font-bold text-ink hover:text-accent cursor-pointer"
                >
                  Continue →
                </button>
              </div>
            )}
          </div>
        )}

        {inputMode === 'text' && (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (inputText.trim()) commit(inputText.trim())
            }}
          >
            <input
              autoFocus
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={interpolateStoryVars(node.data.promptPlaceholder ?? '', mergedFlags) || 'Type your answer…'}
              className="h-10 border border-line/60 tone-well-80 px-3 font-serif text-[14.5px] text-ink focus:border-accent focus:outline-none"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!inputText.trim()}
                className="shell-slate flex h-9 items-center gap-2 border-l-2 border-l-accent px-5 font-display text-[12.5px] font-bold text-ink hover:text-accent cursor-pointer disabled:opacity-45"
              >
                Confirm →
              </button>
            </div>
          </form>
        )}

        {inputMode === 'slider' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between font-data text-[13px] text-accent">
              <span>{min}</span>
              <span className="font-display text-[22px] font-bold text-ink">{sliderVal}</span>
              <span>{max}</span>
            </div>
            <input
              type="range"
              min={min}
              max={max}
              value={sliderVal}
              onChange={(e) => setSliderVal(Number(e.target.value))}
              className="w-full accent-accent cursor-pointer"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => commit(sliderVal)}
                className="shell-slate flex h-9 items-center gap-2 border-l-2 border-l-accent px-5 font-display text-[12.5px] font-bold text-ink hover:text-accent cursor-pointer"
              >
                Confirm ({sliderVal}) →
              </button>
            </div>
          </div>
        )}
      </div>
    </StageShell>
  )
}
registerStoryNode({ kind: 'player_input', Stage: PlayerInputStage })
