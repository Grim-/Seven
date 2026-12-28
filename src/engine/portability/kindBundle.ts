import path from 'node:path'
import type { PortableFileMeta } from '@shared/portability'
import { kindNamed } from '../library/kinds'
import type { ArchiveFile, DecodedPayload } from './codec'

export function decodeKindBundle(manifest: unknown, archive: ArchiveFile): DecodedPayload | null {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return null
  const raw = manifest as Record<string, unknown>
  const k = typeof raw.kind === 'string' ? kindNamed(raw.kind) : undefined
  if (!k?.readBundle) return null
  const files: PortableFileMeta[] = []
  const fileData = new Map<string, Buffer>()
  const byPath = new Map<string, string>()
  const file = (ref: string): string | null => {
    const rel = path.posix.normalize(ref.replace(/\\/g, '/')).replace(/^(\.\/)+/, '')
    const known = byPath.get(rel)
    if (known) return known
    const buf = archive(rel)
    if (!buf) return null
    const id = `a_bundle${files.length}`
    byPath.set(rel, id)
    files.push({ id, name: path.posix.basename(rel), size: buf.length })
    fileData.set(id, buf)
    return id
  }
  const read = k.readBundle(raw, file)
  return {
    version: 3,
    protection: 'none',
    savedAt: Date.now(),
    about: { kind: k.kind, label: k.label, title: read.title, also: [] },
    body: { entries: [{ kind: k.kind, id: read.title, title: read.title, value: read.value, isDependency: false }], text: null, files },
    fileData
  }
}
