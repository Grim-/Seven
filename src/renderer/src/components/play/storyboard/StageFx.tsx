import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { resolveLegacyAudioPatch } from '@shared/audio'
import type { StoryNode } from '@shared/game/storyboards'
import { applyStageAudio } from '../../../store/audio'
import { enterFxOf, exitFxOf, fxDuration, type StageFxDef } from './fx/registry'
import './fx/all'

interface Shown {
  node: StoryNode
  key: string
}

function play(
  content: HTMLElement | null,
  cover: HTMLElement | null,
  def: StageFxDef,
  ms: number,
  dir: 'in' | 'out'
): void {
  const easing = def.easing ?? 'ease'
  if (content) {
    for (const anim of content.getAnimations()) anim.cancel()
    if (def.away) {
      const frames = dir === 'out' ? [{}, def.away] : [def.away, {}]
      content.animate(frames as Keyframe[], { duration: ms, easing, fill: 'both' })
    }
  }
  if (!cover) return
  for (const anim of cover.getAnimations()) anim.cancel()
  if (!def.cover) {
    cover.classList.add('hidden')
    return
  }
  cover.classList.remove('hidden')
  cover.style.background = def.cover.background
  const frames = dir === 'out' ? [def.cover.open, def.cover.covered] : [def.cover.covered, def.cover.open]
  const anim = cover.animate(frames as Keyframe[], { duration: ms, easing, fill: 'both' })
  if (dir === 'in') void anim.finished.then(() => cover.classList.add('hidden')).catch(() => undefined)
}

/**
 * Plays each node's own enter/exit transition around the stage swap, so a single node can
 * fade up, hold, and fade out again without a curtain node on either side of it.
 * The outgoing node stays on screen, uninteractive, for the length of its exit.
 */
export function StageFxHost({
  node,
  tick,
  children
}: {
  node: StoryNode
  tick: number
  children: (shown: StoryNode, shownKey: string) => ReactNode
}) {
  const key = `${node.id}:${tick}`
  const [shown, setShown] = useState<Shown>({ node, key })

  useEffect(() => {
    const patch = resolveLegacyAudioPatch(shown.node.data.audio, shown.node.data.ambientTrack)
    if (!patch) return
    return applyStageAudio(patch)
  }, [shown.key, shown.node.data.audio, shown.node.data.ambientTrack])

  const [moving, setMoving] = useState(false)
  const contentRef = useRef<HTMLDivElement>(null)
  const coverRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (shown.key === key) return
    const def = exitFxOf(shown.node)
    const ms = fxDuration(shown.node.data.exitMs, def)
    if (!def || ms <= 0) {
      setShown({ node, key })
      return
    }
    setMoving(true)
    play(contentRef.current, coverRef.current, def, ms, 'out')
    const timer = window.setTimeout(() => setShown({ node, key }), ms)
    return () => window.clearTimeout(timer)
  }, [key, node, shown])

  useLayoutEffect(() => {
    const def = enterFxOf(shown.node)
    const ms = fxDuration(shown.node.data.enterMs, def)
    if (!def || ms <= 0) {
      play(contentRef.current, coverRef.current, { id: 'none', label: '', description: '', defaultMs: 0 }, 0, 'in')
      setMoving(false)
      return
    }
    setMoving(true)
    play(contentRef.current, coverRef.current, def, ms, 'in')
    const timer = window.setTimeout(() => setMoving(false), ms)
    return () => window.clearTimeout(timer)
  }, [shown])

  return (
    <>
      <div ref={contentRef} className="relative flex h-full w-full min-h-0 min-w-0 flex-col">
        {children(shown.node, shown.key)}
      </div>
      {moving && <div className="absolute inset-0 z-[68]" />}
      <div ref={coverRef} aria-hidden className="pointer-events-none absolute inset-0 z-[70] hidden" />
    </>
  )
}
