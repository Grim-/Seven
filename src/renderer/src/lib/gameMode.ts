import { useApp } from '../store/app'
import { ANY_STATE, useKeyActions } from '../store/keybinds'

export function useGameModeKey(): void {
  useKeyActions([
    {
      id: 'app.playMode',
      state: ANY_STATE,
      inFields: true,
      run: () => useApp.getState().setView(useApp.getState().view === 'play' ? 'chat' : 'play')
    }
  ])
}
