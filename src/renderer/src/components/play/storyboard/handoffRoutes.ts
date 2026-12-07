import type { StoryboardHandoffTarget, StoryboardRunResult } from '@shared/game/storyboards'
import { setChatViewMode } from '../../../lib/chatViewMode'
import { useApp } from '../../../store/app'
import { usePlayHandoff } from '../../../store/playHandoff'

type HandoffRoute = (result: StoryboardRunResult, fallbackWorld: string) => void

const ROUTES = new Map<StoryboardHandoffTarget, HandoffRoute>([
  ['current', () => undefined],
  ['chat_default', () => setChatViewMode('default')],
  ['chat_tabletop', () => setChatViewMode('tabletop')],
  ['chat_cinema', () => setChatViewMode('cinema')],
  [
    'play_view',
    (result, fallbackWorld) => {
      const worldId = result.targetWorldId || fallbackWorld
      usePlayHandoff.getState().request({
        worldId,
        keepSave: Boolean(fallbackWorld) && worldId === fallbackWorld && result.playHandoffMode !== 'new_adventure',
        mode: result.playHandoffMode,
        playerSheetId: result.playerSheetId,
        placeKey: result.targetPlaceKey,
        atmosphere: result.atmosphere,
        openingPrompt: result.handoffSendMode === 'open_only' ? undefined : result.directive,
        chronicle: result.includeChronicle ? result.chronicle : undefined
      })
      useApp.getState().setView('play')
    }
  ]
])

/** Sends a finished storyboard where its `chat_handoff` node said to go, for any host that runs one. */
export function routeStoryboardHandoff(result: StoryboardRunResult, fallbackWorld = ''): void {
  ROUTES.get(result.targetView ?? 'current')?.(result, fallbackWorld)
}
