import { useEffect } from 'react'
import type { PanelItem } from '@shared/types'
import { useConversation } from '../../lib/conversation'
import { draftPanelKey, usePanel } from '../../store/panel'
import { noteFailure } from '../../store/problems'

const EMPTY: PanelItem[] = []

/** What agents put in the side panel for the open chat (or its draft), loaded for a saved chat. */
export function useActiveItems(): { panelKey: string; sessionId: string | null; items: PanelItem[] } {
  const { key, sessionId } = useConversation()
  const panelKey = sessionId ?? draftPanelKey(key)
  const items = usePanel((s) => s.items[panelKey] ?? EMPTY)
  useEffect(() => {
    if (sessionId) void usePanel.getState().load(sessionId).catch(noteFailure('side', 'Could not load the side panel'))
  }, [sessionId])
  return { panelKey, sessionId, items }
}
