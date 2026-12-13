import type { EffectTargetRef } from '@shared/effects'
import type { Storyboard, StoryboardBinding } from '@shared/game/storyboards'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { usePlayMode } from '../state/playModeStore'
import { playRunCues } from './cues/registry'

export interface PlayStoryboardRunOpts {
  world: string
  title: string
  binding: StoryboardBinding
  actorSheet?: string | null
  linkPath?: string[]
  caster?: EffectTargetRef | null
  onSaveInline?: (next: Storyboard) => void
}

/**
 * Single Play View dispatcher for running any Storyboard binding (Triggers, Map Props, or Places).
 * The run is the engine's; a board that never stops on a node needing a screen is done when it
 * answers, and anything it asked to be shown plays here. A run that stopped opens the Stage.
 */
export async function runPlayStoryboard(opts: PlayStoryboardRunOpts): Promise<boolean> {
  const { world, title, binding, actorSheet = null, caster = null, onSaveInline } = opts
  if (!binding.storyboardId && !binding.graph) {
    toast.info(title, 'No Storyboard is assigned yet.')
    return false
  }
  try {
    const outcome = await engine('storyboards.runs.start', {
      world,
      ...(binding.storyboardId ? { storyboardId: binding.storyboardId } : { board: binding.graph }),
      caller: {
        kind: 'play',
        ref: title,
        actorSheet,
        caster,
        linkPath: opts.linkPath,
        ...(actorSheet ? { target: { sheet: actorSheet } } : {})
      },
      initialVars: binding.subInputs ?? null,
      adopt: true
    })
    await playRunCues(outcome.run, { world, title })
    if (outcome.run.status !== 'waiting') {
      const lines = outcome.run.chronicle.filter(Boolean)
      if (lines.length) toast.info(title, lines.join(' · '))
      return true
    }
    const playMode = usePlayMode.getState()
    const run = { id: outcome.run.id, saveId: outcome.run.saveId }
    if (binding.storyboardId) {
      playMode.enterStoryboard(binding.storyboardId, { run, initialVars: binding.subInputs ?? null })
    } else {
      playMode.enterInlineStoryboard(outcome.run.board, {
        run,
        initialVars: binding.subInputs ?? null,
        onSaveBoard: onSaveInline
      })
    }
    return true
  } catch (err) {
    failed(`Could not run ${title}`)(err)
    return false
  }
}
