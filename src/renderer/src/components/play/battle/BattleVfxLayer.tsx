import { useEffect, useRef } from 'react'
import { PixiVfxHost, type VfxHostHandle } from '../../../vfx'
import type { StageImpactCue } from './BattleStageTypes'

function resolveCuePrefabId(cue: StageImpactCue): string {
  if (cue.vfxPrefabId?.trim()) return cue.vfxPrefabId.trim()
  if (cue.kind === 'heal') return 'heal_motes'
  if (cue.kind === 'buff') return 'arcane_pulse'
  if (cue.kind === 'death') return 'fireball_explosion'
  return 'slash_arc'
}

/**
 * Single GPU PixiJS v8 VFX overlay for BattleStage2D.
 * Resolves data-defined `StageImpactCue.vfxPrefabId` (zero hardcoded ability-name keyword sniffing),
 * launching projectiles from actor -> target or world-space bursts at target coordinates.
 */
export function BattleVfxLayer({ cues }: { cues: readonly StageImpactCue[] }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<VfxHostHandle>(null)
  const seenRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    const wrap = wrapRef.current
    const host = hostRef.current
    if (!wrap || !host) return
    const rect = wrap.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return

    const centerOf = (combatantId: string): { x: number; y: number } | null => {
      const node = document.querySelector<HTMLElement>(`[data-combatant-id="${CSS.escape(combatantId)}"]`)
      if (!node) return null
      const r = node.getBoundingClientRect()
      return {
        x: r.left - rect.left + r.width * 0.5,
        y: r.top - rect.top + r.height * 0.42
      }
    }

    for (const cue of cues) {
      if (seenRef.current.has(cue.id)) continue
      seenRef.current.add(cue.id)
      if (seenRef.current.size > 160) {
        const first = seenRef.current.values().next().value
        if (first) seenRef.current.delete(first)
      }
      if (cue.kind === 'miss') continue

      const targetPos = centerOf(cue.targetId) ?? { x: rect.width * 0.5, y: rect.height * 0.5 }
      const actorPos = centerOf(cue.actorId)
      const prefabId = resolveCuePrefabId(cue)
      const isSelf = !actorPos || cue.actorId === cue.targetId

      host.playPrefab(prefabId, {
        origin: isSelf ? targetPos : actorPos,
        ...(isSelf ? {} : { target: targetPos }),
        scale: cue.crit ? 1.35 : 1,
        intensity: cue.crit ? 1.25 : 1
      })
    }
  }, [cues])

  return (
    <div ref={wrapRef} className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      <PixiVfxHost ref={hostRef} />
    </div>
  )
}
