import type { MapTransform } from '../graphTypes'
import type { CellChange } from '../game/cellEdits'
import type { MapGraph } from '../mapGraphs'
import type { MapData, Tileset } from '../maps'
import type { OutlineLayers } from '../mapLayers'
import type { MapRef } from './mapRef'

/** A graph applied to a stored map, as the studios ask for it. */
export interface GraphApply {
  target: MapRef
  graph: MapGraph
  /** The complete map it goes into (the one holding the selected layer); left out, the map's only one, else a new one. */
  into?: string
  /** Everything else in the complete map it goes into is cleared; the map's other complete maps stay. */
  clear?: boolean
  /** Its top-left goes on this tile of the complete map (a stamp); left out, it is the complete map's land, from tile 0,0 on. The map grows to hold it either way. */
  at?: { column: number; row: number }
  /** Turned, mirrored and scaled first (a stamp of a graph that makes a map). */
  transform?: MapTransform
  /** When stamping onto an existing map, skip liquid/water cells from the stamp and blend land seamlessly into the underlying map. */
  ignoreWater?: boolean
  /** Optional base64-encoded PNG bytes keyed by asset id for non-PNG pictures decoded by the window before applying in the engine. */
  pictures?: Record<string, string>
  label: string
  tileset?: Tileset
}

/** A stored map as it was when a change started: its outline, and its layers kept by chunk (their chunks and cells). */
export interface RecordedOutline {
  map: MapData
  layers: OutlineLayers
}

/** A change made to a stored map, kept so it can be taken back: what it replaced, and the cells it took away. */
export interface AppliedChange {
  /** The record that takes it back (`maps.undoChange`), until dropped (`maps.dropChange`). */
  undo: string
  /** The map as it was before. */
  before: RecordedOutline
  /** The map as saved after. */
  after: RecordedOutline
  /** The cells it took away and made. */
  cells: CellChange
}
