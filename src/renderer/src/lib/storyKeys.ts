import { keySpec, registerKeybindGroup, registerKeybinds, useKeyActions, type KeyAction } from '../store/keybinds'

/** A story is playing; its keys come ahead of the ones that answer anywhere. */
export const STORY_STATE = 'story:playing'

registerKeybindGroup({ id: 'story', title: 'Story playback', order: 52 })
const NEXT = ['story.next', 'story.nextEnter']
const BACK = ['story.back', 'story.backErase']
export const STORY_FORWARD_KEY = 'story.forward'
export const STORY_HIDE_UI_KEY = 'story.hideUi'
export const STORY_LOG_KEY = 'story.log'
registerKeybinds([
  { id: 'story.next', group: 'story', label: 'Next', hint: 'Moves the story on.', defaultSpec: keySpec('Space') },
  { id: 'story.nextEnter', group: 'story', label: 'Next (second key)', hint: 'Also moves the story on.', defaultSpec: keySpec('Enter') },
  { id: STORY_FORWARD_KEY, group: 'story', label: 'Step forward', hint: 'Steps to the next line, where the story steps line by line.', defaultSpec: keySpec('ArrowRight') },
  { id: 'story.back', group: 'story', label: 'Back', hint: 'Goes back a line, where the story allows it.', defaultSpec: keySpec('ArrowLeft') },
  { id: 'story.backErase', group: 'story', label: 'Back (second key)', hint: 'Also goes back a line.', defaultSpec: keySpec('Backspace') },
  { id: STORY_HIDE_UI_KEY, group: 'story', label: 'Hide the text box', hint: 'Hides or shows the dialogue box to see the scene.', defaultSpec: keySpec('H') },
  { id: STORY_LOG_KEY, group: 'story', label: 'Story log', hint: 'Opens or closes the log of lines so far.', defaultSpec: keySpec('L') }
])

export interface StoryKeys {
  next?: () => void
  forward?: () => void
  back?: () => void
  /** Further keys of this story, in the story state. */
  more?: KeyAction[]
  when?: () => boolean
  /** Answer ahead of the page (a reveal that must finish before anything else hears the key). */
  first?: boolean
}

function storyKeyActions(on: StoryKeys): KeyAction[] {
  const keys = (ids: string[], run: (() => void) | undefined): KeyAction[] =>
    run ? ids.map((id) => ({ id, state: STORY_STATE, overridesAny: true, once: true, first: on.first, when: on.when, run })) : []
  return [...keys(NEXT, on.next), ...keys([STORY_FORWARD_KEY], on.forward), ...keys(BACK, on.back), ...(on.more ?? [])]
}

/** Mounts a story's playback keys while `enabled`. */
export function useStoryKeys(on: StoryKeys, enabled = true): void {
  useKeyActions(storyKeyActions(on), [STORY_STATE], enabled)
}

/** One further story key, for `StoryKeys.more`. */
export function storyKey(id: string, run: () => void, when?: () => boolean): KeyAction {
  return { id, state: STORY_STATE, overridesAny: true, once: true, when, run }
}
