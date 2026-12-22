import { registerSignal } from '../../core'
import { StoryPayload } from '../payloads/StoryPayload'

export const OnStoryMoment = registerSignal({ id: 'OnStoryMoment', label: 'On Story Moment', group: 'Progression & Story', description: 'Something happens to it in the story.', payload: StoryPayload })
