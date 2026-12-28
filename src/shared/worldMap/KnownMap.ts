/** A map the reader knows of: they can open it, and see all of it only once something reveals it. */
export interface KnownMap {
  map: string
  /** Revealed whole (a chart), not only the parts the reader has found. */
  revealed: boolean
}
