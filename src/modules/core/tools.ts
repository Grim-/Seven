import { findRepo, getRepo, saveRepo } from '../../engine/library/repos'
import { SHEET_FIELDS, findSheet, getSheet, saveSheet } from '../../engine/library/sheets'
import { factions } from '../../engine/factions/store'
import { styles } from '../../engine/mind/styles'
import { linkFor } from '@shared/text'
import { stripRef, toId } from '@shared/ids'
import { t } from '@shared/lang'
import { LIMITS } from '../../engine/limits'
import type { JsonSchema } from '../../engine/tools/schema'
import type { CollectionRecord, FieldChange, FieldType, Page, ViewRef } from '@shared/types'
import { FIELD_TYPES, hitDetail, pageKindOf } from '@shared/types'
import { data } from '../../engine/data/hub'
import { canSee, entryId, findPage, generatedTitle, HydrationRecord, insideText, itemsView, kinds, entryView, linkView, partView, resolveEntry, rollEntry, hydrateForAgent, setTags, textView, type KindContext } from '../../engine/library/kinds'
import { tags as tagStore } from '../../engine/library/tags'
import { optStr, str, type ToolContext, type ToolDef, type ToolScope } from '../../engine/tools/types'
import { closestIds, matchById, toolEmpty, toolFail, toolOk } from '../../engine/tools/reply'
import { savedText } from './output'
import { canReadPaths, readDisk } from '../read/tools'
import { registerHtml } from '../../engine/tools/shown'
import { writer } from '../../engine/present/places'
import { cleanSvg } from '@shared/svg'
import { SLIDESHOW_TOOLS } from './slideshowTools'
import { CHARACTER_TOOLS } from './characterTools'
import { hitId, resolveEntries, thingsFrom } from './things'
import { INSPECT_SCHEMA } from './schemaTool'
import { registerPlaceTarget } from '../../engine/data/placeTargets'

registerPlaceTarget({ target: 'draw', label: 'Drawings', home: 'Pictures/Drawings', asks: false })

const VALUE: JsonSchema = { oneOf: [{ type: ['string', 'number', 'boolean', 'null'] }, { type: 'array', items: { type: 'string' } }] }
const OBJECT: JsonSchema = { type: 'object', properties: {}, additionalProperties: VALUE }

function fieldsText(p: Pick<Page, 'fields'>): string {
  return p.fields.map((f) => `${f.name} (${f.type === 'select' ? `one of ${f.options.join('/')}` : f.type}${f.required ? ', required' : ''})`).join(', ')
}

function recordLine(r: CollectionRecord): string {
  return `${r.id} ${JSON.stringify(r.values)}`
}

function pageGate(ref: string, kctx: KindContext): void {
  if (!canSee('page', kctx)) {
    throw toolFail({
      error: t('tool.error.no_access', { what: 'pages' }),
      fix: t('tool.error.no_access_fix', { what: 'page' })
    })
  }
  if (!data.pages.find(ref, (p) => !p.type) && generatedTitle(ref, kctx)) {
    throw toolFail({
      error: t('tool.core.page.generated', { id: toId(ref) }),
      fix: t('tool.core.page.generated_fix')
    })
  }
}

function list<T = unknown>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

const find: ToolDef = {
  name: 'find',
  command: true,
  group: 'core',
  category: 'Search & Read',
  needsWorkspace: false,
  lookup: true,
  intent: 'Search or browse library entries across kinds using text queries, kind filters, tags, or field filters. Omit query to list the newest entries.',
  params: {
    type: 'object',
    properties: {
      query: { type: ['string', 'null'], description: 'Search terms supporting OR / |, -exclude, "exact phrase", and #tag; null lists newest entries' },
      kind: { oneOf: [{ type: 'null' }, { type: 'string' }, { type: 'array', items: { type: 'string' } }], description: 'Restrict to one kind or list of kinds; null searches all accessible kinds' },
      tags: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }], description: 'Require all listed tags; null applies no tag filter' },
      where: { oneOf: [{ type: 'null' }, { type: 'object', properties: {}, additionalProperties: { type: 'string' } }], description: 'Map of field name to case-insensitive value filter (supports OR); null applies no field filter' },
      limit: { type: ['integer', 'null'], description: 'Max results per page (1-100; default 25 when filtering)' },
      offset: { type: ['integer', 'null'], description: 'Result offset for pagination; null starts at 0' }
    }
  },
  forAgent: (scope) => {
    const names = kinds({ agentId: scope.agentId }).map((k) => k.kind)
    return {
      params: {
        type: 'object',
        properties: {
          query: { type: ['string', 'null'], description: 'Search terms supporting OR / |, -exclude, "exact phrase", and #tag; null lists newest entries' },
          kind: {
            oneOf: [{ type: 'null' }, { enum: names }, { type: 'array', items: { enum: names } }],
            description: `Restrict to one kind or list of kinds (${names.join(', ')}); null searches all`
          },
          tags: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }], description: 'Require all listed tags; null applies no tag filter' },
          where: { oneOf: [{ type: 'null' }, { type: 'object', properties: {}, additionalProperties: { type: 'string' } }], description: 'Map of field name to case-insensitive value filter (supports OR); null applies no field filter' },
          limit: { type: ['integer', 'null'], description: 'Max results per page (1-100; default 25 when filtering)' },
          offset: { type: ['integer', 'null'], description: 'Result offset for pagination; null starts at 0' }
        }
      }
    }
  },
  async execute(params, ctx) {
    const wanted = Array.isArray(params.tags) ? params.tags.map((x) => String(x).replace(/^#/, '').trim()).filter(Boolean) : []
    const words = optStr(params, 'query')?.trim() ?? null
    const kind = Array.isArray(params.kind) ? params.kind.map(String).filter(Boolean) : optStr(params, 'kind')
    const rawWhere = params.where && typeof params.where === 'object' && !Array.isArray(params.where) ? (params.where as Record<string, unknown>) : null
    const where = rawWhere
      ? Object.fromEntries(Object.entries(rawWhere).filter(([, v]) => typeof v === 'string' && v.trim()).map(([k, v]) => [k, String(v)]))
      : null
    const limit = typeof params.limit === 'number' && Number.isFinite(params.limit) ? params.limit : null
    const offset = typeof params.offset === 'number' && Number.isFinite(params.offset) ? params.offset : null
    const kctx = { agentId: ctx.agentId }
    const { hits, total, offset: at } = findPage({ query: words, kind, tags: wanted, where, limit, offset }, kctx)
    const hitLines = (found: typeof hits) =>
      found.map((h) => `${h.kind} ${hitId(h, kctx)}${hitDetail(h) ? ` — ${hitDetail(h)}` : ''}${h.tags?.length ? ` #${h.tags.join(' #')}` : ''}`)

    if (!hits.length) {
      if (at > 0 && total > 0) {
        return toolEmpty({
          empty: t('tool.core.find.offset_empty', { offset: at, total }),
          fix: t('tool.core.find.offset_fix', { total })
        })
      }
      if (wanted.length) {
        const loose = findPage({ query: words, kind, where, limit: 15 }, kctx).hits
        if (loose.length) {
          return toolEmpty({
            empty: t('tool.core.find.tags_empty', { tags: wanted.map((x) => `#${x}`).join(' ') }),
            nearest: hitLines(loose),
            fix: t('tool.core.find.tags_fix')
          })
        }
      }
      if (where && Object.keys(where).length) {
        const loose = findPage({ query: words, kind, tags: wanted, limit: 15 }, kctx).hits
        if (loose.length) {
          return toolEmpty({
            empty: t('tool.core.find.where_empty', { where: Object.entries(where).map(([k, v]) => `${k}=${v}`).join(', ') }),
            nearest: hitLines(loose),
            fix: t('tool.core.find.where_fix')
          })
        }
      }
      if (kind && (words || (where && Object.keys(where).length))) {
        const anyKind = findPage({ query: words, tags: wanted, where, limit: 15 }, kctx).hits
        if (anyKind.length) {
          const kindLabel = Array.isArray(kind) ? kind.join(', ') : kind
          return toolEmpty({
            empty: t('tool.core.find.kind_empty', { kind: kindLabel, query: words ? `"${words}"` : 'the given filters' }),
            nearest: hitLines(anyKind),
            fix: t('tool.core.find.kind_fix')
          })
        }
      }
      if (!words && !wanted.length && !where) {
        if (kind) {
          const kindLabel = Array.isArray(kind) ? kind.join(', ') : kind
          return toolEmpty({
            empty: t('tool.core.find.kind_none', { kind: kindLabel }),
            fix: t('tool.core.find.kind_none_fix')
          })
        }
        return toolEmpty({
          empty: t('tool.core.find.library_empty'),
          fix: t('tool.core.find.library_empty_fix')
        })
      }
      return toolEmpty({
        empty: t('tool.core.find.none', { query: words ? `"${words}"` : 'the given filters' }),
        fix: t('tool.core.find.none_fix')
      })
    }

    const note =
      total > at + hits.length
        ? t('tool.core.find.page_note', { from: at + 1, to: at + hits.length, total, next: at + hits.length })
        : at > 0
          ? t('tool.core.find.page_end', { from: at + 1, to: at + hits.length, total })
          : undefined

    return toolOk({
      ok: t('tool.core.find.ok', { shown: hits.length, total }),
      body: hitLines(hits).join('\n'),
      note
    })
  }
}

interface ReadResult {
  kind: string
  id: string
  text: string
  view?: ViewRef
  link: boolean
  images?: string[]
  hydrated?: boolean
}

function liveText(text: string, kctx: KindContext, asWritten: boolean, ctx?: ToolContext): { text: string; hydrated?: boolean } {
  if (asWritten) return { text }
  const record = new HydrationRecord()
  const out = hydrateForAgent(text, kctx, false, new Set(), { record })
  ctx?.noteHydrated?.(record.list())
  return { text: out, hydrated: out !== text }
}

async function readThing(kindName: string, raw: string, ctx: ToolContext, kctx: KindContext, asWritten = false): Promise<ReadResult> {
  if (kindName === 'disk') {
    if (!canReadPaths(ctx)) {
      throw toolFail({
        error: t('tool.core.read.no_disk'),
        fix: t('tool.core.read.no_disk_fix')
      })
    }
    const got = await readDisk(ctx, raw)
    return { kind: 'disk', id: got.id, text: got.text, view: got.view, link: false, images: got.images }
  }
  if (kindName === 'result') {
    const id = stripRef(raw)
    return { kind: 'result', id, text: savedText(id, ctx), link: false }
  }
  const rooted = kindName ? kinds(kctx).find((k) => k.kind === kindName) : undefined
  if (rooted?.root !== undefined && !toId(raw)) return { kind: rooted.kind, id: rooted.root, ...liveText(rooted.full(rooted.root, {}, kctx), kctx, asWritten, ctx), link: false }
  const { kind, id, trail, path } = resolveEntry(raw, kindName, kctx)
  const name = entryId(kind, id, kind.title(id), kctx)
  const asset = kind.asset?.(id) ?? null
  const images = asset?.kind === 'image' ? [asset.id] : undefined
  const inside = insideText(kind, id, path ?? linkFor(kind.kind, id), trail ?? [], kctx)
  const full = kind.readFull ? await kind.readFull(id) : null
  if (full !== null) return { kind: kind.kind, id: name, text: full + inside, link: true, images }
  if (kind.readView) {
    const out = kind.readView(id, {}, kctx)
    const live = liveText(out.text, kctx, asWritten, ctx)
    return { kind: kind.kind, id: name, text: live.text + inside, hydrated: live.hydrated, view: out.view, link: true, images }
  }
  const live = liveText(kind.full(id, {}, kctx), kctx, asWritten, ctx)
  return { kind: kind.kind, id: name, text: live.text + inside, hydrated: live.hydrated, link: true, images }
}

function fitRead(got: ReadResult, truncate: boolean, ctx: ToolContext) {
  const ok = got.link
    ? t('tool.core.read.ok', { kind: got.kind, id: got.id, link: linkFor(got.kind, got.id) })
    : t('tool.core.read.ok_plain', { kind: got.kind, id: got.id })
  const notes: string[] = []
  if (got.hydrated) notes.push(t('tool.core.read.hydrated_note'))
  const body = got.text
  const count = ctx.budget?.count ?? ((s: string) => Math.ceil(s.length / 3.5))
  if (truncate) {
    let max = LIMITS.readChars
    if (ctx.budget) {
      const tokens = count(body)
      if (tokens > ctx.budget.maxTokens) max = Math.min(max, Math.floor((body.length * ctx.budget.maxTokens) / tokens))
    }
    if (body.length <= max) {
      return toolOk({ ok, body, note: notes.join('; ') || undefined, view: got.view, images: got.images })
    }
    const line = body.lastIndexOf('\n', max)
    const cut = line > max * 0.8 ? line : max
    notes.push(t('tool.core.read.truncated_note', { cut, total: body.length, kind: got.kind, id: got.id }))
    return toolOk({ ok, body: body.slice(0, cut), note: notes.join('; '), view: got.view, images: got.images })
  }
  const tokens = count(body)
  const room = ctx.budget?.room?.() ?? null
  if (room !== null && tokens > room) {
    throw toolFail({
      error: t('tool.core.read.too_large', { kind: got.kind, id: got.id, tokens, chars: body.length, room }),
      fix: t('tool.core.read.too_large_fix', { kind: got.kind, id: got.id })
    })
  }
  return toolOk({ ok, body, note: notes.join('; ') || undefined, view: got.view, images: got.images })
}

function readKinds(scope: ToolScope): string[] {
  const names = kinds({ agentId: scope.agentId }).map((k) => k.kind)
  return [...new Set([...names, ...(scope.files ? ['disk'] : []), 'result'])]
}

const READ_PARAMS = {
  kind: { type: 'string', description: 'Entry kind; folder lists a folder (id "/" for root); disk reads an accessible file path; result reads a truncated tool output' },
  id: { type: 'string', description: 'Entry id, folder path (<folder>/<name>), disk path, or tool result id' },
  truncate: { type: 'boolean', description: 'true (default) truncates long output to fit budget; false returns full content if context allows' },
  as_written: { type: 'boolean', description: 'true returns raw stored text without expanding inline links; false (default) hydrates links' }
} as const

const read: ToolDef = {
  name: 'read_kind',
  command: true,
  group: 'core',
  category: 'Search & Read',
  always: true,
  needsWorkspace: false,
  fitsItself: true,
  lookup: true,
  intent: 'Read one library entry, folder listing, accessible disk file, or truncated tool output by kind and id.',
  params: { type: 'object', properties: READ_PARAMS, required: ['kind', 'id'] },
  forAgent: (scope) => ({ params: { type: 'object', properties: { ...READ_PARAMS, kind: { enum: readKinds(scope), description: READ_PARAMS.kind.description } }, required: ['kind', 'id'] } }),
  async execute(params, ctx) {
    const kctx = { agentId: ctx.agentId }
    const kindName = str(params, 'kind').trim().toLowerCase()
    const raw = typeof params.id === 'string' ? params.id : ''
    const got = await readThing(kindName, raw, ctx, kctx, params.as_written === true)
    return fitRead(got, params.truncate !== false, ctx)
  }
}

function pagePath(p: Page): string {
  return data.pages.pathOf(p.id)
}

function saved(p: Page, key: 'tool.result.created' | 'tool.result.updated') {
  const at = pagePath(p)
  return toolOk({
    ok: t(key, { what: 'page', id: at, link: linkFor('page', at) }),
    note: t('tool.core.page.saved_note', { chars: p.body.length }),
    view: textView(p)
  })
}

function existingPage(raw: string, kctx: KindContext, fix: string): Page {
  pageGate(raw, kctx)
  const found = data.pages.find(raw, (p) => !p.type)
  if (!found) {
    throw toolFail({
      error: data.pages.missing(raw, 'page'),
      fix
    })
  }
  return data.pages.get(found.id)
}

function pageAt(raw: string, ctx: ToolContext): Page {
  const id = toId(raw)
  if (!id) {
    throw toolFail({
      error: t('tool.core.page.invalid_id', { param: 'page' }),
      fix: t('tool.core.page.invalid_id_fix')
    })
  }
  pageGate(id, { agentId: ctx.agentId })
  const found = data.pages.find(id, (p) => !p.type)
  if (found) return data.pages.get(found.id)
  const at = data.pages.findPath(id)
  if (at) {
    const existingKind = pageKindOf(at.type)
    throw toolFail({
      error: t('tool.error.already_exists', { what: existingKind, id }),
      fix: t('tool.core.page.exists_other_fix', { kind: existingKind })
    })
  }
  return data.pages.create({ title: id }, writer(ctx))
}

const addPage: ToolDef = {
  name: 'add_page',
  group: 'core',
  category: 'Pages',
  needsWorkspace: false,
  intent: 'Create a new markdown page at a path in the library, automatically creating any missing parent folders.',
  params: {
    type: 'object',
    properties: {
      id: { type: 'string', description: 'Page path (<folder>/<page> or <page>)' },
      text: { type: 'string', description: 'Initial markdown body; omitted or empty creates a blank page' }
    },
    required: ['id']
  },
  async execute(params, ctx) {
    const id = toId(str(params, 'id'))
    if (!id) {
      throw toolFail({
        error: t('tool.core.page.invalid_id', { param: 'id' }),
        fix: t('tool.core.page.invalid_id_fix')
      })
    }
    pageGate(id, { agentId: ctx.agentId })
    const at = data.pages.findPath(id)
    if (at) {
      const existingKind = at.type ? pageKindOf(at.type) : 'page'
      throw toolFail({
        error: t('tool.error.already_exists', { what: existingKind, id }),
        fix: at.type ? t('tool.core.page.exists_other_fix', { kind: existingKind }) : t('tool.core.page.exists_page_fix', { id })
      })
    }
    const p = data.pages.create({ title: id, body: typeof params.text === 'string' ? params.text : '' }, writer(ctx))
    return saved(p, 'tool.result.created')
  }
}

const updatePage: ToolDef = {
  name: 'update_page',
  group: 'core',
  category: 'Pages',
  needsWorkspace: false,
  intent: 'Replace the markdown body of an existing library page.',
  params: {
    type: 'object',
    properties: {
      id: { type: 'string', description: 'Existing page path (<folder>/<page> or <page>)' },
      text: { type: 'string', description: 'Full replacement markdown body' }
    },
    required: ['id', 'text']
  },
  async execute(params, ctx) {
    const raw = str(params, 'id')
    const page = existingPage(raw, { agentId: ctx.agentId }, t('tool.core.page.missing_update_fix', { id: toId(raw) || raw }))
    const p = data.pages.write({ ref: page.id, body: typeof params.text === 'string' ? params.text : '' }, writer(ctx))
    return saved(p, 'tool.result.updated')
  }
}

const renamePage: ToolDef = {
  name: 'rename_page',
  group: 'core',
  category: 'Pages',
  needsWorkspace: false,
  intent: 'Rename or move an existing library page to a new folder path.',
  params: {
    type: 'object',
    properties: {
      id: { type: 'string', description: 'Current page path' },
      new_id: { type: 'string', description: 'Target page path (<folder>/<page> or <page>)' }
    },
    required: ['id', 'new_id']
  },
  async execute(params, ctx) {
    const page = existingPage(str(params, 'id'), { agentId: ctx.agentId }, t('tool.core.page.missing_list_fix'))
    const before = pagePath(page)
    const target = toId(str(params, 'new_id'))
    if (!target) {
      throw toolFail({
        error: t('tool.core.page.invalid_id', { param: 'new_id' }),
        fix: t('tool.core.page.invalid_id_fix')
      })
    }
    pageGate(target, { agentId: ctx.agentId })
    const p = data.pages.relocate(page.id, target, writer(ctx))
    const at = pagePath(p)
    return toolOk({
      ok: t('tool.result.renamed', { what: 'page', before, after: at, link: linkFor('page', at) }),
      view: textView(p)
    })
  }
}

const removePage: ToolDef = {
  name: 'remove_page',
  group: 'core',
  category: 'Pages',
  needsWorkspace: false,
  intent: 'Delete an existing library page and clear its tags.',
  params: {
    type: 'object',
    properties: {
      id: { type: 'string', description: 'Page path to delete' }
    },
    required: ['id']
  },
  async execute(params, ctx) {
    const page = existingPage(str(params, 'id'), { agentId: ctx.agentId }, t('tool.core.page.missing_list_fix'))
    const at = pagePath(page)
    data.pages.delete(page.id, writer(ctx))
    tagStore.set('page', page.id, [])
    return toolOk({
      ok: t('tool.result.removed', { what: 'page', id: at }),
      note: t('tool.core.page.removed_note')
    })
  }
}

const pageItems: ToolDef = {
  name: 'page_items',
  group: 'core',
  category: 'Pages',
  needsWorkspace: false,
  intent: 'Add, update, or remove structured table rows (items) on a library page. Creates the page with default title and done fields if it does not yet exist.',
  params: {
    type: 'object',
    properties: {
      page: { type: 'string', description: 'Page path (<folder>/<page> or <page>)' },
      add: { oneOf: [{ type: 'null' }, { type: 'array', maxItems: 50, items: OBJECT }], description: 'Array of field-value objects to append (max 50); null skips' },
      update: {
        oneOf: [
          { type: 'null' },
          { type: 'array', maxItems: 50, items: { type: 'object', properties: { id: { type: 'string', description: 'Row id' }, values: OBJECT }, required: ['id', 'values'] } }
        ],
        description: 'Array of {id, values} patches for existing rows (max 50); null skips'
      },
      remove: { oneOf: [{ type: 'null' }, { type: 'array', maxItems: 100, items: { type: 'string' } }], description: 'Row ids to remove (max 100); null skips' }
    },
    required: ['page']
  },
  async execute(params, ctx) {
    const rawPage = str(params, 'page')
    const add = list(params.add)
    const update = list<Record<string, unknown>>(params.update).map((u) => ({ id: String(u.id ?? ''), values: u.values }))
    const remove = list(params.remove).map(String)
    if (!add.length && !update.length && !remove.length) {
      throw toolFail({
        error: t('tool.error.missing_any'),
        fix: t('tool.core.page_items.empty_fix', { page: toId(rawPage) || rawPage })
      })
    }
    const ref = pageAt(rawPage, ctx).id
    const out: string[] = []
    const touched: string[] = []
    if (remove.length) out.push(`removed: ${data.pages.deleteRecords(ref, remove, writer(ctx)).join(', ')}`)
    if (update.length) {
      const updated = data.pages.updateRecords(ref, update, writer(ctx))
      touched.push(...updated.map((r) => r.id))
      out.push(`updated:\n${updated.map(recordLine).join('\n')}`)
    }
    if (add.length) {
      const added = data.pages.addRecords(ref, add, writer(ctx))
      touched.push(...added.map((r) => r.id))
      out.push(`added:\n${added.map(recordLine).join('\n')}`)
    }
    const p = data.pages.get(ref)
    const at = pagePath(p)
    return toolOk({
      ok: t('tool.core.page_items.ok', { id: at, link: linkFor('page', at) }),
      body: out.join('\n'),
      view: touched.length ? itemsView(p, touched) : undefined
    })
  }
}

const pageFields: ToolDef = {
  name: 'page_fields',
  group: 'core',
  category: 'Pages',
  needsWorkspace: false,
  intent: 'Define, update, rename, or remove the column schema for a page\'s structured items.',
  params: {
    type: 'object',
    properties: {
      page: { type: 'string', description: 'Page path (<folder>/<page> or <page>)' },
      fields: {
        type: 'array',
        maxItems: 20,
        description: 'Field schema changes (max 20)',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Field name' },
            type: { oneOf: [{ type: 'null' }, { enum: FIELD_TYPES }], description: 'Field type (date is YYYY-MM-DD; select requires options; asset holds a file id); null defaults to text or keeps current' },
            options: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }], description: 'Allowed choices when type is select; null keeps current' },
            required: { type: ['boolean', 'null'], description: 'true marks the field required on every row; null keeps current' },
            rename: { type: ['string', 'null'], description: 'New name for an existing field; null leaves unchanged' },
            remove: { type: ['boolean', 'null'], description: 'true deletes the field; null keeps it' }
          },
          required: ['name']
        }
      }
    },
    required: ['page', 'fields']
  },
  async execute(params, ctx) {
    const rawPage = str(params, 'page')
    const fields = list<Record<string, unknown>>(params.fields)
    if (!fields.length) {
      throw toolFail({
        error: t('tool.error.missing_any'),
        fix: t('tool.core.page_fields.empty_fix')
      })
    }
    const typeOf = (f: Record<string, unknown>) => (typeof f.type === 'string' ? (f.type as FieldType) : null)
    const optionsOf = (f: Record<string, unknown>) => (Array.isArray(f.options) ? f.options.map(String) : null)
    const requiredOf = (f: Record<string, unknown>) => (typeof f.required === 'boolean' ? f.required : null)
    const existing = pageAt(rawPage, ctx)
    const changes: FieldChange[] = []
    for (const f of fields) {
      const fieldName = String(f.name ?? '').trim()
      if (!fieldName) continue
      const current = existing.fields.find((x) => x.name.toLowerCase() === fieldName.toLowerCase())
      const base = { newName: null, type: null, options: null, required: null } as const
      if (f.remove === true) {
        changes.push({ ...base, action: 'remove', field: fieldName })
        continue
      }
      if (!current) {
        changes.push({ action: 'add', field: typeof f.rename === 'string' && f.rename ? f.rename : fieldName, newName: null, type: typeOf(f) ?? 'text', options: optionsOf(f), required: requiredOf(f) })
        continue
      }
      let target = current.name
      if (typeof f.rename === 'string' && f.rename.trim() && f.rename !== current.name) {
        changes.push({ ...base, action: 'rename', field: current.name, newName: f.rename })
        target = f.rename
      }
      if (typeOf(f) || optionsOf(f) || requiredOf(f) !== null) changes.push({ action: 'update', field: target, newName: null, type: typeOf(f), options: optionsOf(f), required: requiredOf(f) })
    }
    const updated = data.pages.editFields(existing.id, changes, writer(ctx))
    const at = pagePath(updated)
    return toolOk({
      ok: t('tool.core.page_fields.ok', { id: at, link: linkFor('page', at), fields: fieldsText(updated) || 'none' }),
      view: itemsView(updated, null)
    })
  }
}

const show: ToolDef = {
  name: 'show',
  command: true,
  group: 'core',
  category: 'Display & Media',
  always: true,
  maxRepeats: 1,
  terminal: 'after_text',
  needsWorkspace: false,
  intent: 'Render one or more library entries, entry parts, or accessible files inline in the chat for the user to see.',
  params: {
    type: 'object',
    properties: {
      things: { type: 'array', items: { type: 'string' }, description: 'Array of @kind:<id> links (optionally with #<part>) or accessible file paths' }
    },
    required: ['things']
  },
  async execute(params, ctx) {
    const things = thingsFrom(params.things, ctx)
    if (!things.length) {
      throw toolFail({
        error: t('tool.error.missing_param', { param: 'things' }),
        fix: t('tool.core.show.empty_fix')
      })
    }
    const kctx = { agentId: ctx.agentId }
    const { found, notes } = resolveEntries(things, kctx)
    const views = found.map((f) => (f.kind.presents?.chat ? entryView(f.kind, f.id, f.part, kctx) : partView(`${f.kind.kind}/${f.id}`, f.part, null, kctx)))
    const presentView: ViewRef = { kind: 'present', title: views.map((v) => v.title).filter(Boolean).join(', '), data: { type: 'view', fields: { views }, where: 'inline', key: null } }
    const shownLinks = found.map((f) => linkFor(f.kind.kind, f.id, f.part)).join(', ')
    const allNotes = [...notes, t('tool.core.show.done_note')].join('; ')
    return toolOk({
      ok: t('tool.result.shown', { what: shownLinks }),
      note: allNotes,
      view: presentView
    })
  }
}

const addHtml: ToolDef = {
  name: 'add_html',
  group: 'core',
  category: 'Display & Media',
  maxRepeats: 2,
  needsWorkspace: false,
  activity: () => 'making a page',
  intent: 'Save a standalone interactive HTML document into the library and display it inline to the user.',
  params: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'File stem without extension' },
      html: { type: 'string', description: 'Complete HTML document; external scripts allowed only from cdnjs, jsdelivr, unpkg, or Google Fonts' },
      uses_network: { type: 'boolean', description: 'true if the HTML fetches live network data; false (default) keeps it offline' }
    },
    required: ['name', 'html']
  },
  async execute(params, ctx) {
    const html = str(params, 'html')
    const id = registerHtml(str(params, 'name').trim() || 'page', html, params.uses_network === true, ctx)
    const meta = data.assets.get(id)
    return toolOk({
      ok: t('tool.result.saved_shown', { what: 'HTML file', id: meta.id, link: linkFor('file', meta.name) }),
      view: linkView(`file/${id}`, { agentId: ctx.agentId })
    })
  }
}

const draw: ToolDef = {
  name: 'draw',
  group: 'core',
  category: 'Display & Media',
  needsWorkspace: false,
  maxRepeats: 3,
  activity: () => 'drawing',
  intent: 'Save a script-free SVG graphic into the library and display it inline to the user.',
  params: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'File stem without .svg extension' },
      svg: { type: 'string', description: 'Single <svg>...</svg> element with no scripts' }
    },
    required: ['name', 'svg']
  },
  async execute(params, ctx) {
    if (!canSee('file', { agentId: ctx.agentId })) {
      throw toolFail({
        error: t('tool.error.no_access', { what: 'files' }),
        fix: t('tool.core.draw.no_file_fix')
      })
    }
    let clean: string
    try {
      clean = cleanSvg(str(params, 'svg'))
    } catch (err) {
      throw toolFail({
        error: err instanceof Error ? err.message : String(err),
        fix: t('tool.core.draw.invalid_svg_fix')
      })
    }
    const base = str(params, 'name').trim().replace(/\.svg$/i, '') || 'drawing'
    const asset = data.assets.registerBytes(`${base}.svg`, Buffer.from(clean, 'utf8'), { tool: 'draw', sessionId: ctx.sessionId, original: null }, writer(ctx))
    return toolOk({
      ok: t('tool.result.saved_shown', { what: 'SVG file', id: asset.id, link: linkFor('file', asset.name) }),
      note: t('tool.core.draw.embed_note', { name: base, id: asset.id }),
      view: linkView(`file/${asset.id}`, { agentId: ctx.agentId })
    })
  }
}

function tagCounts(kind?: string) {
  return tagStore.counts(kind)
}

const tag: ToolDef = {
  name: 'tag',
  command: true,
  group: 'core',
  category: 'Tags & Repos',
  needsWorkspace: false,
  intent: 'Add or remove organization tags on any library entry.',
  params: {
    type: 'object',
    properties: {
      entry: { type: 'string', description: 'Target entry link (@kind:<id>)' },
      add: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }], description: 'Tags to add; null skips' },
      remove: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }], description: 'Tags to remove; null skips' }
    },
    required: ['entry']
  },
  async execute(params, ctx) {
    const add = Array.isArray(params.add) ? params.add.map(String).filter((s) => s.trim()) : []
    const remove = Array.isArray(params.remove) ? params.remove.map(String).filter((s) => s.trim()) : []
    if (!add.length && !remove.length) {
      throw toolFail({
        error: t('tool.error.missing_any'),
        valid: tagCounts().slice(0, 20).map((x) => x.tag),
        fix: t('tool.core.tag.empty_fix')
      })
    }
    const { kind, id, tags } = setTags(str(params, 'entry'), add, remove, { agentId: ctx.agentId })
    const displayId = entryId(kind, id, kind.title(id), { agentId: ctx.agentId })
    return toolOk({
      ok: t('tool.core.tag.ok', {
        kind: kind.kind,
        id: displayId,
        link: linkFor(kind.kind, displayId),
        tags: tags.length ? tags.map((x) => `#${x}`).join(' ') : '(none)'
      })
    })
  }
}

const pickRandom: ToolDef = {
  name: 'pick_random',
  group: 'core',
  category: 'Tags & Repos',
  needsWorkspace: false,
  activity: () => 'rolling',
  intent: 'Draw one or more random values from a rollable library repo or deck.',
  params: {
    type: 'object',
    properties: {
      entry: { type: 'string', description: 'Rollable entry link (@repo:<id> or @deck:<id>)' },
      count: { type: ['integer', 'null'], description: 'Number of draws (1-10); null draws 1' }
    },
    required: ['entry']
  },
  async execute(params, ctx) {
    const entry = str(params, 'entry').trim()
    const count = Math.max(1, Math.min(10, typeof params.count === 'number' ? Math.round(params.count) : 1))
    const values = Array.from({ length: count }, () => rollEntry(entry, { agentId: ctx.agentId }))
    return toolOk({
      ok: t('tool.core.pick_random.ok', { count, entry }),
      body: count === 1 ? values[0] : values.map((v) => `- ${v}`).join('\n')
    })
  }
}

const sheetWrite: ToolDef = {
  name: 'sheet_write',
  group: 'core',
  category: 'Characters & D&D',
  needsWorkspace: false,
  activity: () => 'writing a character',
  intent: 'Create a new character sheet or patch an existing sheet\'s profile fields, faction allegiance, and reasoning/voice settings.',
  params: {
    type: 'object',
    properties: {
      sheet: { type: 'string', description: 'Character sheet name or id (creates a new sheet if not found)' },
      values: { oneOf: [{ type: 'null' }, OBJECT], description: `Map of field name to markdown value (standard fields: ${SHEET_FIELDS.join(', ')}); null leaves fields unchanged` },
      remove: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }], description: 'Field names to delete; null skips' },
      faction: { type: ['string', 'null'], description: 'Faction id or name; "" clears allegiance; null keeps current' },
      mind: {
        oneOf: [
          { type: 'null' },
          {
            type: 'object',
            properties: {
              reasoningStyle: { type: ['string', 'null'], description: 'Reasoning style id or name; "" clears; null keeps current' },
              howItThinks: { type: ['string', 'null'], description: 'Notes on how this character thinks; null keeps current' },
              voiceConstraints: { type: ['string', 'null'], description: 'Voice constraints and rules; null keeps current' },
              forceReason: { type: ['boolean', 'null'], description: 'true forces reasoning before speaking; null keeps current' }
            }
          }
        ],
        description: 'Partial patch for character mind/reasoning settings; null keeps current'
      }
    },
    required: ['sheet']
  },
  async execute(params) {
    const name = str(params, 'sheet').trim()
    const id = findSheet(name)
    const current = id ? getSheet(id) : { id: null, title: name, fields: [...SHEET_FIELDS], values: {} as Record<string, string>, faction: null, mind: null }
    const values = { ...current.values }
    const fields = [...current.fields]
    const given = params.values && typeof params.values === 'object' ? (params.values as Record<string, unknown>) : {}
    for (const [field, text] of Object.entries(given)) {
      const key = field.trim()
      if (!key) continue
      values[key] = typeof text === 'string' ? text : JSON.stringify(text)
      if (!fields.includes(key)) fields.push(key)
    }
    const drop = new Set(Array.isArray(params.remove) ? params.remove.map((f) => String(f).trim()) : [])
    let factionPatch: string | null | undefined = undefined
    if (typeof params.faction === 'string') {
      const rawFaction = params.faction.trim()
      if (!rawFaction) factionPatch = null
      else {
        const allFactions = factions.list(null)
        const found = factions.find(rawFaction, null) ?? matchById(rawFaction, allFactions, (f) => [f.id, f.name])
        if (!found) {
          const validIds = allFactions.map((f) => f.id)
          throw toolFail({
            error: t('tool.error.not_found', { what: 'faction', query: rawFaction }),
            closest: closestIds(rawFaction, validIds),
            valid: validIds,
            onNull: t('tool.core.sheet.faction_default'),
            fix: t('tool.core.sheet.faction_fix')
          })
        }
        factionPatch = found.id
      }
    }
    let mindPatch = current.mind ?? null
    if (params.mind && typeof params.mind === 'object' && !Array.isArray(params.mind)) {
      const m = params.mind as Record<string, unknown>
      const curMind = current.mind ?? {}
      let nextStyle = curMind.reasoningStyle
      if (typeof m.reasoningStyle === 'string') {
        const ref = m.reasoningStyle.trim()
        if (!ref) nextStyle = undefined
        else {
          const allStyles = styles.list()
          const st = styles.find(ref) ?? matchById(ref, allStyles, (x) => [x.id, x.name])
          if (!st) {
            const validIds = allStyles.map((x) => x.id)
            throw toolFail({
              error: t('tool.error.not_found', { what: 'reasoningStyle', query: ref }),
              closest: closestIds(ref, validIds),
              valid: validIds,
              onNull: t('tool.core.sheet.style_default'),
              fix: t('tool.core.sheet.style_fix')
            })
          }
          nextStyle = st.id
        }
      }
      mindPatch = {
        ...curMind,
        ...(nextStyle !== undefined ? { reasoningStyle: nextStyle } : {}),
        ...(typeof m.howItThinks === 'string' ? { howItThinks: m.howItThinks.trim() } : {}),
        ...(typeof m.voiceConstraints === 'string' ? { voiceConstraints: m.voiceConstraints.trim() } : {}),
        ...(typeof m.forceReason === 'boolean' ? { forceReason: m.forceReason } : {})
      }
      if (typeof m.reasoningStyle === 'string' && !m.reasoningStyle.trim()) delete mindPatch.reasoningStyle
    }
    const saved = saveSheet({
      id: current.id,
      title: current.title,
      fields: fields.filter((f) => !drop.has(f)),
      values,
      ...(factionPatch !== undefined ? { faction: factionPatch } : {}),
      ...(params.mind !== undefined ? { mind: mindPatch } : {})
    })
    return toolOk({
      ok: t('tool.core.sheet.ok', {
        verb: id ? 'updated' : 'created',
        id: saved.id,
        link: linkFor('sheet', saved.id),
        fields: saved.fields.join(', ')
      })
    })
  }
}

const repoWrite: ToolDef = {
  name: 'repo_write',
  group: 'core',
  category: 'Tags & Repos',
  needsWorkspace: false,
  activity: () => 'writing a repo',
  intent: 'Create or update a rollable value repository (random table) used by pick_random and inline templates.',
  params: {
    type: 'object',
    properties: {
      repo: { type: 'string', description: 'Repo name or id (creates a new repo if not found)' },
      add: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }], description: 'Values to append (supports {<other_repo>} and {tag:<tag>} references); null skips' },
      values: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }], description: 'Full replacement list of values; null keeps current values' },
      remove: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }], description: 'Values to remove (case-insensitive); null skips' },
      tags: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }], description: 'Replacement tag list; null keeps current tags' }
    },
    required: ['repo']
  },
  async execute(params) {
    const name = str(params, 'repo').trim()
    const id = findRepo(name)
    const current = id ? getRepo(id) : { id: null, title: name, tags: [] as string[], scope: 'use' as const, values: [] as string[] }
    const listOf = (k: string) => (Array.isArray(params[k]) ? (params[k] as unknown[]).map((v) => String(v)).filter((v) => v.trim()) : null)
    let values = listOf('values') ?? current.values
    values = [...values, ...(listOf('add') ?? [])]
    const drop = new Set((listOf('remove') ?? []).map((v) => v.trim().toLowerCase()))
    values = values.filter((v) => !drop.has(v.trim().toLowerCase()))
    const saved = saveRepo({ id: current.id, title: current.title, tags: listOf('tags') ?? current.tags, scope: current.scope, values })
    return toolOk({
      ok: t('tool.core.repo.ok', {
        verb: id ? 'updated' : 'created',
        id: saved.id,
        link: linkFor('repo', saved.id),
        count: saved.values.length
      })
    })
  }
}

export const DATA_TOOLS: ToolDef[] = [find, read, INSPECT_SCHEMA, addPage, updatePage, renamePage, removePage, pageItems, pageFields, show, addHtml, draw, tag, pickRandom, sheetWrite, ...CHARACTER_TOOLS, repoWrite, ...SLIDESHOW_TOOLS]
