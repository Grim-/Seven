import { useCallback, useEffect, useState } from 'react'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { cn } from '../../../../../lib/cn'
import { registerStoryNode } from '../../registry'
import { useAutoAdvance } from '../../stagePacing'
import { StageShell } from '../../StageShell'
import { useStagePropHandler } from '../../StagePropsLayer'
import type { StageProps } from '../../types'

function CurtainStage(stageProps: StageProps) {
  const { node, engine: vm, mergedFlags, dayPhase, activeMoodScope, activeWeather } = stageProps
  const onInteractProp = useStagePropHandler(stageProps)
  const mode = node.data.curtainMode ?? 'fade_black'
  const durationMs = Math.max(300, node.data.durationMs ?? 900)
  const [settled, setSettled] = useState(false)
  const caption = interpolateStoryVars(node.data.caption ?? '', mergedFlags)

  useEffect(() => {
    setSettled(false)
    let inner = 0
    const outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() => setSettled(true))
    })
    return () => {
      window.cancelAnimationFrame(outer)
      window.cancelAnimationFrame(inner)
    }
  }, [node.id, mode])

  const advance = useCallback(() => {
    if (caption) vm.recordBeat(caption)
    vm.advanceFromStage(node, 'next')
  }, [caption, vm, node])

  const autoMs = node.data.autoAdvanceMs && node.data.autoAdvanceMs > 0 ? node.data.autoAdvanceMs : 0
  useAutoAdvance(settled ? autoMs : 0, advance, settled)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault()
        advance()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [advance])

  // Real curtain opacity transition matching `fade_in`, `fade_black`, or `hold`
  const curtainOpacity =
    mode === 'fade_in'
      ? settled
        ? 'opacity-15'
        : 'opacity-100'
      : mode === 'fade_black'
        ? settled
          ? 'opacity-95'
          : 'opacity-20'
        : 'opacity-90'

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      activeWeather={activeWeather}
      flags={mergedFlags}
      onInteractProp={onInteractProp}
      darken="deep"
      onClick={advance}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-canvas px-8 text-center select-none"
    >
      <div
        aria-hidden
        style={{ transitionDuration: `${durationMs}ms`, ...(node.data.curtainColor ? { backgroundColor: node.data.curtainColor } : {}) }}
        className={cn('pointer-events-none absolute inset-0 z-[16] bg-[color:var(--color-shade)] transition-opacity ease-out', curtainOpacity)}
      />

      <div className="relative z-[17] flex max-w-xl flex-col items-center gap-4">
        {caption && <p className="font-serif text-[20px] italic leading-relaxed text-ink/90">{caption}</p>}
        <span
          className={cn(
            'font-ui text-[11px] font-semibold tracking-widest text-dim transition-opacity duration-500',
            settled ? 'opacity-90' : 'opacity-25'
          )}
        >
          Click to continue
        </span>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          vm.handleExit()
        }}
        className="absolute bottom-5 right-6 z-[18] font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
      >
        Exit
      </button>
    </StageShell>
  )
}
registerStoryNode({ kind: 'curtain', Stage: CurtainStage })
