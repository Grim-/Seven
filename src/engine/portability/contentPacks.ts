import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import yauzl, { type Entry as ZipEntry, type ZipFile } from 'yauzl'
import {
  CONTENT_PACKS_MANIFEST_URL,
  DEFAULT_CONTENT_PACKS,
  type ContentPackCatalog,
  CONTENT_PACKS_WORK_AREA,
  type ContentPackEntry
} from '@shared/contentPacks'
import { errorReport } from '@shared/problems'
import { countOn, MEGABYTES, megabytes, type WorkHandle } from '@shared/work'
import { engineWork } from '../util/work'
import { dataRoot } from '../util/paths'
import { readJson, writeJson } from '../util/fs'
import { noteFailure } from '../util/report'
import { data } from '../data/hub'
import { portabilityImport } from './index'

const TRACKING_FILE = path.join(dataRoot, 'starter-packs.json')
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.svg', '.mp4', '.webm'])

function cleanPackEntry(raw: unknown): ContentPackEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const id = typeof r.id === 'string' ? r.id.trim() : ''
  const name = typeof r.name === 'string' ? r.name.trim() : ''
  const url = typeof r.url === 'string' ? r.url.trim() : ''
  if (!id || !name || !url) return null
  const kind = r.kind === 'sevenpack' ? 'sevenpack' : 'art-zip'
  return {
    id,
    name,
    description: typeof r.description === 'string' ? r.description.trim() : '',
    kind,
    ...(typeof r.folder === 'string' && r.folder.trim() ? { folder: r.folder.trim() } : {}),
    ...(typeof r.fileCount === 'number' && Number.isFinite(r.fileCount) ? { fileCount: r.fileCount } : {}),
    ...(typeof r.bytes === 'number' && Number.isFinite(r.bytes) ? { bytes: r.bytes } : {}),
    url
  }
}

function readInstalledMap(): Record<string, number> {
  return readJson<Record<string, number>>(TRACKING_FILE, {})
}

function recordInstalled(packId: string): void {
  const map = readInstalledMap()
  map[`pack:${packId}`] = Date.now()
  writeJson(TRACKING_FILE, map)
}

function resolveAssetFolderId(folderPath: string): string | null {
  const clean = folderPath.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/|\/$/g, '')
  if (!clean) return null
  const normalized = clean.toLowerCase().startsWith('images/') ? clean : `images/${clean}`
  return data.pages.makeFolders(normalized)
}

export async function fetchContentPackCatalog(): Promise<ContentPackCatalog> {
  const installed = readInstalledMap()
  let entries: ContentPackEntry[] = DEFAULT_CONTENT_PACKS
  let source: 'remote' | 'fallback' = 'fallback'

  try {
    const res = await fetch(CONTENT_PACKS_MANIFEST_URL, {
      headers: { 'User-Agent': 'Seven-App' },
      signal: AbortSignal.timeout(8000)
    })
    if (res.ok) {
      const json = (await res.json()) as unknown
      const list = Array.isArray(json)
        ? json
        : json && typeof json === 'object' && Array.isArray((json as { packs?: unknown }).packs)
          ? (json as { packs: unknown[] }).packs
          : []
      const parsed = list.map(cleanPackEntry).filter((x): x is ContentPackEntry => x !== null)
      if (parsed.length > 0) {
        entries = parsed
        source = 'remote'
      }
    }
  } catch (err) {
    noteFailure(err, 'contentPacks', 'Could not fetch remote content packs manifest (using built-in list)')
  }

  return {
    source,
    manifestUrl: CONTENT_PACKS_MANIFEST_URL,
    packs: entries.map((p) => ({
      ...p,
      installedAt: installed[`pack:${p.id}`] ?? null
    }))
  }
}

async function downloadToFile(
  url: string,
  destPath: string,
  onChunk: (received: number, total: number | undefined) => void
): Promise<void> {
  const res = await fetch(url, { headers: { 'User-Agent': 'Seven-App' } })
  if (!res.ok) throw new Error(`Download failed (${res.status} ${res.statusText})`)
  const totalHeader = Number(res.headers.get('content-length') ?? '')
  const total = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : undefined
  if (!res.body) throw new Error('Empty response body from download server.')

  const out = fs.createWriteStream(destPath)
  const reader = res.body.getReader()
  let received = 0
  let lastEmit = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        received += value.byteLength
        if (!out.write(value)) {
          await new Promise<void>((resolve) => out.once('drain', resolve))
        }
        const now = Date.now()
        if (now - lastEmit >= 120) {
          lastEmit = now
          onChunk(received, total)
        }
      }
    }
    onChunk(received, total)
    await new Promise<void>((resolve, reject) => {
      out.end(() => resolve())
      out.on('error', reject)
    })
  } catch (err) {
    out.destroy()
    throw err
  }
}

function openZip(filePath: string): Promise<ZipFile> {
  return new Promise((resolve, reject) => {
    yauzl.open(filePath, { lazyEntries: true, autoClose: false }, (err, zip) => {
      if (err || !zip) reject(err ?? new Error('Could not open zip archive.'))
      else resolve(zip)
    })
  })
}

function readEntryBuffer(zip: ZipFile, entry: ZipEntry): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    zip.openReadStream(entry, (err, stream) => {
      if (err || !stream) {
        reject(err ?? new Error(`Could not read ${entry.fileName}`))
        return
      }
      const chunks: Buffer[] = []
      stream.on('data', (chunk: Buffer) => chunks.push(chunk))
      stream.on('error', reject)
      stream.on('end', () => resolve(Buffer.concat(chunks)))
    })
  })
}

async function importArtZip(
  zipPath: string,
  baseFolder: string,
  onItem: (current: number, total: number) => void
): Promise<number> {
  const zip = await openZip(zipPath)
  const total = zip.entryCount || 0
  let processed = 0
  let imported = 0

  return new Promise<number>((resolve, reject) => {
    const finish = (err?: Error) => {
      if (zip.isOpen) zip.close()
      if (err) reject(err)
      else resolve(imported)
    }

    zip.on('error', (err) => finish(err))
    zip.on('end', () => finish())
    zip.on('entry', (entry: ZipEntry) => {
      processed += 1
      const rawName = entry.fileName.replace(/\\/g, '/')
      if (rawName.endsWith('/') || rawName.startsWith('__MACOSX/')) {
        zip.readEntry()
        return
      }
      const ext = path.extname(rawName).toLowerCase()
      if (!IMAGE_EXTS.has(ext)) {
        zip.readEntry()
        return
      }
      void readEntryBuffer(zip, entry)
        .then((buf) => {
          const baseName = path.basename(rawName)
          const relDir = path.dirname(rawName)
          const cleanBase = baseFolder.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/|\/$/g, '')
          const baseTail = cleanBase.split('/').pop()?.toLowerCase() ?? ''
          const relParts = relDir && relDir !== '.' ? relDir.split('/').filter(Boolean) : []
          if (relParts.length && (relParts[0].toLowerCase() === baseTail || relParts[0].toLowerCase() === 'character-art')) {
            relParts.shift()
          }
          const folder = relParts.length ? `${cleanBase}/${relParts.join('/')}` : cleanBase
          const added = data.assets.registerBytes(baseName, buf, {
            tool: 'content-pack',
            sessionId: null,
            original: rawName
          })
          const folderId = folder ? resolveAssetFolderId(folder) : null
          if (folderId) data.assets.move(added.id, folderId)
          imported += 1
          onItem(processed, total)
          zip.readEntry()
        })
        .catch((err: unknown) => finish(err instanceof Error ? err : new Error(String(err))))
    })
    zip.readEntry()
  })
}

/** Downloads one pack into `tmpPath` and imports it, reported on `work` (megabytes downloaded, then files imported); gives how many it imported. */
async function installPack(pack: ContentPackEntry, tmpPath: string, work: WorkHandle): Promise<number> {
  work.phase('Downloading')
  const downloaded = countOn(work)
  await downloadToFile(pack.url, tmpPath, (receivedBytes, totalBytes) => downloaded(megabytes(receivedBytes), megabytes(totalBytes ?? pack.bytes ?? 0)))
  if (pack.kind === 'sevenpack') {
    work.recount(null, null)
    work.phase('Importing')
    const res = await portabilityImport({ source: { path: tmpPath }, defaultMode: 'skip', keepPicture: false, folder: pack.folder || 'Starter Packs' })
    return res.imported.length
  }
  work.recount('files', null)
  work.phase('Extracting')
  const imported = countOn(work)
  return importArtZip(tmpPath, pack.folder || `Starter Art/${pack.name}`, (current, total) => {
    work.phase('Importing')
    imported(current, total)
  })
}

/**
 * Installs these packs in turn, each reported as work on the pack (`CONTENT_PACKS_WORK_AREA`); a pack that fails is
 * routed to Problems by its work and listed in `failed`, and the rest go on.
 */
export async function installContentPacks(packIds: string[]): Promise<{ installed: string[]; importedFiles: number; failed: { id: string; error: string }[] }> {
  const catalog = await fetchContentPackCatalog()
  const byId = new Map(catalog.packs.map((p) => [p.id, p]))
  const installed: string[] = []
  const failedList: { id: string; error: string }[] = []
  let importedFiles = 0

  for (const id of packIds) {
    const pack = byId.get(id)
    if (!pack) {
      failedList.push({ id, error: 'Pack not found in catalog.' })
      continue
    }
    const ext = pack.kind === 'sevenpack' ? '.sevenpack' : '.zip'
    const tmpPath = path.join(os.tmpdir(), `seven-pack-${pack.id}-${Date.now()}${ext}`)
    try {
      importedFiles += await engineWork.run(
        { label: `Installing ${pack.name}`, area: CONTENT_PACKS_WORK_AREA, unit: MEGABYTES, ...(pack.bytes ? { total: megabytes(pack.bytes) } : {}), subject: pack.id },
        (work) => installPack(pack, tmpPath, work)
      )
      recordInstalled(pack.id)
      installed.push(pack.id)
    } catch (err) {
      // Its work has routed it to Problems; the caller is told which packs failed.
      failedList.push({ id: pack.id, error: errorReport(err).message })
    } finally {
      if (fs.existsSync(tmpPath)) {
        try {
          fs.rmSync(tmpPath, { force: true })
        } catch (err) {
          noteFailure(err, 'contentPacks', `Could not remove temp pack file ${tmpPath}`)
        }
      }
    }
  }

  return { installed, importedFiles, failed: failedList }
}
