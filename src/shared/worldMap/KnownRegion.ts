/** A region the reader knows: its borders and name, and its ground when they have seen it or a chart shows it. */
export interface KnownRegion {
  key: string
  /** Its ground is known, not only its borders and name. */
  ground: boolean
}
