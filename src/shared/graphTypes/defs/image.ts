import { registerGraphType } from '../types'
import type { GraphValue } from '../values'

/** The type of a picture in the library, carried by its file id: a node that works on its pixels reads them itself. */
export const IMAGE_TYPE = 'image'

/** A picture by its file id ('' for none picked). */
export const imageValue = (id: string): GraphValue => ({ kind: 'ref', refType: IMAGE_TYPE, id })

/** The file id of the picture a value names; '' when it names none. */
export const imageIdOf = (value: GraphValue | null | undefined): string => (value?.kind === 'ref' && value.refType === IMAGE_TYPE ? value.id : '')

registerGraphType({
  id: IMAGE_TYPE,
  label: 'Image',
  domain: 'ref',
  discrete: true,
  fieldable: false,
  widget: IMAGE_TYPE,
  tone: 'sky',
  family: 'Visuals & Curves',
  order: 63,
  inline: (raw) => (typeof raw === 'string' && raw.trim() ? imageValue(raw.trim()) : null),
  stored: (value) => imageIdOf(value),
  describe: (value) => (imageIdOf(value) ? 'A picture' : 'No picture')
})
