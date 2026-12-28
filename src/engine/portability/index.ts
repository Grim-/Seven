import { kindCardFace } from './cardFaces'
import { parseStoryRecipe } from '@shared/graphTypes/storyRecipeDsl'
import { parseLogicRecipe } from '@shared/graphTypes/logicRecipeDsl'
import fs from 'node:fs'
import path from 'node:path'
import type { CarryAbout } from '@shared/carry'
import {
  sanitizeFileName,
  type KindPortabilityOption,
  type PortableConflictResolution,
  type PortableEntryRecord,
  type PortableExportItemSpec,
  type PortableExportRequest,
  type PortableExportResult,
  type PortableImportEntryResult,
  type PortableImportRequest,
  type PortableImportResult,
  type PortablePeekItem,
  type PortablePeekResult,
  type PortableSource
} from '@shared/portability'
import { data } from '../data/hub'
import { secure } from '../util/secure'
import { writeUserFile } from '../util/fs'
import { USER, kindNamed, type Kind } from '../library/kinds'
import { decodeKindBundle } from './kindBundle'
import { resolveIncludes } from '../library/includes'
import { assetsIn, carriedFilesOf, freeName, swapAssets, withFilesInline, type EntryFiles } from '../library/packing'
import { writeZipFile } from './archive'
import { fileArrived, freshFiles } from '../data/filing'
import { placeIn } from '../data/placement'
import { isPng } from '../carry/png'
import {
  decodeBundleArchive,
  decodeCardPng,
  decodeJsonEnvelope,
  encodeBundleArchive,
  encodeCardPng,
  encodeJsonExport,
  isPortableJsonEnvelope,
  peekBundleArchive,
  peekCardPng,
  peekJsonEnvelope,
  type DecodedPayload,
  type LooseFile,
  type PeekHeader
} from './codec'
import { buildCarryAbout, collectPortableBundle, estimatePortableBundle, isPortableKind } from './pack'
import { fromReleased } from './released'
import { readPortabilityPrefs } from './prefs'
import { ImportPlace, folderName, usersOf } from './placement'
import { looseFiles } from './loose'
import { tags as tagStore } from '../library/tags'
import { cleanMapGraph } from '@shared/mapGraphs'
import { looksLikeVfxRecipe, parseMapRecipeDsl, parseVfxRecipe } from '@shared/graphTypes'
import { vfxNodeRegistry } from '@shared/extensions/vfx/nodes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { fileKind, folderKind } from '../library/defs/content'
import type { WorkHandle } from '@shared/work'
import { engineWork } from '../util/work'

export interface PortableKindSummary {
  kind: string
  label: string
  plural: string
  face : string | undefined
  exportable: boolean
  importable: boolean
  preferBundle: boolean
  bundleNote: string | null
  options: KindPortabilityOption[]
  defaultFace: string | null
  entries: { id: string; title: string; summary: string; face: string | null }[]
}

export function portabilityDescribeKind(kindName: string): PortableKindSummary {
  const k = kindNamed(kindName)
  if (!k) throw new Error(`Unknown kind "${kindName}".`)
  const hits = (k.exportEntries ? k.exportEntries() : k.search('', 10_000, USER)).filter((h) => !k.isGenerated?.(h.id))
  return {
    kind: k.kind,
    label: k.label,
    plural: k.plural,
    face : k.cardFace,
    exportable: k.exportable && k.portability?.canExport !== false,
    importable: isPortableKind(k),
    preferBundle: Boolean(k.portability?.preferBundle),
    bundleNote: k.portability?.bundleNote ?? null,
    options: k.portability?.options ?? [],
    defaultFace: kindCardFace(k),
    entries: hits.map((h) => ({ id: h.id, title: h.title, summary: k.line(h.id, USER), face: k.image?.(h.id) ?? null }))
  }
}

export function portabilityEstimate(input: {
  items: PortableExportItemSpec[]
  text?: string | null
  includeDependencies: boolean
  format: PortableExportRequest['format']
}) {
  return estimatePortableBundle(input)
}

function renderEntryMarkdown(k: Kind, id: string): string | null {
  if (!k.exportable) return null
  const own = k.export?.(id, USER)
  const raw = own?.markdown?.trim() ? own.markdown : k.card(id, USER)
  const resolved = resolveIncludes(raw).trim()
  return resolved || null
}

export function portabilityMarkdown(input: {
  items: PortableExportItemSpec[]
  text?: string | null
  includeDependencies: boolean
}): { markdown: string; count: number; skipped: number } {
  if (!input.items.length) {
    const clean = input.text ?? ''
    return { markdown: clean, count: clean.trim() ? 1 : 0, skipped: 0 }
  }
  const ordered: { kind: string; id: string }[] = input.includeDependencies
    ? (() => {
        const bundle = collectPortableBundle(input.items, true)
        const roots = bundle.entries.filter((e) => !e.isDependency)
        const deps = bundle.entries.filter((e) => e.isDependency)
        return [...roots, ...deps].map((e) => ({ kind: e.kind, id: e.id }))
      })()
    : input.items.map((i) => ({ kind: i.kind, id: i.id }))

  const sections: string[] = []
  let skipped = 0
  for (const item of ordered) {
    const k = kindNamed(item.kind)
    if (!k) {
      skipped += 1
      continue
    }
    const md = renderEntryMarkdown(k, item.id)
    if (md) sections.push(md)
    else skipped += 1
  }
  return { markdown: sections.join('\n\n---\n\n'), count: sections.length, skipped }
}

function resolvePicturePng(pictureId?: string | null, framedBase64?: string | null): Buffer {
  if (framedBase64) {
    const clean = framedBase64.replace(/^data:image\/png;base64,/, '')
    const bytes = Buffer.from(clean, 'base64')
    if (!isPng(bytes)) throw new Error('The framed card image is not a valid PNG.')
    return bytes
  }
  if (!pictureId) throw new Error('Choose a PNG picture to carry the export.')
  const meta = data.assets.get(pictureId)
  const bytes = data.assets.readBytes(meta)
  if (!isPng(bytes)) throw new Error(`${meta.name} is not a PNG picture.`)
  return bytes
}

function uniqueOutputFile(dir: string, subDir: string, baseName: string, ext: string, used: Set<string>): string {
  const folder = subDir ? path.join(dir, sanitizeFileName(subDir)) : dir
  const stem = sanitizeFileName(baseName, 'export')
  let candidate = path.join(folder, `${stem}${ext}`)
  for (let n = 2; used.has(candidate.toLowerCase()) || fs.existsSync(candidate); n++) {
    candidate = path.join(folder, `${stem}_${n}${ext}`)
  }
  used.add(candidate.toLowerCase())
  return candidate
}

/**
 * Writes one export into `outPath` and gives its size. A bundle is written a file at a time, its entries' files (a
 * map's chunks) read only as each is written; a card or a JSON export is one document, so their files go inside their
 * entries (`withFilesInline`).
 */
function encodeOne(args: {
  format: PortableExportRequest['format']
  protection: PortableExportRequest['protection']
  password?: string
  about: CarryAbout
  entries: PortableEntryRecord[]
  entryFiles: ReadonlyMap<number, EntryFiles>
  text: string | null
  files: { meta: { id: string; name: string; size: number }; data: Buffer }[]
  pictureId?: string | null
  framedBase64?: string | null
}, outPath: string, work: WorkHandle): number {
  work.phase(path.basename(outPath))
  if (args.format === 'bundle') {
    return writeZipFile(outPath, (zip) =>
      encodeBundleArchive(
        {
          about: args.about,
          entries: args.entries,
          text: args.text,
          files: args.files,
          protection: args.protection,
          password: args.password,
          entryFiles: args.entryFiles
        },
        zip
      ),
      () => work.step()
    )
  }
  const entries = args.entries.map((e, i) => ({ ...e, value: withFilesInline(e.value, args.entryFiles.get(i) ?? null) }))
  const buf =
    args.format === 'card'
      ? encodeCardPng({
          png: resolvePicturePng(args.pictureId, args.framedBase64),
          about: args.about,
          entries,
          text: args.text,
          files: args.files,
          protection: args.protection,
          password: args.password
        })
      : encodeJsonExport({
          about: args.about,
          entries,
          text: args.text,
          files: args.files,
          protection: args.protection,
          password: args.password
        })
  writeUserFile(outPath, buf)
  work.step()
  return buf.length
}

/** Writes an export, reported as work in files (a bundle's counted as it goes); a failure is thrown on to the caller, which routes it. */
export function portabilityExport(req: PortableExportRequest): PortableExportResult {
  return engineWork.runNow({ label: 'Exporting', area: 'library', unit: 'files' }, (work) => exportWith(req, work), true)
}

function exportWith(req: PortableExportRequest, work: WorkHandle): PortableExportResult {
  const textOnly = !req.items.length
  if (textOnly && !req.text?.trim()) {
    throw new Error('Select at least one entry or enter text to export.')
  }
  if (req.format !== 'markdown' && req.protection === 'password' && !req.password) {
    throw new Error('Enter a password to protect this export.')
  }

  const ext =
    req.format === 'markdown'
      ? '.md'
      : req.format === 'card'
        ? '.png'
        : req.format === 'bundle'
          ? '.sevenpack'
          : '.json'

  if (textOnly || req.splitMode === 'single' || req.format === 'bundle') {
    if (req.format === 'markdown') {
      const rendered = portabilityMarkdown({
        items: req.items,
        text: req.text,
        includeDependencies: req.includeDependencies
      })
      if (!rendered.markdown.trim()) throw new Error('The selected items cannot be exported as Markdown.')
      const buf = Buffer.from(rendered.markdown, 'utf8')
      const outPath = req.outputPath.toLowerCase().endsWith(ext) ? req.outputPath : `${req.outputPath}${ext}`
      writeUserFile(outPath, buf)
      work.step()
      return {
        files: [outPath],
        entryCount: req.items.length,
        dependencyCount: Math.max(0, rendered.count - req.items.length),
        assetCount: 0,
        bytes: buf.length
      }
    }
    const collected = req.items.length ? collectPortableBundle(req.items, req.includeDependencies) : null
    const entries = collected?.entries ?? []
    const files = collected?.files ?? []
    const about = collected?.about ?? buildCarryAbout([], req.text ?? '', 0)
    const outPath = req.outputPath.toLowerCase().endsWith(ext) ? req.outputPath : `${req.outputPath}${ext}`
    const bytes = encodeOne(
      {
        format: req.format,
        protection: req.protection,
        password: req.password,
        about,
        entries,
        entryFiles: collected?.entryFiles ?? new Map(),
        text: req.items.length ? null : (req.text ?? ''),
        files,
        pictureId: req.pictureId,
        framedBase64: req.framedBase64
      },
      outPath,
      work
    )
    return {
      files: [outPath],
      entryCount: collected?.roots.length ?? 0,
      dependencyCount: entries.filter((e) => e.isDependency).length,
      assetCount: files.length,
      bytes
    }
  }

  const dir = req.outputPath
  const usedPaths = new Set<string>()
  const writtenFiles: string[] = []
  let totalBytes = 0
  let depCount = 0
  const seenAssetIds = new Set<string>()

  const groups: { key: string; subDir: string; fileBase: string; items: PortableExportItemSpec[] }[] =
    req.splitMode === 'kind'
      ? [...new Set(req.items.map((i) => i.kind))].map((kindName) => {
          const k = kindNamed(kindName)
          const rawBase = k?.plural ?? kindName
          return {
            key: kindName,
            subDir: '',
            fileBase: req.prefixKind ? `${kindName}_${rawBase}` : rawBase,
            items: req.items.filter((i) => i.kind === kindName)
          }
        })
      : req.items.map((spec) => {
          const k = kindNamed(spec.kind)
          const title = k?.title(spec.id) ?? spec.id
          return {
            key: `${spec.kind}/${spec.id}`,
            subDir: k?.plural ?? spec.kind,
            fileBase: req.prefixKind ? `${spec.kind}_${title}` : title,
            items: [spec]
          }
        })

  for (const g of groups) {
    if (req.format === 'markdown') {
      const rendered = portabilityMarkdown({
        items: g.items,
        includeDependencies: req.includeDependencies
      })
      if (!rendered.markdown.trim()) continue
      const buf = Buffer.from(rendered.markdown, 'utf8')
      const target = uniqueOutputFile(dir, g.subDir, g.fileBase, ext, usedPaths)
      writeUserFile(target, buf)
      work.step()
      writtenFiles.push(target)
      totalBytes += buf.length
      depCount += Math.max(0, rendered.count - g.items.length)
      continue
    }
    const collected = collectPortableBundle(g.items, req.includeDependencies)
    for (const f of collected.files) seenAssetIds.add(f.meta.id)
    depCount += collected.entries.filter((e) => e.isDependency).length
    const target = uniqueOutputFile(dir, g.subDir, g.fileBase, ext, usedPaths)
    totalBytes += encodeOne(
      {
        format: req.format,
        protection: req.protection,
        password: req.password,
        about: collected.about,
        entries: collected.entries,
        entryFiles: collected.entryFiles,
        text: null,
        files: collected.files,
        pictureId: req.pictureId,
        framedBase64: req.framedByKey?.[g.key] ?? req.framedBase64
      },
      target,
      work
    )
    writtenFiles.push(target)
  }

  return {
    files: writtenFiles,
    entryCount: req.items.length,
    dependencyCount: depCount,
    assetCount: seenAssetIds.size,
    bytes: totalBytes
  }
}

function looseFor(source: PortableSource, used: number, maxBytes: number): LooseFile | null {
  return 'path' in source ? looseFiles(source.path, { left: maxBytes - used }) : null
}

function readSourceBytes(source: PortableSource, maxBytes: number): { bytes: Buffer; ext: string; text: string | null } {
  if ('text' in source) {
    const buf = Buffer.from(source.text, 'utf8')
    const ext = source.name ? path.extname(source.name).toLowerCase() : '.json'
    return { bytes: buf, ext, text: source.text }
  }
  if ('path' in source) {
    if (fs.statSync(source.path).size > maxBytes) throw new Error(`${path.basename(source.path)} is over the unpack limit. Raise "Maximum unpacked size" in Settings to open it.`)
    const bytes = fs.readFileSync(source.path)
    return { bytes, ext: path.extname(source.path).toLowerCase(), text: null }
  }
  const meta = data.assets.metaFor(source.asset)
  if (!meta) throw new Error('That file could not be found in Seven.')
  return { bytes: data.assets.readBytes(meta), ext: path.extname(meta.name).toLowerCase(), text: null }
}

const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04])

/** A source that is a bundle on disk (by its name or its first bytes), opened where it is rather than read whole; null for any other. */
function archiveOnDisk(source: PortableSource): string | null {
  if (!('path' in source)) return null
  const ext = path.extname(source.path).toLowerCase()
  if (ext === '.sevenpack' || ext === '.zip') return source.path
  const head = Buffer.alloc(4)
  const fd = fs.openSync(source.path, 'r')
  try {
    return fs.readSync(fd, head, 0, 4, 0) === 4 && head.equals(ZIP_MAGIC) ? source.path : null
  } finally {
    fs.closeSync(fd)
  }
}

function looksLikeZip(bytes: Buffer, ext: string): boolean {
  return ext === '.sevenpack' || ext === '.zip' || (bytes.length >= 4 && bytes.subarray(0, 4).equals(ZIP_MAGIC))
}

function rawJsonTitle(raw: Record<string, unknown>, fallback: string): string {
  for (const k of ['title', 'name', 'label']) {
    if (typeof raw[k] === 'string' && raw[k].trim()) return raw[k].trim()
  }
  return fallback
}

/** Decodes an inline `data:image/...` URI into bytes + mime + extension, or null if not one. */
function decodeInlineImageUri(uri: string): { buf: Buffer; mime: string; ext: string } | null {
  const m = /^data:(image\/[a-zA-Z0-9.+-]+)(?:;(charset=[^;,]+))?(?:;(base64|utf8))?,(.*)$/s.exec(uri.trim())
  if (!m) return null
  const mime = m[1].toLowerCase()
  const encoding = (m[3] || '').toLowerCase()
  const payload = m[4]
  const buf = encoding === 'base64' ? Buffer.from(payload, 'base64') : Buffer.from(decodeURIComponent(payload), 'utf8')
  const ext = mime === 'image/svg+xml' ? 'svg' : mime.split('/')[1]?.replace(/[^a-z0-9]/g, '') || 'png'
  return { buf, mime, ext }
}

function guessImageMime(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase()
  if (ext === '.svg') return 'image/svg+xml'
  if (ext === '.webp') return 'image/webp'
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg'
  if (ext === '.gif') return 'image/gif'
  return 'image/png'
}

/** Deeply rewrites string asset alias references (`asset:alias`, `asset:alias#slice`, or exact `alias` / `alias#slice`) to placeholder vault IDs. */
function rewriteRecipeAssetRefs<T>(value: T, aliasToId: Map<string, string>): T {
  if (typeof value === 'string') {
    const stripped = value.startsWith('asset:') ? value.slice('asset:'.length) : value
    const hash = stripped.indexOf('#')
    const base = hash >= 0 ? stripped.slice(0, hash) : stripped
    const suffix = hash >= 0 ? stripped.slice(hash) : ''
    const mapped = aliasToId.get(base)
    return (mapped ? `${mapped}${suffix}` : value) as unknown as T
  }
  if (Array.isArray(value)) return value.map((v) => rewriteRecipeAssetRefs(v, aliasToId)) as unknown as T
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rewriteRecipeAssetRefs(v, aliasToId)])) as T
  }
  return value
}

/**
 * Resolves `[assets]` declared in a `.vfxrecipe` or `.maprecipe` (sidecar files beside the recipe on disk,
 * or inline `data:image/...` URIs) into portable file records + bytes and rewrites node references to placeholder IDs.
 */
function attachRecipeAssets(
  entries: PortableEntryRecord[],
  assets: Record<string, string> | undefined,
  source: PortableSource,
  sourceLabel: string,
  usedBytes: number,
  maxBytes: number
): { entries: PortableEntryRecord[]; files: { id: string; name: string; mime: string; size: number }[]; fileData: Map<string, Buffer> } {
  if (!assets || !Object.keys(assets).length) {
    return { entries, files: [], fileData: new Map() }
  }
  const loose = looseFor(source, usedBytes, maxBytes)
  const aliasToId = new Map<string, string>()
  const files: { id: string; name: string; mime: string; size: number }[] = []
  const fileData = new Map<string, Buffer>()
  let budgetLeft = Math.max(0, maxBytes - usedBytes)

  let idx = 0
  for (const [alias, ref] of Object.entries(assets)) {
    const placeholderId = `a_rcp${idx.toString(36)}`
    idx += 1
    let buf: Buffer
    let name: string
    let mime: string

    if (ref.trim().startsWith('data:image/')) {
      const decoded = decodeInlineImageUri(ref)
      if (!decoded) throw new Error(`Invalid inline image data URI for asset "${alias}" in "${sourceLabel}".`)
      if (decoded.buf.length > budgetLeft) throw new Error(`Inline image "${alias}" exceeds the import unpack size limit.`)
      budgetLeft -= decoded.buf.length
      buf = decoded.buf
      name = `${sanitizeFileName(alias) || alias}.${decoded.ext}`
      mime = decoded.mime
    } else {
      const read = loose?.({ id: placeholderId, name: path.basename(ref), path: ref, size: 0 })
      if (!read) {
        throw new Error(
          `Sidecar image "${ref}" (for asset "${alias}") was not found beside "${sourceLabel}". Place "${ref}" in the same folder as the recipe file, or use an inline data:image/... URI in [assets].`
        )
      }
      buf = Buffer.from(read)
      name = path.basename(ref)
      mime = guessImageMime(name)
    }

    aliasToId.set(alias, placeholderId)
    files.push({ id: placeholderId, name, mime, size: buf.length })
    fileData.set(placeholderId, buf)
  }

  const rewritten = entries.map((e) => ({ ...e, value: rewriteRecipeAssetRefs(e.value, aliasToId) }))
  return { entries: rewritten, files, fileData }
}

/** True when raw text looks like a `.logicrecipe` file or pasted Logic Board recipe. */
function isLogicRecipeText(rawText: string, ext: string, targetKind?: string | null): boolean {
  if (ext === '.logicrecipe') return true
  if (targetKind === 'storyboard' && /^\s*\[nodes\]\s*$/im.test(rawText) && /^\s*(?:category|dmCallable|signals)\s*=/im.test(rawText)) {
    return true
  }
  return false
}

function logicRecipeEntries(rawText: string, sourceName: string): { entries: PortableEntryRecord[] } {
  const parsed = parseLogicRecipe(rawText, sourceName)
  if (!parsed.recipe) {
    const first = parsed.errors[0]
    throw new Error(`Could not parse Logic Board Recipe${first ? ` (line ${first.line}: ${first.message})` : ''}.`)
  }
  const board = parsed.recipe.board
  const title = board.title || sourceName
  return {
    entries: [{ kind: 'storyboard', id: board.id || title, title, value: { ...board, title }, isDependency: false }]
  }
}

/** True when raw text looks like a `.storyrecipe` file or pasted Storyboard recipe. */
function isStoryRecipeText(rawText: string, ext: string, targetKind?: string | null): boolean {
  if (ext === '.storyrecipe') return true
  if (targetKind === 'storyboard' && /^\s*\[nodes\]\s*$/im.test(rawText)) return true
  return false
}

function storyRecipeEntries(rawText: string, sourceName: string): { entries: PortableEntryRecord[] } {
  const parsed = parseStoryRecipe(rawText, sourceName)
  if (!parsed.recipe) {
    const first = parsed.errors[0]
    throw new Error(`Could not parse Storyboard Recipe${first ? ` (line ${first.line}: ${first.message})` : ''}.`)
  }
  const board = parsed.recipe.board
  const title = board.title || sourceName
  return {
    entries: [{ kind: 'storyboard', id: board.id || title, title, value: { ...board, title }, isDependency: false }]
  }
}

/** True when raw text looks like a sectioned `.vfxrecipe` file or has `.vfxrecipe` extension. */
function isVfxRecipeText(rawText: string, ext: string): boolean {
  return ext === '.vfxrecipe' || looksLikeVfxRecipe(rawText)
}

function vfxRecipeEntries(rawText: string, sourceName: string): { entries: PortableEntryRecord[]; assets?: Record<string, string> } {
  const parsed = parseVfxRecipe(rawText, vfxNodeRegistry)
  if (!parsed.recipe) {
    const first = parsed.errors[0]
    throw new Error(`Could not parse VFX Recipe${first ? ` (line ${first.line}: ${first.message})` : ''}.`)
  }
  const { graph, assets } = parsed.recipe
  const title = graph.name || sourceName
  return {
    entries: [{ kind: 'vfx', id: graph.id || title, title, value: { ...graph, name: title }, isDependency: false }],
    assets
  }
}

/** True when raw text looks like a sectioned `.maprecipe` file (`[nodes]` section present) or has `.maprecipe` extension. */
function looksLikeMapRecipe(rawText: string, ext: string): boolean {
  return ext === '.maprecipe' || /^\s*\[nodes\]\s*$/im.test(rawText)
}

function mapRecipeEntries(rawText: string, sourceName: string): { entries: PortableEntryRecord[]; assets?: Record<string, string> } {
  const parsed = parseMapRecipeDsl(rawText, mapNodeRegistry)
  if (!parsed.recipe) {
    const first = parsed.errors[0]
    throw new Error(`Could not parse Map Recipe${first ? ` (line ${first.line}: ${first.message})` : ''}.`)
  }
  const { graph, assets } = parsed.recipe
  const title = graph.name || sourceName
  return {
    entries: [{ kind: 'mapgraph', id: graph.id || title, title, value: { ...graph, name: title }, isDependency: false }],
    assets
  }
}

function rawJsonEntries(parsed: unknown, targetKind: string | null | undefined, sourceName: string): PortableEntryRecord[] {
  const list = Array.isArray(parsed) ? parsed : [parsed]
  const out: PortableEntryRecord[] = []
  list.forEach((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return
    const rec = item as Record<string, unknown>
    let kind = typeof rec.kind === 'string' && kindNamed(rec.kind) ? rec.kind : targetKind
    if (!kind) {
      const asMapGraph = cleanMapGraph(rec)
      if (asMapGraph && asMapGraph.nodes.length > 0) kind = 'mapgraph'
    }
    if (!kind) return
    const title = rawJsonTitle(rec, list.length > 1 ? `${sourceName} ${idx + 1}` : sourceName)
    const id = typeof rec.id === 'string' && rec.id ? rec.id : title
    const value = 'value' in rec && rec.value && typeof rec.value === 'object' ? rec.value : rec
    out.push({ kind, id, title, value, isDependency: false })
  })
  return out
}

function buildPeekItems(entries: PortableEntryRecord[]): PortablePeekItem[] {
  return entries.map((e, index) => {
    const k = kindNamed(e.kind)
    const missingModule = !k
    const importable = isPortableKind(k)
    const existingId = k ? k.resolve(e.title, USER) : null
    const exists = Boolean(existingId)
    const isDependency = Boolean(e.isDependency)
    const resolution: PortableConflictResolution = !importable ? 'skip' : exists && isDependency ? 'skip' : 'copy'
    return {
      index,
      kind: e.kind,
      label: k?.label ?? e.kind,
      id: e.id,
      title: e.title,
      isDependency,
      exists,
      existingId,
      importable,
      missingModule,
      resolution
    }
  })
}

async function peekOneSource(
  source: PortableSource,
  targetKind: string | null | undefined,
  password?: string
): Promise<PortablePeekResult> {
  const prefs = readPortabilityPrefs()
  const maxBytes = prefs.maxUnpackMb * 1024 * 1024
  const vaultConfigured = Boolean(secure.keys)
  const vaultUnlocked = Boolean(secure.keys?.privateKey)

  try {
    const archive = archiveOnDisk(source)
    const { bytes, ext, text } = archive ? { bytes: Buffer.alloc(0), ext: path.extname(archive).toLowerCase(), text: null } : readSourceBytes(source, maxBytes)

    if (isPng(bytes)) {
      let header: PeekHeader | null
      let decoded: DecodedPayload | null = null
      if (password) {
        decoded = decodeCardPng(bytes, password)
        header = {
          version: decoded.version,
          protection: decoded.protection,
          savedAt: decoded.savedAt,
          about: decoded.about,
          locked: false,
          wrongVaultKey: false,
          body: decoded.body,
          fileData: decoded.fileData
        }
      } else {
        header = peekCardPng(bytes)
      }
      if (!header) {
        return {
          source,
          container: 'card',
          version: 3,
          protection: 'none',
          locked: false,
          vaultConfigured,
          vaultUnlocked,
          wrongVaultKey: false,
          savedAt: Date.now(),
          about: null,
          hasPicture: true,
          items: [],
          text: null,
          fileCount: 0,
          error: 'This PNG picture does not carry any Seven export data.'
        }
      }
      const items = header.body ? buildPeekItems(header.body.entries) : []
      return {
        source,
        container: 'card',
        version: header.version,
        protection: header.protection,
        locked: header.locked,
        vaultConfigured,
        vaultUnlocked,
        wrongVaultKey: header.wrongVaultKey,
        savedAt: header.savedAt,
        about: header.about,
        hasPicture: true,
        items,
        text: header.body?.text ?? null,
        fileCount: header.body?.files.length ?? 0
      }
    }

    if (archive || looksLikeZip(bytes, ext)) {
      const header: PeekHeader = password
        ? await decodeBundleArchive(archive ?? bytes, maxBytes, password, decodeKindBundle).then((d) => {
            d.close?.()
            return {
            version: d.version,
            protection: d.protection,
            savedAt: d.savedAt,
            about: d.about,
            locked: false,
            wrongVaultKey: false,
            body: d.body,
            fileData: d.fileData
            }
          })
        : await peekBundleArchive(archive ?? bytes, maxBytes, decodeKindBundle)
      const items = header.body ? buildPeekItems(header.body.entries) : []
      return {
        source,
        container: 'bundle',
        version: header.version,
        protection: header.protection,
        locked: header.locked,
        vaultConfigured,
        vaultUnlocked,
        wrongVaultKey: header.wrongVaultKey,
        savedAt: header.savedAt,
        about: header.about,
        hasPicture: false,
        items,
        text: header.body?.text ?? null,
        fileCount: header.body?.files.length ?? 0
      }
    }

    const rawText = text ?? bytes.toString('utf8')
    const sourceLabel = 'path' in source ? path.basename(source.path, ext) : 'name' in source && source.name ? path.basename(source.name, ext) : 'Imported entry'
    let parsed: unknown
    let jsonOk = false
    if (ext !== '.maprecipe' && ext !== '.vfxrecipe' && ext !== '.storyrecipe' && ext !== '.logicrecipe') {
      try {
        parsed = JSON.parse(rawText)
        jsonOk = true
      } catch {
        jsonOk = false
      }
    }
    if (!jsonOk) {
      if (isLogicRecipeText(rawText, ext, targetKind)) {
        const parsedRecipe = logicRecipeEntries(rawText, sourceLabel)
        return {
          source,
          container: 'raw-json',
          version: 3,
          protection: 'none',
          locked: false,
          vaultConfigured,
          vaultUnlocked,
          wrongVaultKey: false,
          savedAt: Date.now(),
          about: buildCarryAbout(parsedRecipe.entries, null, parsedRecipe.entries.length),
          hasPicture: false,
          items: buildPeekItems(parsedRecipe.entries),
          text: null,
          fileCount: 0
        }
      }
      if (isStoryRecipeText(rawText, ext, targetKind)) {
        const parsedRecipe = storyRecipeEntries(rawText, sourceLabel)
        return {
          source,
          container: 'raw-json',
          version: 3,
          protection: 'none',
          locked: false,
          vaultConfigured,
          vaultUnlocked,
          wrongVaultKey: false,
          savedAt: Date.now(),
          about: buildCarryAbout(parsedRecipe.entries, null, parsedRecipe.entries.length),
          hasPicture: false,
          items: buildPeekItems(parsedRecipe.entries),
          text: null,
          fileCount: 0
        }
      }
      if (isVfxRecipeText(rawText, ext)) {
        const parsedRecipe = vfxRecipeEntries(rawText, sourceLabel)
        const attached = attachRecipeAssets(parsedRecipe.entries, parsedRecipe.assets, source, sourceLabel, bytes.length, maxBytes)
        return {
          source,
          container: 'raw-json',
          version: 3,
          protection: 'none',
          locked: false,
          vaultConfigured,
          vaultUnlocked,
          wrongVaultKey: false,
          savedAt: Date.now(),
          about: buildCarryAbout(attached.entries, null, attached.entries.length),
          hasPicture: false,
          items: buildPeekItems(attached.entries),
          text: null,
          fileCount: attached.files.length
        }
      }
      if (looksLikeMapRecipe(rawText, ext)) {
        const parsedRecipe = mapRecipeEntries(rawText, sourceLabel)
        const attached = attachRecipeAssets(parsedRecipe.entries, parsedRecipe.assets, source, sourceLabel, bytes.length, maxBytes)
        return {
          source,
          container: 'raw-json',
          version: 3,
          protection: 'none',
          locked: false,
          vaultConfigured,
          vaultUnlocked,
          wrongVaultKey: false,
          savedAt: Date.now(),
          about: buildCarryAbout(attached.entries, null, attached.entries.length),
          hasPicture: false,
          items: buildPeekItems(attached.entries),
          text: null,
          fileCount: attached.files.length
        }
      }
      return {
        source,
        container: 'text',
        version: 3,
        protection: 'none',
        locked: false,
        vaultConfigured,
        vaultUnlocked,
        wrongVaultKey: false,
        savedAt: Date.now(),
        about: { kind: null, label: 'Text', title: rawText.trim().slice(0, 60) || 'Text', also: [] },
        hasPicture: false,
        items: [],
        text: rawText,
        fileCount: 0
      }
    }

    if (isPortableJsonEnvelope(parsed)) {
      const header: PeekHeader = password
        ? (() => {
            const d = decodeJsonEnvelope(parsed, password, looseFor(source, bytes.length, maxBytes))
            return {
              version: d.version,
              protection: d.protection,
              savedAt: d.savedAt,
              about: d.about,
              locked: false,
              wrongVaultKey: false,
              body: d.body,
              fileData: d.fileData,
              missing: d.missing
            }
          })()
        : peekJsonEnvelope(parsed, looseFor(source, bytes.length, maxBytes))
      const items = header.body ? buildPeekItems(header.body.entries) : []
      return {
        source,
        container: 'json',
        version: header.version,
        protection: header.protection,
        locked: header.locked,
        vaultConfigured,
        vaultUnlocked,
        wrongVaultKey: header.wrongVaultKey,
        savedAt: header.savedAt,
        about: header.about,
        hasPicture: false,
        items,
        text: header.body?.text ?? null,
        fileCount: header.body?.files.length ?? 0,
        missingFiles: header.missing ?? []
      }
    }

    const entries = rawJsonEntries(parsed, targetKind, sourceLabel)
    if (!entries.length) {
      throw new Error(
        targetKind
          ? `Could not match this JSON to ${kindNamed(targetKind)?.plural ?? targetKind}.`
          : 'This JSON is not a Seven export package. Open a specific kind (or pick a target kind) to import raw JSON directly.'
      )
    }
    return {
      source,
      container: 'raw-json',
      version: 3,
      protection: 'none',
      locked: false,
      vaultConfigured,
      vaultUnlocked,
      wrongVaultKey: false,
      savedAt: Date.now(),
      about: buildCarryAbout(entries, null, entries.length),
      hasPicture: false,
      items: buildPeekItems(entries),
      text: null,
      fileCount: 0
    }
  } catch (err) {
    return {
      source,
      container: 'json',
      version: 3,
      protection: 'none',
      locked: false,
      vaultConfigured,
      vaultUnlocked,
      wrongVaultKey: false,
      savedAt: Date.now(),
      about: null,
      hasPicture: false,
      items: [],
      text: null,
      fileCount: 0,
      error: err instanceof Error ? err.message : String(err)
    }
  }
}

export async function portabilityPeek(input: {
  sources: PortableSource[]
  targetKind?: string | null
  password?: string
}): Promise<PortablePeekResult[]> {
  return Promise.all(input.sources.map((s) => peekOneSource(s, input.targetKind, input.password)))
}

/** Imports an export, reported as work in entries; a failure is thrown on to the caller, which routes it. */
export function portabilityImport(req: PortableImportRequest): Promise<PortableImportResult> {
  return engineWork.run({ label: 'Importing', area: 'library', unit: 'entries', kept: true }, (work) => importWith(req, work), true)
}

async function importWith(req: PortableImportRequest, work: WorkHandle): Promise<PortableImportResult> {
  const prefs = readPortabilityPrefs()
  const maxBytes = prefs.maxUnpackMb * 1024 * 1024
  // A bundle on disk is opened where it is: only what is unpacked is read, a file at a time.
  const archive = archiveOnDisk(req.source)
  const { bytes, ext, text } = archive ? { bytes: Buffer.alloc(0), ext: path.extname(archive).toLowerCase(), text: null } : readSourceBytes(req.source, maxBytes)

  let pictureAssetId: string | null = null
  const keepPicture = (into: ImportPlace | null): string | null => {
    if ('asset' in req.source) return req.source.asset
    if ('path' in req.source && isPng(bytes)) {
      const fresh = freshFiles()
      const added = data.assets.registerBytes(path.basename(req.source.path), bytes, {
        tool: 'portability',
        sessionId: null,
        original: path.basename(req.source.path)
      })
      if (fresh(added)) {
        if (into) data.assets.move(added.id, into.folder('Files'))
        else fileArrived([{ meta: added, owner: null }], req.pictureFolder)
      }
      return added.id
    }
    return null
  }

  if (req.keepPictureOnly) {
    pictureAssetId = keepPicture(null)
    return { imported: [], skipped: [], text: null, pictureAssetId, folder: null }
  }

  let decoded: DecodedPayload
  if (isPng(bytes)) {
    decoded = decodeCardPng(bytes, req.password)
  } else if (archive || looksLikeZip(bytes, ext)) {
    decoded = await decodeBundleArchive(archive ?? bytes, maxBytes, req.password, decodeKindBundle)
  } else {
    const rawText = text ?? bytes.toString('utf8')
    const sourceLabel = 'path' in req.source ? path.basename(req.source.path, ext) : 'name' in req.source && req.source.name ? path.basename(req.source.name, ext) : 'Imported entry'
    if (isLogicRecipeText(rawText, ext, req.targetKind)) {
      const parsedRecipe = logicRecipeEntries(rawText, sourceLabel)
      decoded = {
        version: 3,
        protection: 'none',
        savedAt: Date.now(),
        about: buildCarryAbout(parsedRecipe.entries, null, parsedRecipe.entries.length),
        body: { entries: parsedRecipe.entries, text: null, files: [] },
        fileData: new Map()
      }
    } else if (isStoryRecipeText(rawText, ext, req.targetKind)) {
      const parsedRecipe = storyRecipeEntries(rawText, sourceLabel)
      decoded = {
        version: 3,
        protection: 'none',
        savedAt: Date.now(),
        about: buildCarryAbout(parsedRecipe.entries, null, parsedRecipe.entries.length),
        body: { entries: parsedRecipe.entries, text: null, files: [] },
        fileData: new Map()
      }
    } else if (isVfxRecipeText(rawText, ext)) {
      const parsedRecipe = vfxRecipeEntries(rawText, sourceLabel)
      const attached = attachRecipeAssets(parsedRecipe.entries, parsedRecipe.assets, req.source, sourceLabel, bytes.length, maxBytes)
      decoded = {
        version: 3,
        protection: 'none',
        savedAt: Date.now(),
        about: buildCarryAbout(attached.entries, null, attached.entries.length),
        body: { entries: attached.entries, text: null, files: attached.files },
        fileData: attached.fileData
      }
    } else if (looksLikeMapRecipe(rawText, ext)) {
      const parsedRecipe = mapRecipeEntries(rawText, sourceLabel)
      const attached = attachRecipeAssets(parsedRecipe.entries, parsedRecipe.assets, req.source, sourceLabel, bytes.length, maxBytes)
      decoded = {
        version: 3,
        protection: 'none',
        savedAt: Date.now(),
        about: buildCarryAbout(attached.entries, null, attached.entries.length),
        body: { entries: attached.entries, text: null, files: attached.files },
        fileData: attached.fileData
      }
    } else {
      const parsed = JSON.parse(rawText) as unknown
      if (isPortableJsonEnvelope(parsed)) {
        decoded = decodeJsonEnvelope(parsed, req.password, looseFor(req.source, bytes.length, maxBytes))
        if (decoded.missing?.length) throw new Error(`These files aren't in the export or beside it: ${decoded.missing.join(', ')}`)
      } else {
        const entries = rawJsonEntries(parsed, req.targetKind, sourceLabel)
        if (!entries.length) throw new Error('Could not recognize any importable items in this JSON file.')
        decoded = {
          version: 3,
          protection: 'none',
          savedAt: Date.now(),
          about: buildCarryAbout(entries, null, entries.length),
          body: { entries, text: null, files: [] },
          fileData: new Map()
        }
      }
    }
  }

  try {
    if (decoded.body.text !== null && !decoded.body.entries.length) {
      if (req.keepPicture && isPng(bytes)) pictureAssetId = keepPicture(null)
      return { imported: [], skipped: [], text: decoded.body.text, pictureAssetId, folder: null }
    }
  
    const place = new ImportPlace(req.folder, decoded.about?.title || sourceTitle(req.source, ext) || 'Import')
    if (req.keepPicture && isPng(bytes)) pictureAssetId = keepPicture(null)
    const assetIds = new Map<string, string>()
    const fresh = freshFiles()
    const arrived: { from: string; id: string; parent: string | null }[] = []
    for (const f of decoded.body.files) {
      const buf = decoded.fileData.get(f.id) ?? Buffer.alloc(0)
      const added = data.assets.registerBytes(f.name, buf, { tool: 'portability', sessionId: null, original: f.name })
      assetIds.set(f.id, added.id)
      if (fresh(added)) arrived.push({ from: f.id, id: added.id, parent: added.parent ?? null })
    }
    for (const f of decoded.body.files) {
      if (!f.atlas) continue
      const newId = assetIds.get(f.id)
      if (!newId) continue
      const existing = data.assets.get(newId)
      if (existing.kind !== 'image') continue
      const swappedAtlas = f.atlas.wangAssetId
        ? { ...f.atlas, wangAssetId: assetIds.get(f.atlas.wangAssetId) ?? f.atlas.wangAssetId }
        : f.atlas
      data.assets.setAtlas(newId, swappedAtlas)
    }
  
    const resolutionMap = new Map((req.resolutions ?? []).map((r) => [r.index, r.mode]))
    const made: { kind: string; old: string; id: string }[] = []
    const landed = new Map<number, { kind: Kind; id: string; title: string }>()
    const values = decoded.body.entries.map((e) => e.value)
    const imported: PortableImportEntryResult[] = []
    const skipped: { title: string; reason: string }[] = []
    const canonical = (name: string) => kindNamed(name)?.kind ?? name
    const madeAs = (old: string, kindName?: string) => made.find((m) => m.old === old && (!kindName || canonical(m.kind) === canonical(kindName)))
    // What each entry named that hadn't landed yet, to re-point once it has.
    const early = new Map<number, { old: string; kind?: string }[]>()
    const resolverFor = (index: number) => (old: string, kind?: string) => {
      const landed = madeAs(old, kind)
      if (!landed) early.set(index, [...(early.get(index) ?? []), { old, kind }])
      return landed?.id ?? old
    }

    const entries = await fromReleased(decoded.body.entries)
    const entryFiles = decoded.entryFiles
    const unpackEntry = (e: (typeof entries)[number], index: number): void => {
      const k = kindNamed(e.kind)
      if (!isPortableKind(k)) {
        skipped.push({ title: e.title, reason: k ? `${k.label} cannot be imported` : `Missing module for ${e.kind}` })
        return
      }
      const existingId = k.resolve(e.title, USER)
      const conflictMode: PortableConflictResolution = existingId
        ? (e.isDependency ? 'skip' : (req.defaultMode ?? 'copy'))
        : 'copy'
      const mode = resolutionMap.get(index) ?? conflictMode
      if (mode === 'skip') {
        if (existingId) made.push({ kind: e.kind, old: e.id, id: existingId })
        skipped.push({ title: e.title, reason: existingId ? 'Reused existing entry' : 'Skipped by user' })
        return
      }
      const replace = mode === 'replace' ? existingId : null
      const swappedValue = swapAssets(e.value, assetIds)
      const parent = replace || !k.pageTypes?.length || k.placesOwnFiles ? null : placeIn(k.kind, null)
      const files = carriedFilesOf(swappedValue, entryFiles?.(index))
      const newId = k.unpack(swappedValue, { replace, parent, targetWorld: req.targetWorld ?? null, entry: resolverFor(index), files })
      landed.set(index, { kind: k, id: newId, title: e.title })
      made.push({ kind: e.kind, old: e.id, id: newId })
      const effectiveMode = replace ? 'replace' : 'copy'
      imported.push({ kind: e.kind, id: newId, title: k.title(newId), mode: effectiveMode })
    }
    work.total(entries.length)
    entries.forEach((e, index) => {
      work.phase(e.title)
      unpackEntry(e, index)
      work.step()
    })
    for (const [index, named] of early) {
      const entry = landed.get(index)
      const late = named.flatMap((ref) => {
        const id = madeAs(ref.old, ref.kind)?.id
        return id && id !== ref.old ? [{ ...ref, id }] : []
      })
      if (entry && late.length) entry.kind.relink?.(entry.id, (old, kind) => late.find((ref) => ref.old === old && ref.kind === kind)?.id ?? old)
    }

    placeArrived(arrived, values, landed, place, req.pictureFolder)
    if (req.tags?.length) {
      for (const { kind, id } of landed.values()) tagStore.change(kind.kind, id, req.tags, [])
      for (const file of arrived) tagStore.change(fileKind.kind, file.id, req.tags, [])
    }
  
    return {
      imported,
      skipped,
      text: decoded.body.text,
      pictureAssetId,
      folder: madeFolder(place.made())
    }
  } finally {
    // The bundle the entries' files were read from is let go once they are unpacked.
    decoded.close?.()
  }
}

function madeFolder(id: string | null): { kind: string; id: string } | null {
  return id ? { kind: folderKind.kind, id } : null
}

function sourceTitle(source: PortableImportRequest['source'], ext: string): string | null {
  if ('path' in source) return path.basename(source.path, ext)
  if ('name' in source && source.name) return path.basename(source.name, ext)
  return null
}

function placeArrived(
  arrived: { from: string; id: string; parent: string | null }[],
  values: unknown[],
  landed: Map<number, { kind: Kind; id: string; title: string }>,
  place: ImportPlace,
  pictureFolder: string | null | undefined
): void {
  for (const file of arrived) {
    const meta = data.assets.metaFor(file.id)
    if (!meta || (meta.parent ?? null) !== file.parent) continue
    if (meta.kind === 'image' && typeof pictureFolder === 'string') {
      data.assets.move(file.id, pictureFolder ? data.pages.makeFolders(pictureFolder) : null)
      continue
    }
    const users = usersOf(file.from, values).filter((i) => landed.has(i))
    const only = users.length === 1 ? landed.get(users[0]) : undefined
    if (landed.size <= 1) {
      data.assets.move(file.id, place.folder())
      continue
    }
    if (!only) {
      data.assets.move(file.id, place.folder(users.length ? 'Shared' : ''))
      continue
    }
    data.assets.move(file.id, place.folder(folderName(only.title)))
  }
}

export function portabilityDefaultAbout(entries: PortableEntryRecord[], text: string | null): CarryAbout {
  return buildCarryAbout(entries, text)
}

export function portabilityCollectAssets(entries: PortableEntryRecord[]): string[] {
  return assetsIn(entries.map((e) => e.value))
}

export function portabilityFreeName(name: string, taken: (n: string) => boolean): string {
  return freeName(name, taken)
}

export type KindLookup = Kind
