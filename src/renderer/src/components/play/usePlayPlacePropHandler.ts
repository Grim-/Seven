import { useCallback } from 'react'
import { interpolateStoryVars, type StageProp } from '@shared/game/storyboards'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { noteFailure } from '../../store/problems'
import { useDialogue } from './dialogue/dialogueStore'
import { STAGE_DIRECTION_SPEAKER } from './hud/AgentNarrationStream'
import { sendParleyToChat } from './parleyBridge'
import { runPlayStoryboard } from './storyboard/runPlayStoryboard'

export function usePlayPlacePropHandler({
  world,
  saveId,
  mapId,
  placeKey,
  playerSheet,
  flags = {}
}: {
  world: string | null
  saveId: string | null
  mapId?: string | null
  placeKey: string | null
  playerSheet: string | null
  flags?: Record<string, string | number | boolean>
}): (prop: StageProp) => void {
  return useCallback(
    (prop: StageProp) => {
      void (async () => {
        const inter = prop.interaction
        if (!inter || !world) return
        const label = interpolateStoryVars(inter.hoverCaption || prop.label || prop.text || 'Stage prop', flags).trim()

        let passed = true
        let rollNote = ''
        if (inter.checkId && (inter.dc ?? 0) > 0) {
          const res = await engine('storyboards.rollCheck', {
            world,
            actorSheet: playerSheet ?? '',
            checkId: inter.checkId,
            dc: inter.dc!
          }).catch(failed(`Could not roll ${inter.checkId} check`))
          if (res) {
            passed = res.passed
            rollNote = ` (${res.label}: ${res.total} vs DC ${res.dc} — ${passed ? 'Passed' : 'Failed'})`
          }
        } else if (inter.chancePercent && inter.chancePercent > 0) {
          const roll = 1 + Math.floor(Math.random() * 100)
          passed = roll <= inter.chancePercent
          rollNote = ` (${inter.chancePercent}% chance: rolled ${roll}% — ${passed ? 'Passed' : 'Failed'})`
        }

        if (passed && inter.mutations?.length) {
          await engine('worlds.applyMutations', {
            world,
            mutations: inter.mutations,
            actorSheet: playerSheet
          }).catch(failed('Could not apply stage prop outcome'))
        }

        if (inter.mode === 'run_storyboard' && inter.storyboardId) {
          await runPlayStoryboard({
            world,
            title: label,
            binding: { storyboardId: inter.storyboardId },
            actorSheet: playerSheet
          })
        } else if (inter.mode === 'agent_action') {
          const actionText = interpolateStoryVars(inter.actionText || '', flags).trim() || `Interacts with "${label}"`
          useDialogue.getState().openConversation(STAGE_DIRECTION_SPEAKER, 'Stage Direction')
          sendParleyToChat({
            npcSheet: null,
            npcName: label,
            worldId: world,
            saveId,
            playerSheet,
            placeKey,
            said: `${actionText}${rollNote}`,
            flags
          })
        }

        if (saveId) {
          const summary = `${inter.actionText?.trim() || `Interacted with ${label}`}${rollNote}`
          void engine('worlds.pulse.record', {
            saveId,
            beat: {
              ...(placeKey ? { placeKey } : {}),
              ...(mapId ? { mapId } : {}),
              category: 'prop',
              actor: playerSheet
                ? { kind: 'sheet', id: playerSheet, name: playerSheet }
                : { kind: 'world', id: 'user', name: 'Player' },
              origin: { kind: 'user', ...(playerSheet ? { asSheet: playerSheet } : {}) },
              summary,
              details: {
                propId: prop.id,
                propLabel: label,
                mode: inter.mode,
                ...(inter.actionText ? { actionText: inter.actionText } : {}),
                ...(inter.mutations?.length ? { mutations: inter.mutations } : {})
              },
              notifyDm: false
            }
          }).catch(noteFailure('worlds', 'Could not record WorldPulse prop beat'))
        }
      })()
    },
    [world, saveId, mapId, placeKey, playerSheet, flags]
  )
}
