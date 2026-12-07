import { toId } from '../ids'
import type { PropCollision } from '../maps'
import type { Size } from '../shapes'
import { cleanComponents, type ComponentDef } from './core'
import {
  cleanStoryboardBinding,
  describeStoryboardForAgent,
  type StoryboardBinding
} from './storyboards'

export type MapObjectGraphicSource =
  | { type: 'seven'; assetId: string }
  | { type: 'file'; assetId: string; filePath?: string }
  | { type: 'tile'; assetId: string; col: number; row: number; tileW: number; tileH: number; gid?: number }

export interface StoredMapObject extends StoryboardBinding {
  id: string
  name: string
  image: string
  size: Size
  graphicSource?: MapObjectGraphicSource
  collision: PropCollision
  entry?: string | null
  comps?: ComponentDef[]
  description: string
  tags: string[]
  updatedAt: number
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

export function cleanStoredMapObject(raw: unknown): StoredMapObject | null {
  const v = obj(raw)
  const name = str(v.name).trim()
  if (!name) return null
  const id = (str(v.id) && toId(str(v.id))) || toId(name)
  const image = str(v.image)
  const sizeObj = obj(v.size)
  const size: Size = {
    w: Number(sizeObj.w) || 32,
    h: Number(sizeObj.h) || 32
  }
  const collision: PropCollision = v.collision === 'solid' ? 'solid' : 'passable'
  const tags = Array.isArray(v.tags)
    ? v.tags.filter((t): t is string => typeof t === 'string' && Boolean(t.trim())).map((t) => toId(t))
    : []
  const comps = cleanComponents(v.comps)

  return {
    id,
    name,
    image,
    size,
    graphicSource: v.graphicSource as MapObjectGraphicSource | undefined,
    collision,
    entry: str(v.entry) || null,
    ...cleanStoryboardBinding(v, '', `obj_${id}`),
    ...(comps.length ? { comps } : {}),
    description: str(v.description),
    tags,
    updatedAt: typeof v.updatedAt === 'number' ? v.updatedAt : Date.now()
  }
}

export function blankStoredMapObject(): StoredMapObject {
  return {
    id: '',
    name: '',
    image: '',
    size: { w: 32, h: 32 },
    graphicSource: undefined,
    collision: 'solid',
    entry: null,
    comps: [],
    description: '',
    tags: [],
    updatedAt: Date.now()
  }
}

export function storedMapObjectText(o: StoredMapObject): string {
  const lines: string[] = [`# Object: ${o.name}`, `Collision: ${o.collision}`]
  if (o.description) lines.push(o.description)
  if (o.entry) lines.push(`Linked Entry: ${o.entry}`)
  if (o.storyboardId) lines.push(`Storyboard: @storyboard:${o.storyboardId}`)
  else if (o.graph && o.graph.nodes.length > 0) lines.push(`Storyboard:\n${describeStoryboardForAgent(o.graph)}`)
  if (o.tags.length) lines.push(`Tags: ${o.tags.map((tg) => `#${tg}`).join(' ')}`)
  return lines.join('\n\n')
}
