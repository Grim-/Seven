import { toId } from '../ids'
import { cleanCollision, cleanCollisionBox, cleanStateRules, newObject, type CollisionBox, type ObjectLayerData, type ObjectStateRule, type PropCollision } from '../maps'
import type { Point, Size } from '../shapes'
import { cleanComponents, type ComponentDef } from './core'
import { cleanInteractionPoints } from './core/params'
import {
  cleanStoryboardBinding,
  describeStoryboardForAgent,
  type StoryboardBinding
} from './storyboards'

export type MapObjectGraphicSource =
  | { type: 'seven'; assetId: string }
  | { type: 'file'; assetId: string; filePath?: string }
  | { type: 'tile'; assetId: string; col: number; row: number; tileW: number; tileH: number; gid?: number }
  /** One frame of a Sprite Studio atlas: the picture is `<assetId>#<spriteId>`. */
  | { type: 'atlas'; assetId: string; spriteId: string }

export interface StoredMapObject extends StoryboardBinding {
  id: string
  name: string
  image: string
  size: Size
  graphicSource?: MapObjectGraphicSource
  collision: PropCollision
  collisionBox?: CollisionBox
  interactionPoints?: ComponentDef[]
  states?: ObjectStateRule[]
  entry?: string | null
  comps?: ComponentDef[]
  /** The faction that owns each placed copy. */
  owner?: string
  description: string
  tags: string[]
  updatedAt: number
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const whole = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)
const positive = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null)

/** A picture source checked field by field; null when it is not a valid one. */
export function cleanGraphicSource(raw: unknown): MapObjectGraphicSource | null {
  const v = obj(raw)
  const assetId = str(v.assetId).trim()
  if (!assetId) return null
  if (v.type === 'seven') return { type: 'seven', assetId }
  if (v.type === 'file') return { type: 'file', assetId, ...(str(v.filePath) ? { filePath: str(v.filePath) } : {}) }
  if (v.type === 'atlas') {
    const spriteId = str(v.spriteId).trim()
    return spriteId ? { type: 'atlas', assetId, spriteId } : null
  }
  if (v.type === 'tile') {
    const col = whole(v.col)
    const row = whole(v.row)
    const tileW = positive(v.tileW)
    const tileH = positive(v.tileH)
    if (col === null || row === null || tileW === null || tileH === null) return null
    const gid = whole(v.gid)
    return { type: 'tile', assetId, col, row, tileW, tileH, ...(gid === null ? {} : { gid }) }
  }
  return null
}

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
  const tags = Array.isArray(v.tags)
    ? v.tags.filter((t): t is string => typeof t === 'string' && Boolean(t.trim())).map((t) => toId(t))
    : []
  const comps = cleanComponents(v.comps)
  const graphicSource = cleanGraphicSource(v.graphicSource)
  const collisionBox = cleanCollisionBox(v.collisionBox)
  const interactionPoints = cleanInteractionPoints(v.interactionPoints)
  const states = cleanStateRules(v.states)

  return {
    id,
    name,
    image,
    size,
    ...(graphicSource ? { graphicSource } : {}),
    collision: cleanCollision(v.collision),
    ...(collisionBox ? { collisionBox } : {}),
    ...(interactionPoints.length ? { interactionPoints } : {}),
    ...(states.length ? { states } : {}),
    entry: str(v.entry) || null,
    ...cleanStoryboardBinding(v, '', `obj_${id}`),
    ...(comps.length ? { comps } : {}),
    ...(str(v.owner) ? { owner: str(v.owner) } : {}),
    description: str(v.description),
    tags,
    updatedAt: typeof v.updatedAt === 'number' ? v.updatedAt : Date.now()
  }
}

/** What placing an object copies from its template: a stored object, or one of the built-in ones. */
export type ObjectTemplate = Pick<StoredMapObject, 'name' | 'image' | 'size' | 'collision'> &
  Partial<Pick<StoredMapObject, 'collisionBox' | 'interactionPoints' | 'states' | 'entry' | 'comps' | 'owner' | 'storyboardId' | 'subInputs' | 'graph'>>

/** A placed copy of a template at a spot on a map, carrying everything the template holds. */
export function objectLayerFrom(template: ObjectTemplate, at: Point, name: string = template.name): ObjectLayerData {
  const placed = newObject(name, template.image, template.size, at)
  return {
    ...placed,
    collision: template.collision,
    ...(template.collisionBox ? { collisionBox: { ...template.collisionBox } } : {}),
    ...(template.interactionPoints?.length ? { interactionPoints: structuredClone(template.interactionPoints) } : {}),
    states: structuredClone(template.states ?? []),
    entry: template.entry ?? null,
    ...(template.comps?.length ? { comps: structuredClone(template.comps) } : {}),
    ...(template.owner ? { owner: template.owner } : {}),
    ...(template.storyboardId ? { storyboardId: template.storyboardId } : {}),
    ...(template.subInputs ? { subInputs: structuredClone(template.subInputs) } : {}),
    ...(template.graph ? { graph: structuredClone(template.graph) } : {})
  }
}

export function blankStoredMapObject(): StoredMapObject {
  return {
    id: '',
    name: '',
    image: '',
    size: { w: 32, h: 32 },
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
