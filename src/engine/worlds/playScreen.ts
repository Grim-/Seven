import type { Events } from '@shared/protocol'

/** What the engine can ask an open Play View to show. */
export type PlayScreenEvent = 'play.vfx' | 'play.storyboard' | 'play.shop' | 'play.rest' | 'play.view'

type PlaySink = <K extends PlayScreenEvent>(event: K, payload: Events[K]) => void

let sink: PlaySink | null = null

/** Where `toPlay` sends what it is given; null for nowhere (a run with no window to show it). */
export function setPlaySink(to: PlaySink | null): void {
  sink = to
}

/** Shows something in any Play View open on that world: whatever started it (a window, a world event, a battle, an agent) has this one way there. */
export const toPlay: PlaySink = (event, payload) => sink?.(event, payload)
