import { formatQuestScriptForPrompt, type NpcQuestScript } from '@shared/game/dialogue'
import { worldLink } from '@shared/text'
import { chatCanAnswer } from '../../lib/sendOrQueue'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useAgents } from '../../store/agents'
import { useSessions } from '../../store/sessions'
import { toast } from '../../store/toasts'
import { effectLogElement } from './EffectLogElement'
import { ensurePlayDmSession, findGameplaySession } from './gameplaySession'
import type { PlayOutcome } from './playStore'
import type { PlacedRef, VoicedThing } from '@shared/effects'

export interface ParleyHandoff {
  npcSheet: string | null
  /** The placed thing being talked to: its agent is told what it is and can do its own acts. */
  thing?: PlacedRef | null
  npcName: string
  worldId?: string | null
  saveId?: string | null
  playerSheet?: string | null
  playerName?: string
  placeKey?: string | null
  said: string
  checkLine?: string | null
  outcome?: PlayOutcome | null
  effectLines?: string[]
  script?: NpcQuestScript | null
  flags?: Record<string, string | number | boolean>
}

/**
 * Dispatches in-world dialogue or narration exclusively to the active save's isolated Play DM session.
 * Never falls back to or opens the general Chat View.
 */
export function sendParleyToChat(handoff: ParleyHandoff): void {
  const worldId = handoff.worldId?.trim() || null
  if (!worldId) {
    toast.info('No Active World', 'Load a world save to speak with characters in Play View.')
    return
  }

  const npcRef = handoff.npcSheet ? `${handoff.npcName} (@sheet:${handoff.npcSheet})` : handoff.npcName
  const whereRef = handoff.placeKey ? ` in ${worldLink(worldId, 'place', handoff.placeKey)}` : ''
  const playerRef = handoff.playerSheet
    ? ` The user plays ${handoff.playerName ?? handoff.playerSheet} (@sheet:${handoff.playerSheet}).`
    : handoff.playerName
      ? ` The user plays ${handoff.playerName}.`
      : ''

  const lines = [handoff.checkLine, ...(handoff.effectLines ?? [])].filter((x): x is string => Boolean(x))
  const scriptBlock = formatQuestScriptForPrompt(handoff.script, handoff.flags)

  const promptWith = ({ whatYouAre, voice }: VoicedThing): string =>
    [
      whatYouAre
        ? `You are now speaking as ${handoff.npcName}${voice ? `, voiced by @sheet:${voice}` : ''}${whereRef}.${playerRef}\n${whatYouAre}`
        : handoff.npcSheet
          ? `You are now playing as NPC: ${npcRef}${whereRef}.${playerRef}`
          : `In-world player action${whereRef}.${playerRef}`,
      ...(scriptBlock ? [scriptBlock] : []),
      ...lines,
      `The user says: "${handoff.said}"`,
      whatYouAre || handoff.npcSheet ? `Reply in character as ${handoff.npcName}.` : 'Respond as the world narrator.'
    ].join('\n')

  const element = effectLogElement({
    title: handoff.checkLine ? 'PARLEY · NPC TAKEOVER' : 'NPC DIALOGUE',
    attempt: `${handoff.playerName ?? 'Player'} speaks with ${handoff.npcName}`,
    said: `"${handoff.said}"`,
    actor: handoff.playerSheet ?? null,
    target: handoff.npcSheet ?? null,
    place: handoff.placeKey ?? null,
    outcome: handoff.outcome ?? { tone: 'purple', label: 'Parley', detail: handoff.npcName },
    lines
  })

  const dispatch = async () => {
    const sessions = useSessions.getState()
    const session =
      findGameplaySession(sessions.list, worldId, handoff.saveId) ??
      (await ensurePlayDmSession({
        worldId,
        saveId: handoff.saveId ?? null,
        placeKey: handoff.placeKey ?? null,
        playerSheet: handoff.playerSheet ?? null
      }))

    const agent = useAgents.getState().list.find((a) => a.id === session.agentId) ?? null
    const canSend = agent ? chatCanAnswer(agent) : false
    if (!canSend) {
      toast.info(
        'No Model Loaded',
        `${agent?.name ?? 'Play DM'} needs a loaded model. Load one from the status bar or Play DM menu.`
      )
      return
    }

    const voiced = await engine('objects.voice', { session: session.id, world: worldId, at: handoff.thing ?? null, speakerSheet: handoff.playerSheet ?? null })
    await engine('sessions.send', { id: session.id, text: promptWith(voiced), elements: [element] })
  }

  void dispatch().catch(failed('Could not reach Play DM'))
}
