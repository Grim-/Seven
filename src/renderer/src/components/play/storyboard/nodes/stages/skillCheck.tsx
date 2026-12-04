import { useState } from 'react'
import { CheckCircle2, Dices, XCircle } from 'lucide-react'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { cn } from '../../../../../lib/cn'
import { engine } from '../../../../../lib/ipc'
import { failed } from '../../../../../lib/notify'
import { registerStoryNode } from '../../registry'
import { StageShell } from '../../StageShell'
import type { SkillCheckResult, StageProps } from '../../types'

function SkillCheckStage({ node, engine: vm, world, playerSheet, mergedFlags, dayPhase, activeMoodScope }: StageProps) {
  const [rolling, setRolling] = useState(false)
  const [result, setResult] = useState<SkillCheckResult | null>(null)
  const checkId = node.data.checkId?.trim() || 'perception'
  const dc = Math.max(1, node.data.dc ?? 12)
  const title = interpolateStoryVars(node.title, mergedFlags)
  const caption = interpolateStoryVars(node.data.text ?? '', mergedFlags)

  const doRoll = async () => {
    if (rolling) return
    setRolling(true)
    try {
      const res = await engine('storyboards.rollCheck', { world, actorSheet: playerSheet || '', checkId, dc })
      setResult(res)
      vm.recordBeat(
        `**${title}** (${res.label} DC ${res.dc}): rolled ${res.total} (${res.roll} + ${res.bonus}) — ${res.passed ? 'Passed' : 'Failed'}`
      )
    } catch (err) {
      failed('Could not roll check')(err)
    } finally {
      setRolling(false)
    }
  }

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-bg p-6 select-none"
    >
      <div className="shell-slate relative z-10 flex w-full max-w-lg flex-col items-center gap-4 border-t-2 border-t-accent p-7 text-center shadow-2xl">
        <div className="flex h-12 w-12 items-center justify-center border border-accent/40 tone-accent-12 text-accent">
          <Dices className="h-6 w-6" />
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-label text-[10px] font-bold caps-8 text-accent">
            {checkId} · DC {dc}
          </span>
          <h2 className="font-display text-[22px] font-bold text-ink">{title}</h2>
          {caption && <p className="font-serif text-[14px] text-dim">{caption}</p>}
        </div>

        {!result ? (
          <button
            type="button"
            disabled={rolling}
            onClick={() => void doRoll()}
            className="shell-slate mt-2 flex h-10 items-center gap-2 border-l-2 border-l-accent px-6 font-display text-[13px] font-bold text-ink hover:text-accent cursor-pointer disabled:opacity-50"
          >
            <Dices className="h-4 w-4 text-accent" />
            {rolling ? 'Rolling…' : `Roll ${checkId} (DC ${dc})`}
          </button>
        ) : (
          <div className="flex w-full flex-col items-center gap-4 pt-1">
            <div
              className={cn(
                'flex w-full items-center justify-center gap-2.5 border px-4 py-3',
                result.passed ? 'border-ok/50 bg-ok/12 text-ok' : 'border-alert/50 bg-alert/12 text-alert'
              )}
            >
              {result.passed ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
              <div className="flex flex-col text-left">
                <span className="font-display text-[15px] font-bold">
                  {result.roll === 20 && node.data.critBranches
                    ? 'Critical Success!'
                    : result.roll === 1 && node.data.critBranches
                      ? 'Critical Failure!'
                      : result.passed
                        ? 'Check Passed'
                        : 'Check Failed'}
                </span>
                <span className="font-data text-[11px] opacity-85">
                  Rolled {result.roll} {result.bonus >= 0 ? `+ ${result.bonus}` : `- ${Math.abs(result.bonus)}`} = {result.total} vs DC {result.dc}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const isCritPass = Boolean(node.data.critBranches && result.roll === 20)
                const isCritFail = Boolean(node.data.critBranches && result.roll === 1)
                const port = isCritPass ? 'crit_pass' : isCritFail ? 'crit_fail' : result.passed ? 'pass' : 'fail'
                const status = isCritPass || (!isCritFail && result.passed) ? 'pass' : 'fail'
                vm.advanceFromStage(node, port, status)
              }}
              className="shell-slate flex h-9 items-center gap-2 border-l-2 border-l-accent px-5 font-display text-[12.5px] font-bold text-ink hover:text-accent cursor-pointer"
            >
              Continue →
            </button>
          </div>
        )}
      </div>
    </StageShell>
  )
}
registerStoryNode({ kind: 'skill_check', Stage: SkillCheckStage })
