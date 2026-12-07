import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { toId } from '@shared/ids'
import { BUILTIN_VFX_PREFABS, builtinVfxPrefab, cleanVfxPrefab, type VfxPrefab } from '@shared/vfx'
import { ToolError } from '../tools/types'
import { readJson, writeJson } from '../util/fs'
import { paths } from '../util/paths'

const DIR_NAME = 'vfx'

/**
 * Dedicated non-Kind vault store for reusable VFX Prefabs (`paths.data/vfx/<id>.json`).
 * Intentionally NOT a Data Kind so complex VFX packs never pollute global search or the Data Rail.
 */
class VfxStore extends EventEmitter {
  private dir(): string {
    return path.join(paths.data, DIR_NAME)
  }

  private file(id: string): string {
    return path.join(this.dir(), `${id}.json`)
  }

  listCustom(): VfxPrefab[] {
    const dir = this.dir()
    if (!fs.existsSync(dir)) return []
    const out: VfxPrefab[] = []
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith('.json')) continue
      const fallbackId = entry.slice(0, -5)
      const raw = readJson<unknown>(path.join(dir, entry), null)
      const cleaned = cleanVfxPrefab(raw, fallbackId)
      if (cleaned) out.push({ ...cleaned, builtin: undefined })
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt)
  }

  /** Returns all prefabs (custom overrides take precedence over built-ins with the same ID). */
  list(): VfxPrefab[] {
    const custom = this.listCustom()
    const customById = new Map(custom.map((p) => [p.id, p]))
    const merged: VfxPrefab[] = [...custom]
    for (const b of BUILTIN_VFX_PREFABS) {
      if (!customById.has(b.id)) merged.push(b)
    }
    return merged
  }

  isCustom(id: string): boolean {
    const cleanId = id.trim()
    return Boolean(cleanId && fs.existsSync(this.file(cleanId)))
  }

  get(id: string): VfxPrefab | null {
    const cleanId = id.trim()
    if (!cleanId) return null
    const fp = this.file(cleanId)
    if (fs.existsSync(fp)) {
      const cleaned = cleanVfxPrefab(readJson<unknown>(fp, null), cleanId)
      if (cleaned) return { ...cleaned, builtin: undefined }
    }
    return builtinVfxPrefab(cleanId)
  }

  save(raw: unknown, previousId?: string | null): VfxPrefab {
    const cleaned = cleanVfxPrefab(raw, previousId ?? undefined)
    if (!cleaned) throw new ToolError('Invalid VFX prefab data.')
    const id = cleaned.id || `vfx_${toId(cleaned.name) || Date.now().toString(36)}`
    const finalPrefab: VfxPrefab = { ...cleaned, id, builtin: undefined, updatedAt: Date.now() }
    const dir = this.dir()
    fs.mkdirSync(dir, { recursive: true })
    if (previousId && previousId !== finalPrefab.id) {
      const oldFile = this.file(previousId)
      if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile)
    }
    writeJson(this.file(finalPrefab.id), finalPrefab)
    this.emit('changed')
    return finalPrefab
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
