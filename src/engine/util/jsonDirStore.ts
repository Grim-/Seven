import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { toId } from '@shared/ids'
import { ToolError } from '../tools/types'
import { readJson, writeJson } from './fs'
import { paths } from './paths'

interface StoredItem {
  id: string
  name: string
  builtin?: boolean
  updatedAt: number
}

/**
 * A vault folder of small reusable JSON entries (`paths.data/<dir>/<id>.json`) that are not Data Kinds:
 * presets, rigs and similar library stores. Emits `changed` after every write or delete.
 */
export class JsonDirStore<T extends StoredItem> extends EventEmitter {
  constructor(
    private readonly dirName: string,
    private readonly clean: (raw: unknown, fallbackId?: string) => T | null,
    private readonly what: string
  ) {
    super()
  }

  private dir(): string {
    return path.join(paths.data, this.dirName)
  }

  private file(id: string): string {
    return path.join(this.dir(), `${id}.json`)
  }

  list(): T[] {
    const dir = this.dir()
    if (!fs.existsSync(dir)) return []
    const out: T[] = []
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith('.json')) continue
      const fallbackId = entry.slice(0, -5)
      const cleaned = this.clean(readJson<unknown>(path.join(dir, entry), null), fallbackId)
      if (cleaned) out.push({ ...cleaned, builtin: undefined })
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt)
  }

  save(raw: unknown, previousId?: string | null): T {
    const cleaned = this.clean(raw, previousId ?? undefined)
    if (!cleaned) throw new ToolError(`Invalid ${this.what} data.`)
    const id = !cleaned.id || cleaned.builtin || cleaned.id.startsWith('builtin_')
      ? `custom_${toId(cleaned.name) || Date.now().toString(36)}`
      : cleaned.id
    const final: T = { ...cleaned, id, builtin: undefined, updatedAt: Date.now() }
    fs.mkdirSync(this.dir(), { recursive: true })
    if (previousId && previousId !== final.id) {
      const oldFile = this.file(previousId)
      if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile)
    }
    writeJson(this.file(final.id), final)
    this.emit('changed')
    return final
  }

  remove(id: string): boolean {
    const fp = this.file(id)
    if (!fs.existsSync(fp)) return false
    fs.unlinkSync(fp)
    this.emit('changed')
    return true
  }
}
