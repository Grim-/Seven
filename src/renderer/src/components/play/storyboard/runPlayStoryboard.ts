import type { EffectTargetRef } from '@shared/effects'
import { isTypedLogicGraph } from '@shared/game/logicBoards/graphDoc'
import { isLogicBoard, type Storyboard, type StoryboardBinding } from '@shared/game/storyboards'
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
 * Single Play View dispatcher for running any Storyboard or Logic Board binding (Triggers, Map Props, or Places).
 * - Logic Boards (`boardKind === 'logic'` or typed `logic_root` graphs) ALWAYS execute headlessly via
 *   `logicBoards.runLive` and NEVER open a narrative/meta-narrative stage unless they explicitly invoke a Storyboard.
 * - Storyboards run on the engine's Storyboard runner and only open the Stage if they stop on a waiting node.
 */
export async function runPlayStoryboard(opts: PlayStoryboardRunOpts): Promise<boolean> {
  const { world, title, binding, actorSheet = null, caster = null, onSaveInline } = opts
  if (!binding.storyboardId && !binding.graph) {
    toast.info(title, 'No Storyboard is assigned yet.')
    return false
  }
  try {
    const resolvedBoard: Storyboard | null =
      binding.graph ??
      (binding.storyboardId
        ? ((await engine('storyboards.get', { world, id: binding.storyboardId })) ??
          (await engine('storyboards.get', { world: '', id: binding.storyboardId })))
        : null)

    if (resolvedBoard && (isLogicBoard(resolvedBoard) || isTypedLogicGraph(resolvedBoard))) {
      const res = await engine('logicBoards.runLive', {
        worldId: world,
        boardId: resolvedBoard.id,
        board: resolvedBoard,
        ...(binding.propertyOverrides ? { propertyOverrides: binding.propertyOverrides } : {}),
        triggererId: actorSheet ?? undefined,
        sourceId: caster && 'placed' in caster ? caster.placed?.id : undefined
      })
      const lines = res.appliedLog.filter(Boolean)
      if (lines.length) toast.info(resolvedBoard.title || title, lines.slice(0, 3).join(' · '))
      return true
    }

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
