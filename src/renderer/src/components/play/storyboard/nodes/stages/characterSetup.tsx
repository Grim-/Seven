import { useState } from 'react'
import { Sparkles, UserPlus } from 'lucide-react'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { engine } from '../../../../../lib/ipc'
import { failed } from '../../../../../lib/notify'
import { toast } from '../../../../../store/toasts'
import { EntryPicker } from '../../../../library/EntryPicker'
import { bringHere } from '../../../bringHere'
import { registerStoryNode } from '../../registry'
import { StageShell } from '../../StageShell'
import type { StageProps } from '../../types'

function CharacterSetupStage({ node, engine: vm, world, isStandalone, mergedFlags, dayPhase, activeMoodScope }: StageProps) {
  const [synthPrompt, setSynthPrompt] = useState('')
  const [pickingPreset, setPickingPreset] = useState(false)
  const title = interpolateStoryVars(node.title, mergedFlags)

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-bg p-6 select-none"
    >
      <div className="shell-slate relative z-10 flex w-full max-w-2xl flex-col gap-5 border-t-2 border-t-accent p-7 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1">
            <span className="font-label text-[10px] font-bold caps-8 text-accent">Opening · Persona &amp; Origin</span>
            <h1 className="font-display text-[24px] font-bold text-ink">{title}</h1>
            <p className="font-serif text-[14px] text-dim">
              {isStandalone
                ? 'Describe who you are, the role you want to step into, or any premise details to weave into the opening chat.'
                : 'Choose an existing character sheet to step into, or describe who you are so the DM can weave your origins into the opening.'}
            </p>
          </div>
          <button type="button" onClick={vm.handleExit} className="text-[11px] font-semibold text-dim hover:text-ink cursor-pointer">
            Cancel
          </button>
        </div>

        {node.data.allowAgentSynthesis !== false && (
          <div className="flex flex-col gap-2">
            <textarea
              rows={3}
              value={synthPrompt}
              onChange={(e) => setSynthPrompt(e.target.value)}
              placeholder={interpolateStoryVars(node.data.promptPlaceholder ?? '', mergedFlags) || 'Describe your character, calling, and past…'}
              className="resize-none border border-line/60 tone-well-80 p-3 font-serif text-[14px] leading-relaxed text-ink focus:border-accent focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (synthPrompt.trim()) {
                    const clean = synthPrompt.trim()
                    vm.recordBeat(`**Player Persona / Origin:** ${clean}`)
                    vm.setFlagValue('opening_character_prompt', clean)
                  }
                  vm.advanceFromStage(node, 'next')
                }}
                className="shell-slate flex h-9 items-center gap-2 border-l-2 border-l-accent px-4 font-display text-[12.5px] font-bold text-ink hover:text-accent cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                {synthPrompt.trim() ? 'Weave Persona & Continue →' : 'Continue →'}
              </button>

              {!isStandalone && node.data.allowPresets !== false && (
                <button
                  type="button"
                  onClick={() => setPickingPreset((v) => !v)}
                  className="shell-slate flex h-9 items-center gap-1.5 px-3.5 font-ui text-[12px] font-semibold text-dim hover:text-ink cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Choose Preset Sheet
                </button>
              )}
            </div>
          </div>
        )}

        {!isStandalone && pickingPreset && (
          <div className="max-h-64 overflow-y-auto border border-line/45 tone-well-60 p-2">
            <EntryPicker
              kind="sheet"
              title="Pick Character"
              inline
              onClose={() => setPickingPreset(false)}
              onPick={async (hit) => {
                try {
                  await engine('worlds.setPlayer', { id: world, sheet: hit.id })
                  await bringHere(world, hit.id)
                  toast.success('Character Chosen', `Playing as ${hit.title}`)
                  setPickingPreset(false)
                  vm.advanceFromStage(node, 'next')
                } catch (err) {
                  failed('Could not pick character')(err)
                }
              }}
            />
          </div>
        )}
      </div>
    </StageShell>
  )
}
registerStoryNode({ kind: 'character_setup', Stage: CharacterSetupStage })
