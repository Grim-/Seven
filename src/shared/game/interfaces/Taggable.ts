import { hasMethods } from './hasMethods'

/** Holds its own tags, which can be added and removed. */
export interface Taggable {
  tags(): string[]
  hasTag(tag: string): boolean
  addTag(tag: string): boolean
  removeTag(tag: string): boolean
}

export const isTaggable = <T>(value: T): value is T & Taggable => hasMethods(value, 'tags', 'hasTag', 'addTag', 'removeTag')
