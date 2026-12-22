/** What kind of value a payload field holds, so editors and agents can offer the right control. */
export type PayloadFieldKind = 'number' | 'text' | 'flag' | 'entity' | 'template' | 'list' | 'record'

/** One declared field of a signal payload. Entity fields hold the entity's uid. */
export interface PayloadField {
  kind: PayloadFieldKind
  label: string
  description: string
  default: unknown
  templateKind?: string
}
