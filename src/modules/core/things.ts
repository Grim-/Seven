import type { WidgetSource } from '@shared/types'
import { t } from '@shared/lang'
import { mergeWidgetSources } from '../../engine/data/widgetSources'
import { partSource } from '../../engine/library/partWidget'
import { entryId, find as libraryFind, kindOf, kinds, linkPart, partMiss, type Kind, type KindContext } from '../../engine/library/kinds'
import { type ToolContext } from '../../engine/tools/types'
import { toolFail } from '../../engine/tools/reply'
import { canShowPaths, registerShownFile } from '../../engine/tools/shown'
import { pathExists, pathLike } from '../read/tools'

export function hitId(h: { kind: string; id: string; title: string }, kctx: KindContext): string {
  const k = kinds(kctx).find((x) => x.kind === h.kind)
  return k ? (k.pathOf?.(h.id, kctx) ?? entryId(k, h.id, h.title, kctx)) : h.id
}

export function thingsFrom(value: unknown, ctx: ToolContext): string[] {
  return (Array.isArray(value) ? value : [])
    .map((t) => String(t).trim())
    .filter(Boolean)
    .map((t) => (canShowPaths(ctx) && pathLike(t, ctx) && pathExists(t, ctx) ? `file/${registerShownFile(t, ctx)}` : t))
}

export interface Found {
  kind: Kind
  id: string
  part: string | null
}

export function resolveEntries(things: string[], kctx: KindContext): { found: Found[]; notes: string[] } {
  const found: Found[] = []
  const notes: string[] = []
  const unknown: string[] = []
  for (const thing of things) {
    let entry: { kind: Kind; id: string }
    try {
      entry = kindOf(thing, kctx)
    } catch {
      unknown.push(thing)
      continue
    }
    const part = linkPart(thing)
    const miss = partMiss(thing, part, kctx)
    if (miss) notes.push(miss)
    found.push({ ...entry, part: miss ? null : part })
  }
  if (unknown.length) {
    const closest: string[] = []
    for (const u of unknown) {
      const hits = libraryFind(u.split(/\s+/)[0], null, 3, kctx).slice(0, 4)
      for (const h of hits) closest.push(`@${h.kind}:${hitId(h, kctx)}`)
    }
    throw toolFail({
      error: t('tool.core.show.not_found', { items: unknown.join(', ') }),
      closest,
      fix: t('tool.core.show.not_found_fix')
    })
  }
  return { found, notes }
}

export function resolveThings(things: string[], onBoard: boolean, kctx: KindContext): { sources: WidgetSource[]; notes: string[] } {
  const { found, notes } = resolveEntries(things, kctx)
  const sources = found.map((f) => f.kind.place?.(f.id, f.part, onBoard) ?? (f.kind.presents?.widget ? { kind: f.kind.kind, id: f.id, part: f.part } : partSource(`${f.kind.kind}/${f.id}`, f.part, kctx)))
  return { sources: mergeWidgetSources(sources), notes }
}
