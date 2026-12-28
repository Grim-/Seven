import { setViewPlace, useViewPlace } from './viewPlace'
import { ANY_STATE, useKeyActions } from '../store/keybinds'

const KEY = 'chat.cinema'

export function setCinema(on: boolean): void {
  setViewPlace(KEY, on)
}

export function useCinema(): [boolean, (on: boolean) => void] {
  return useViewPlace(KEY, false)
}

export function useCinemaKey(enabled: boolean, on: boolean): void {
  useKeyActions([{ id: 'chat.cinema', state: ANY_STATE, inFields: true, run: () => setViewPlace(KEY, !on) }], [], enabled)
}
