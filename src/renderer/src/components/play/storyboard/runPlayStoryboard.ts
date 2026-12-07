import type { EffectTargetRef } from '@shared/effects'
import type { Storyboard, StoryboardBinding } from '@shared/game/storyboards'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { triggerOutcomeVfx } from '../../vfx'
import { effectLines } from '../cardEffects'
import { usePlayMode } from '../state/playModeStore'
import { playViewEvents } from '../viewActs'

export interface PlayStoryboardRunOpts {
  world: string
  title: string
  binding: StoryboardBinding
  actorSheet?: string | null
  caster?: EffectTargetRef | null
  onSaveInline?: (next: Storyboard) => void
}

async function resolveBoundBoard(world: string, binding: StoryboardBinding): Promise<Storyboard | null> {
  if (binding.storyboardId) {
    const inWorld = world
      ? await engine('storyboards.get', { world, id: binding.storyboardId }).catch(() => null)
      : null
    if (inWorld) return inWorld
    return engine('storyboards.get', { world: '', id: binding.storyboardId }).catch(() => null)
  }
  return binding.graph ?? null
}

/**
 * Single Play View dispatcher for running any Storyboard binding (Triggers, Map Props, or Places).
 * - Storyboards with explicit `presentation === 'background'` execute on the map without opening the Stage
 *   (and can still open the Stage on any branch via an explicit `Open Storyboard Stage` node).
 * - Storyboards with `presentation === 'stage' | 'inline'` open `StoryboardRunner` directly.
 */
export async function runPlayStoryboard(opts: PlayStoryboardRunOpts): Promise<boolean> {
  const { world, title, binding, actorSheet = null, caster = null, onSaveInline } = opts
  try {
    const board = await resolveBoundBoard(world, binding)
    if (!board) {
      toast.info(title, 'No Storyboard is assigned yet.')
      return false
    }

    if (board.presentation === 'background') {
      const done = await engine('storyboards.runHeadless', {
        world,
        storyboardId: binding.storyboardId,
        board: binding.storyboardId ? undefined : board,
        actorSheet,
        caster,
        target: actorSheet ? { sheet: actorSheet } : undefined,
        initialVars: binding.subInputs ?? null
      })
      triggerOutcomeVfx(done, [actorSheet ? `sheet:${actorSheet}` : null])
      await playViewEvents(done.view, title, world)
      const notes = [...effectLines(done), ...done.mutationsLog, ...done.log].filter(Boolean)
      if (notes.length) toast.info(title, notes.join(' · '))
      return true
    }

    const playMode = usePlayMode.getState()
    if (binding.storyboardId) {
      playMode.enterStoryboard(binding.storyboardId, { initialVars: binding.subInputs ?? null })
    } else {
      playMode.enterInlineStoryboard(board, {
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
