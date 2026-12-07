import { useCallback, useEffect, useState } from 'react'
import { Layers } from 'lucide-react'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { engine } from '../../../../../lib/ipc'
import { noteFailure } from '../../../../../store/problems'
import { registerStoryNode } from '../../registry'
import { StageShell } from '../../StageShell'
import type { StageProps } from '../../types'

function CardDrawStage({ node, engine: vm, mergedFlags, dayPhase, activeMoodScope, activeWeather }: StageProps) {
  const [drawnCards, setDrawnCards] = useState<string[]>([])
  const [drawing, setDrawing] = useState(false)
  const title = interpolateStoryVars(node.title, mergedFlags)
  const caption = interpolateStoryVars(node.data.caption ?? '', mergedFlags)

  useEffect(() => {
    const sourceId = node.data.sourceId?.trim()
    const deckKind = node.data.deckKind ?? 'repo'
    const drawCount = Math.max(1, Math.min(5, node.data.drawCount ?? 1))
    if (!sourceId) {
      setDrawnCards([])
      return
    }
    let alive = true
    setDrawing(true)
    const entryRef = sourceId.includes('/') ? sourceId : `${deckKind}/${sourceId}`
    void engine('library.draw', { entry: entryRef, count: drawCount })
      .then((draws) => {
        if (!alive) return
        const picked = draws?.length ? draws : [`(${sourceId})`]
        setDrawnCards(picked)
        setDrawing(false)
        if (node.data.varName?.trim()) vm.setFlagValue(node.data.varName.trim(), picked.join(', '))
        vm.recordBeat(`**${node.title}** — Drew: ${picked.join(' · ')}`)
      })
      .catch((err) => {
        noteFailure('storyboard', `Could not draw from "${entryRef}"`)(err)
        if (!alive) return
        setDrawnCards([`Could not draw from ${entryRef}`])
        setDrawing(false)
      })
    return () => {
      alive = false
    }
  }, [node, vm])

  const advance = useCallback(() => {
    if (!drawing) vm.advanceFromStage(node, 'next')
  }, [drawing, vm, node])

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

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      activeWeather={activeWeather}
      onClick={advance}
      className="relative flex h-full w-full cursor-pointer items-center justify-center overflow-hidden bg-bg p-6 select-none"
    >
      <div className="shell-slate relative z-10 flex w-full max-w-2xl flex-col items-center gap-4 border-t-2 border-t-accent p-7 text-center shadow-2xl">
        <div className="flex h-12 w-12 items-center justify-center border border-accent/40 tone-accent-12 text-accent">
          <Layers className="h-6 w-6" />
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="font-label text-[10px] font-bold caps-8 text-accent">{title}</span>
          {caption && <span className="font-serif text-[13px] italic text-dim">{caption}</span>}
        </div>
        {drawing ? (
          <div className="w-full border border-line/50 tone-well-70 px-5 py-6">
            <p className="font-display text-[19px] font-bold leading-snug text-ink">Drawing…</p>
          </div>
        ) : (
          <div className="flex w-full flex-wrap items-stretch justify-center gap-3">
            {(drawnCards.length ? drawnCards : ['—']).map((card, ci) => (
              <div
                key={`${ci}-${card}`}
                className="flex min-w-[160px] flex-1 flex-col items-center justify-center border border-line/55 tone-well-70 px-4 py-5"
              >
                {drawnCards.length > 1 && <span className="mb-1 font-data text-[10px] font-bold text-accent-soft">#{ci + 1}</span>}
                <p className="font-display text-[17px] font-bold leading-snug text-ink">{card}</p>
              </div>
            ))}
          </div>
        )}
        <div className="flex w-full items-center justify-between pt-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              vm.handleExit()
            }}
            className="font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
          >
            Exit
          </button>
          {!drawing && <span className="font-display text-[12px] font-bold text-accent">Click to continue →</span>}
        </div>
      </div>
    </StageShell>
  )
}
registerStoryNode({ kind: 'card_draw', Stage: CardDrawStage })
