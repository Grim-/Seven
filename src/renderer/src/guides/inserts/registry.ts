import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { MapInputSpec, MapOutputSpec, PortType } from '@shared/graphTypes'
import { errorText } from '../../lib/format'

/**
 * Live text a guide page can put in its prompt and copy blocks with `{{live:<id>}}`: what this install
 * has registered right now (built-in and extensions), so a copied prompt carries only what the user has.
 */
export interface GuideInsertDef extends RegisteredExtension {
  readonly id: string
  text(): string
}

export const guideInsertRegistry = new ExtensionRegistry<GuideInsertDef>('guideInserts')

export function registerGuideInsert(def: GuideInsertDef, ownerId?: string | null): () => void {
  return guideInsertRegistry.register(def, ownerId ?? null)
}

const LIVE_RE = /\{\{live:([a-zA-Z0-9_.-]+)\}\}/g

/** `text` with every `{{live:<id>}}` replaced by that insert's text now (or a note when there is none). */
export function fillGuideInserts(text: string): string {
  return text.replace(LIVE_RE, (_, id: string) => {
    const insert = guideInsertRegistry.get(id)
    if (!insert) return `(nothing registered as "${id}")`
    try {
      return insert.text()
    } catch (err) {
      return `(could not list "${id}": ${errorText(err)})`
    }
  })
}

/** One line per item; an item that cannot be described (a broken extension) says so instead of stopping the list. */
export function describeEach<T>(items: readonly T[], line: (item: T) => string, name: (item: T) => string): string {
  if (!items.length) return '(none)'
  return items
    .map((item) => {
      try {
        return line(item)
      } catch (err) {
        return `- ${name(item)}: could not be described (${errorText(err)})`
      }
    })
    .join('\n')
}

export const typeName = (t: PortType | null | undefined) => (t ? t.type : '?')

export const portsLine = (ins: readonly MapInputSpec[], outs: readonly MapOutputSpec[]) =>
  `in: ${ins.map((p) => `${p.id}:${typeName(p.type)}${p.wireOnly ? '(wire)' : ''}`).join(', ') || '-'} | out: ${outs.map((p) => `${p.id}:${typeName(p.type)}`).join(', ') || '-'}`

export const fieldsLine = (fields: readonly ExtensionParamField[] | undefined) =>
  fields?.length ? `settings: ${fields.map((f) => `${f.id}(${f.kind})`).join(', ')}` : ''

/** Who registered it: built-in, or the extension's owner id. */
export const ownerTag = (registry: { ownerOf(id: string): string | null | undefined }, id: string) => {
  const owner = registry.ownerOf(id)
  return owner && owner !== 'builtin' ? ` [from ${owner}]` : ''
}
