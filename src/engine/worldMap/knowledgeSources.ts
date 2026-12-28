import { ExtensionRegistry } from '@shared/extensions/registry'
import type { KnowledgeSource } from '@shared/worldMap/KnowledgeSource'

/** Every way a reader comes to know something of a world's maps; each source is one file in `sources/`. */
export const knowledgeSources = new ExtensionRegistry<KnowledgeSource>('knowledgeSources')
