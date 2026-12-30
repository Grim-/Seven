import type { MapValue } from '@shared/graphTypes'
import type { MapTileLook, MapTileReport } from '@shared/mapGen/tileReport'
import type { BlendTable } from '@shared/tilesetBlend'
import type { TileReportRequest, TileReportResponse } from './tileReportWorker'

/** A finished map to report on, and how it is drawn. */
export interface TileReportJob {
  map: MapValue
  look: MapTileLook
  table: BlendTable | null
  done(report: MapTileReport): void
  failed(err: Error): void
}

/** The part of a Worker the reporter uses (tests give their own). */
export type TileReportPort = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>

const startWorker = (): TileReportPort => new Worker(new URL('./tileReportWorker.ts', import.meta.url), { type: 'module' })

const NO_CODES = new Int32Array(0)

/** The map with only what drawing its tiles reads, so nothing else it holds is copied to the worker. */
const drawnPart = (map: MapValue): MapValue => ({
  ...map,
  channels: {},
  categories: {},
  collections: {},
  biome: { id: NO_CODES, main: NO_CODES },
  attachments: { edgeTile: map.attachments.edgeTile }
})

/**
 * Works out finished maps' tile reports in a worker, one at a time: a job given while one runs waits, and only the
 * newest waiting is run. The blend table is sent only when it changes.
 */
export class TileReporter {
  private worker: TileReportPort | null = null
  private table: BlendTable | null = null
  private running: TileReportJob | null = null
  private waiting: TileReportJob | null = null

  constructor(private readonly start: () => TileReportPort = startWorker) {}

  report(job: TileReportJob): void {
    if (this.running) this.waiting = job
    else this.send(job)
  }

  /** Stops, and frees the worker. */
  dispose(): void {
    this.worker?.terminate()
    this.worker = null
    this.table = null
    this.running = null
    this.waiting = null
  }

  private send(job: TileReportJob): void {
    this.running = job
    const worker = (this.worker ??= this.open())
    if (job.table !== this.table) {
      this.table = job.table
      worker.postMessage({ kind: 'table', table: job.table } satisfies TileReportRequest)
    }
    worker.postMessage({ kind: 'report', map: drawnPart(job.map), look: job.look } satisfies TileReportRequest)
  }

  private open(): TileReportPort {
    const worker = this.start()
    worker.onmessage = (event: MessageEvent<TileReportResponse>) => {
      const msg = event.data
      this.settle((job) => (msg.kind === 'done' ? job.done(msg.report) : job.failed(new Error(msg.message))))
    }
    worker.onerror = (event) => {
      worker.terminate()
      this.worker = null
      this.table = null
      this.settle((job) => job.failed(new Error(event.message || 'The tile check worker crashed')))
    }
    return worker
  }

  /** Ends the running job, unless a newer one makes its answer out of date, and runs the newest waiting. */
  private settle(end: (job: TileReportJob) => void): void {
    const job = this.running
    const next = this.waiting
    this.running = null
    this.waiting = null
    if (next) this.send(next)
    else if (job) end(job)
  }
}
