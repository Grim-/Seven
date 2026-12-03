import fs from 'node:fs'
import { secure } from '../../engine/util/secure'
import { writeUserFile, newId } from '../../engine/util/fs'
import { displayPath, isToolsFolder, resolveForWrite } from '../../engine/tools/workspace'
import { gateWrite } from '../../engine/permissions/gate'
import { ToolError, optStr, str, type ToolDef } from '../../engine/tools/types'
import { toolFail, toolOk } from '../../engine/tools/reply'
import type { AssetMeta, PictureArea } from '@shared/types'
import { linkFor } from '@shared/text'
import { t } from '@shared/lang'
import { resolveFile } from '../../engine/library/files'
import { data } from '../../engine/data/hub'
import { documentKind, documentText, unreadableFormat } from '../../engine/util/documents'

const TEXT_KINDS = new Set(['text', 'code'])

function looksText(bytes: Buffer): boolean {
  return !bytes.subarray(0, 4096).includes(0)
}

export async function attachedText(meta: AssetMeta): Promise<string> {
  const bytes = data.assets.readBytes(meta)
  const doc = documentKind(meta.name, meta.mime)
  const old = unreadableFormat(meta.name)
  if (!doc && old) throw new ToolError(`${meta.name} is ${old}, which can't be read. Ask the user to save it as PDF, .docx or .xlsx, or to paste the text.`)
  if (!doc && !TEXT_KINDS.has(meta.kind) && !(meta.kind === 'file' && looksText(bytes))) {
    throw new ToolError(
      secure.enabled
        ? `${meta.name} is a ${meta.kind} file, not text, so it can't be read as text. To convert it with a command, copy it into the workspace with file_export first.`
        : `${meta.name} is a ${meta.kind} file, not text, so it can't be read as text. Its path is ${data.assets.filePath(meta)}; if you can run commands, convert it to text first.`
    )
  }
  return doc ? await documentText(doc, bytes, meta.name) : bytes.toString('utf8')
}

export function isTextAsset(meta: AssetMeta): boolean {
  return documentKind(meta.name, meta.mime) !== null || unreadableFormat(meta.name) !== null || TEXT_KINDS.has(meta.kind) || (meta.kind === 'file' && looksText(data.assets.readBytes(meta)))
}

const fileExport: ToolDef = {
  name: 'file_export',
  group: 'read',
  needsWorkspace: true,
  intent: 'Copy a library or attached file out of Seven into the workspace as a regular unencrypted file so workspace commands can access it.',
  params: {
    type: 'object',
    properties: {
      id: { type: 'string', description: 'Library file id or name' },
      path: { type: ['string', 'null'], description: 'Destination path relative to workspace; null writes to workspace root using the file name' }
    },
    required: ['id']
  },
  async execute(params, ctx) {
    const raw = str(params, 'id').trim()
    let meta: AssetMeta
    try {
      meta = data.assets.metaFor(raw) ?? resolveFile(raw, null, 'a file')
    } catch {
      throw toolFail({
        error: t('tool.error.not_found', { what: 'file', query: raw }),
        fix: t('tool.core.file.missing_fix')
      })
    }
    const target = resolveForWrite(ctx, optStr(params, 'path') ?? meta.name)
    const rel = displayPath(ctx, target)
    if (fs.existsSync(target)) {
      throw toolFail({
        error: t('tool.error.already_exists', { what: 'workspace file', id: rel }),
        fix: t('tool.core.file.exists_fix')
      })
    }
    await gateWrite(ctx.permissions, { action: 'write', relPath: rel, patch: `Copy of ${meta.name} (${meta.size.toLocaleString()} bytes), unencrypted`, toolsFolder: isToolsFolder(target) })
    ctx.checkpoints.save(target, null)
    writeUserFile(target, data.assets.readBytes(meta))
    return toolOk({
      ok: t('tool.core.file.exported', { name: meta.name, id: meta.id, path: rel })
    })
  }
}

function areasOf(value: unknown): PictureArea[] {
  if (!Array.isArray(value)) {
    throw toolFail({
      error: t('tool.error.invalid_type', { param: 'areas', expected: t('tool.core.file.areas_type') }),
      fix: t('tool.core.file.areas_fix')
    })
  }
  return value.map((a, i) => {
    const area = (a ?? {}) as Record<string, unknown>
    const name = typeof area.name === 'string' ? area.name.trim() : ''
    if (!name) {
      throw toolFail({
        error: t('tool.core.file.area_name', { index: i + 1 }),
        fix: t('tool.core.file.areas_fix')
      })
    }
    const n = (key: string) => (typeof area[key] === 'number' ? (area[key] as number) : Number.NaN)
    if ([n('x'), n('y'), n('w'), n('h')].some((v) => !Number.isFinite(v))) {
      throw toolFail({
        error: t('tool.core.file.area_coords', { name }),
        fix: t('tool.core.file.areas_fix')
      })
    }
    return { id: newId('area'), name, note: typeof area.note === 'string' ? area.note : '', x: n('x'), y: n('y'), w: n('w'), h: n('h') }
  })
}

const updateFile: ToolDef = {
  name: 'update_file',
  group: 'core',
  category: 'Display & Media',
  needsWorkspace: false,
  permission: 'ask',
  intent: 'Annotate a library file with a text description and (for images) labeled regions so non-vision agents and searches understand its contents.',
  params: {
    type: 'object',
    properties: {
      id: { type: 'string', description: 'Library file id, name, or @file:<id> link' },
      description: { type: ['string', 'null'], description: 'Text description of the file; null keeps current' },
      areas: {
        type: ['array', 'null'],
        description: 'Images only: labeled regions as fractions of width/height (0..1 from top-left); [] clears, null keeps current',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Region label' },
            note: { type: 'string', description: 'Region notes' },
            x: { type: 'number', description: 'Left edge (0..1)' },
            y: { type: 'number', description: 'Top edge (0..1)' },
            w: { type: 'number', description: 'Width (0..1)' },
            h: { type: 'number', description: 'Height (0..1)' }
          },
          required: ['name', 'x', 'y', 'w', 'h']
        }
      }
    },
    required: ['id']
  },
  async execute(params) {
    if (params.description === undefined && params.areas === undefined) {
      throw toolFail({
        error: t('tool.error.missing_any'),
        fix: t('tool.core.file.no_change_fix')
      })
    }
    if (params.description === null && params.areas === null) {
      throw toolFail({
        error: t('tool.error.missing_any'),
        fix: t('tool.core.file.no_change_fix')
      })
    }
    const raw = str(params, 'id')
    let meta: AssetMeta
    try {
      meta = resolveFile(raw, null, 'a file')
    } catch {
      throw toolFail({
        error: t('tool.error.not_found', { what: 'file', query: raw }),
        fix: t('tool.core.file.missing_fix')
      })
    }
    const description = typeof params.description === 'string' ? params.description : (meta.description ?? '')
    const areas = params.areas === null || params.areas === undefined ? (meta.areas ?? []) : areasOf(params.areas)
    const next = data.assets.describe(meta.id, description, areas)
    return toolOk({
      ok: t('tool.core.file.updated', {
        name: next.name,
        id: next.id,
        link: linkFor('file', next.name),
        desc: next.description ? `${next.description.length} char description` : 'no description',
        areas: next.areas?.length ?? 0
      })
    })
  }
}

export const FILE_TOOLS: ToolDef[] = [fileExport, updateFile]
