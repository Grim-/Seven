import { hasMethods } from './hasMethods'

/** Something that holds reactions and has a say in whether they may react: a trait counts its uses, a buff lets them react while it lasts. */
export interface ReactionHost {
  /** Whether its reactions may react right now. */
  mayReact(): boolean
  /** Called as one of its reactions starts, before its effects run, so a chain can't re-enter past a limit. */
  reacting(): void
  /** Called once that reaction's effects have run. */
  reacted(): void
}

export const isReactionHost = <T>(value: T): value is T & ReactionHost => hasMethods(value, 'mayReact', 'reacting', 'reacted')
