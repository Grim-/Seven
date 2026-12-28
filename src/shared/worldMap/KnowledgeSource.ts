import type { RegisteredExtension } from '../extensions/registry'
import type { MapReader } from './MapReader'
import type { WorldMapKnowledge } from './WorldMapKnowledge'

/** One way a reader comes to know something of a world's maps. It adds to what they know; it never takes away. */
export interface KnowledgeSource extends RegisteredExtension {
  readonly id: string
  readonly order: number
  /** What it adds, in a few words, for agents and the sources list. */
  describe(): string
  gather(reader: MapReader, into: WorldMapKnowledge): void
}
