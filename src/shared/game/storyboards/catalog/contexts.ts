import type { StoryNodeContext } from '../types'

export const  ALL_CTX: readonly StoryNodeContext[] = ['chat', 'world', 'meta_event', 'trigger']
export const STORY_CTX: readonly StoryNodeContext[] = ['chat', 'world', 'meta_event']
export const WORLD_META_CTX: readonly StoryNodeContext[] = ['world', 'meta_event', 'trigger']
export const WORLD_ONLY_CTX: readonly StoryNodeContext[] = ['world']
export const CHAT_WORLD_CTX: readonly StoryNodeContext[] = ['chat', 'world']
