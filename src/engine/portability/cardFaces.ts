import fs from 'node:fs'
import path from 'node:path'
import { appFolder } from '../install/paths'
import type { Kind } from '../library/kinds'

const TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml'
}

const GENERIC = 'generic'
const cache = new Map<string, string | null>()

export function cardFacesFolder(): string {
  return path.join(appFolder(), 'cardFaces')
}

function readFace(base: string): string | null {
  for (const [ext, mime] of Object.entries(TYPES)) {
    const file = path.join(cardFacesFolder(), `${base}${ext}`)
    try {
      if (!fs.existsSync(file)) continue
      return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`
    } catch {
      continue
    }
  }
  return null
}

export function kindCardFace(k: Kind): string | null {
  const key = k.cardFace || k.kind
  const known = cache.get(key)
  if (known !== undefined) return known
  const found = readFace(key) ?? (key === GENERIC ? null : readFace(GENERIC))
  cache.set(key, found)
  return found
}

export function forgetCardFaces(): void {
  cache.clear()
}
