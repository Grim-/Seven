import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'

/** Reads the tags of one kind of thing a Logic Board can hold, keyed by its port type id (`entity`, `item`, `world`…). */
export interface LogicTagReader extends RegisteredExtension {
  /** The port type whose values it reads. */
  readonly id: string
  read(id: string, ctx: { worldId: string }): string[]
}

export const logicTagReaderRegistry = new ExtensionRegistry<LogicTagReader>('logic tag readers')
