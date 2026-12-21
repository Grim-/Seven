import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { toId } from '@shared/ids'
import '@shared/vfx/load'
import { builtinVfxGraph, vfxRecipeRegistry } from '@shared/extensions/vfx/recipes'
import { cleanVfxGraph, isVfxGraph, type VfxGraph } from '@shared/vfxGraphs'
import { ToolError } from '../tools/types'
import { readJson, writeJson } from '../util/fs'
import { paths } from '../util/paths'

const DIR_NAME = 'vfx'

/**
 * Dedicated non-Kind vault store for reusable VFX prefabs, kept as VFX graphs (`paths.data/vfx/<id>.json`).
 * Intentionally NOT a Data Kind so complex VFX packs never pollute global search or the Data Rail.
 * Built-ins are the registered VFX recipes; a saved graph with a recipe's id takes its place.
 */
class VfxStore extends EventEmitter {
  dir(): string {
    return path.join(paths.data, DIR_NAME)
  }

  file(id: string): string {
    return path.join(this.dir(), `${id}.json`)
  }

  /** Every `.json` file in the folder: its id and what it holds. */
  private files(): Array<{ id: string; file: string; raw: unknown }> {
    const dir = this.dir()
    if (!fs.existsSync(dir)) return []
    return fs
      .readdirSync(dir)
      .filter((entry) => entry.endsWith('.json'))
      .map((entry) => ({ id: entry.slice(0, -5), file: path.join(dir, entry), raw: readJson<unknown>(path.join(dir, entry), null) }))
  }

  listCustom(): VfxGraph[] {
    return this.files()
      .flatMap(({ id, raw }) => cleanVfxGraph(raw, id) ?? [])
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }

  /** Files saved before prefabs were graphs, which `engine/conversions/defs/vfxPrefabsToGraphs.ts` upgrades. */
  listLegacy(): Array<{ id: string; file: string; raw: unknown }> {
    return this.files().filter((f) => f.raw !== null && !isVfxGraph(f.raw))
  }

  /** Returns all graphs (saved ones take precedence over built-in recipes with the same id). */
  list(): VfxGraph[] {
    const custom = this.listCustom()
    const customIds = new Set(custom.map((g) => g.id))
    return [...custom, ...vfxRecipeRegistry.list().flatMap((r) => (customIds.has(r.id) ? [] : [r.build()]))]
  }

  /** Whether a file of this id is saved (a graph, or a prefab not upgraded yet). */
  isCustom(id: string): boolean {
    const cleanId = id.trim()
    return Boolean(cleanId && fs.existsSync(this.file(cleanId)))
  }

  /** The saved graph of this id, never a built-in. */
  getSaved(id: string): VfxGraph | null {
    const cleanId = id.trim()
    const fp = cleanId ? this.file(cleanId) : ''
    return fp && fs.existsSync(fp) ? cleanVfxGraph(readJson<unknown>(fp, null), cleanId) : null
  }

  get(id: string): VfxGraph | null {
    const cleanId = id.trim()
    return cleanId ? (this.getSaved(cleanId) ?? builtinVfxGraph(cleanId)) : null
  }

  save(raw: unknown, previousId?: string | null): VfxGraph {
    const cleaned = cleanVfxGraph(raw, previousId ?? undefined)
    if (!cleaned) throw new ToolError('Invalid VFX graph data.')
    const id = cleaned.id || `vfx_${toId(cleaned.name) || Date.now().toString(36)}`
    const graph: VfxGraph = { ...cleaned, id, updatedAt: Date.now() }
    fs.mkdirSync(this.dir(), { recursive: true })
    if (previousId && previousId !== graph.id) {
      const oldFile = this.file(previousId)
      if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile)
    }
    writeJson(this.file(graph.id), graph)
    this.emit('changed')
    return graph
  }

  /** Writes `graph` over the file of its id as it is, keeping its `updatedAt` (for upgrading saved files). */
  replace(graph: VfxGraph): void {
    writeJson(this.file(graph.id), graph)
    this.emit('changed')
  }

  remove(id: string): boolean {
    const fp = this.file(id)
    if (!fs.existsSync(fp)) return false
    fs.unlinkSync(fp)
    this.emit('changed')
    return true
  }
}

export const vfxStore = new VfxStore()
