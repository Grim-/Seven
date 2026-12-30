/// <reference lib="webworker" />
import type { MapValue } from '@shared/graphTypes'
import { mapTileReport, type MapTileLook, type MapTileReport } from '@shared/mapGen/tileReport'
import type { BlendTable } from '@shared/tilesetBlend'

export type TileReportRequest =
  /** The blend table the reports after it are worked out with; sent only when it changes. */
  | { kind: 'table'; table: BlendTable | null }
  | { kind: 'report'; map: MapValue; look: MapTileLook }

export type TileReportResponse = { kind: 'done'; report: MapTileReport } | { kind: 'error'; message: string }

let table: BlendTable | null = null

self.onmessage = (event: MessageEvent<TileReportRequest>) => {
  const msg = event.data
  if (msg.kind === 'table') {
    table = msg.table
    return
  }
  try {
    self.postMessage({ kind: 'done', report: mapTileReport(msg.map, msg.look, table) } satisfies TileReportResponse)
  } catch (err) {
    self.postMessage({ kind: 'error', message: err instanceof Error ? err.message : String(err) } satisfies TileReportResponse)
  }
}
