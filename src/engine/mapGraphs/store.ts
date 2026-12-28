import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { toId } from '@shared/ids'
import { cleanMapGraph, type MapGraph } from '@shared/mapGraphs'
import { ToolError } from '../tools/types'
import { readJson, writeJson } from '../util/fs'
import { paths } from '../util/paths'

/** Saved map generator graphs (`paths.data/mapgraphs/<id>.json`). */
class MapGraphStore extends EventEmitter {
  private dir(): string {
    return path.join(paths.data, 'mapgraphs')
  }

  /** The file a saved graph is kept in (for backups). */
  file(id: string): string {
    return path.join(this.dir(), `${id}.json`)
  }

  list(): MapGraph[] {
    const dir = this.dir()
    if (!fs.existsSync(dir)) return []
    const out: MapGraph[] = []
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith('.json')) continue
      const graph = cleanMapGraph(readJson<unknown>(path.join(dir, entry), null), entry.slice(0, -5))
      if (graph) out.push(graph)
    }
    return out.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
  }

  has(id: string): boolean {
    const clean = id.trim()
    return Boolean(clean && fs.existsSync(this.file(clean)))
  }

  get(id: string): MapGraph | null {
    const clean = id.trim()
    if (!clean || !fs.existsSync(this.file(clean))) return null
    return cleanMapGraph(readJson<unknown>(this.file(clean), null), clean)
  }

  save(raw: unknown): MapGraph {
    const graph = cleanMapGraph(raw)
    if (!graph) throw new ToolError('Invalid map graph.')
    const id = graph.id && !graph.id.startsWith('builtin:') ? graph.id : `mapgraph_${toId(graph.name) || 'graph'}_${Date.now().toString(36)}`
    const saved: MapGraph = { ...graph, id, updatedAt: Date.now() }
    fs.mkdirSync(this.dir(), { recursive: true })
    writeJson(this.file(id), saved)
    this.emit('changed')
    return saved
  }

  remove(id: string): boolean {
    const fp = this.file(id)
    if (!fs.existsSync(fp)) return false
    fs.unlinkSync(fp)
    this.emit('changed')
    return true
  }
}

export const mapGraphStore = new MapGraphStore()
