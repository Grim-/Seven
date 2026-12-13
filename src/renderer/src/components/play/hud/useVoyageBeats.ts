import { useEffect, useRef, useState } from 'react'
import type { GameSave } from '@shared/game/save'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useSessions } from '../../../store/sessions'
import { findGameplaySession } from '../gameplaySession'
import { usePlayMode } from '../state/playModeStore'

export function useVoyageBeats(save: GameSave | null, ready: boolean) {
  const beat = save?.voyageBeats?.[0]
  const session = useSessions(s => findGameplaySession(s.list, save?.world, save?.id))
  const running = useSessions(s => !!session && !!s.running[session.id])
  const sending = useRef<string | null>(null)
  const [boards, setBoards] = useState<string[]>([])
  const enter = usePlayMode(s => s.enterStoryboard)
  useEffect(() => {
    if (!ready || !save) return
    if (boards.length) {
      setBoards(boards.slice(1))
      enter(boards[0])
      return
    }
    if (!beat || running || sending.current === beat.id) return
    sending.current = beat.id
    const deliver = async () => {
      const accepted = await engine('voyage.consumeBeat', { save: save.id, beat: beat.id })
      if (!accepted) return
      setBoards(beat.boards)
      if (session) await engine('sessions.send', { id: session.id, text: 'Narrate this voyage segment. ' + JSON.stringify(beat) })
    }
    void deliver().catch(failed('Could not deliver voyage segment'))
  }, [ready, save, beat, running, session, boards, enter])
  return !!beat || boards.length > 0
}
