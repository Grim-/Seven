import type { JsonSchema } from './schema'

/**
 * A field that takes the id of something people make. A chat keeps its tools as they were when it began, so a fixed choice
 * would refuse whatever was made since: the ids are listed to pick from, and the tool itself says when one does not exist.
 */
export function knownIds(description: string, ids: string[], nullable = false): JsonSchema {
  return {
    type: nullable ? ['string', 'null'] : 'string',
    description: ids.length ? `${description}. Known so far: ${ids.join(', ')}` : description
  }
}
