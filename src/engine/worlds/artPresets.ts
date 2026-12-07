import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { cleanArtLayerPreset, type ArtLayerPreset } from '@shared/game/storyboards'
import { toId } from '@shared/ids'
import { ToolError } from '../tools/types'
import { readJson, writeJson } from '../util/fs'
import { paths } from '../util/paths'

const DIR_NAME = 'art-layer-presets'

class ArtPresetStore extends EventEmitter {
  private dir(): string {
    return path.join(paths.data, DIR_NAME)
  }

  private file(id: string): string {
    return path.join(this.dir(), `${id}.json`)
  }

  list(): ArtLayerPreset[] {
    const dir = this.dir()
    if (!fs.existsSync(dir)) return []
    const out: ArtLayerPreset[] = []
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith('.json')) continue
      const fallbackId = entry.slice(0, -5)
      const raw = readJson<unknown>(path.join(dir, entry), null)
      const cleaned = cleanArtLayerPreset(raw, fallbackId)
      if (cleaned) out.push({ ...cleaned, builtin: undefined })
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt)
  }

  save(raw: unknown, previousId?: string | null): ArtLayerPreset {
    const cleaned = cleanArtLayerPreset(raw, previousId ?? undefined)
    if (!cleaned) throw new ToolError('Invalid art layer preset data.')
    const id = cleaned.id.startsWith('builtin_') ? `custom_${toId(cleaned.name) || Date.now().toString(36)}` : cleaned.id
    const finalPreset: ArtLayerPreset = { ...cleaned, id, builtin: undefined, updatedAt: Date.now() }
    const dir = this.dir()
    fs.mkdirSync(dir, { recursive: true })
    if (previousId && previousId !== finalPreset.id) {
      const oldFile = this.file(previousId)
      if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile)
    }
    writeJson(this.file(finalPreset.id), finalPreset)
    this.emit('changed')
    return finalPreset
  }

  remove(id: string): boolean {
    const fp = this.file(id)
    if (!fs.existsSync(fp)) return false
    fs.unlinkSync(fp)
    this.emit('changed')
    return true
  }
}

export const artPresets = new ArtPresetStore()
