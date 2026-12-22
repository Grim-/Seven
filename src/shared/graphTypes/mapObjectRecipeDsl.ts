import type { ComponentDef } from '../game/core/registry'
import { cleanCollision, type CollisionBox, type PropCollision } from '../maps'
import type { Size } from '../shapes'
import { parseTagList } from '../tags'
import { FORBIDDEN_KEYS, parseScalar, splitKeyValue, stripComment, tokenizeArgs, unquoteMetaValue, unwrapCodeFence } from './recipeText'

export interface MapObjectRecipeMeta {
  id: string
  name: string
  description: string
  tags: string[]
  order?: number
}

/** What a `.mapobjectrecipe` makes: the object's shape and its pieces. */
export interface MapObjectRecipe {
  meta: MapObjectRecipeMeta
  collision: PropCollision
  size: Size
  collisionBox?: CollisionBox
  comps: ComponentDef[]
}

export interface MapObjectRecipeIssue {
  line: number
  message: string
}

export interface MapObjectRecipeParseResult {
  recipe: MapObjectRecipe | null
  errors: MapObjectRecipeIssue[]
}

type Section = 'none' | 'meta' | 'object' | 'pieces'
const SECTIONS: readonly Section[] = ['meta', 'object', 'pieces']

const keyValue = (line: string): { key: string; value: string } | null => {
  const eq = line.indexOf('=')
  if (eq <= 0) return null
  return { key: line.slice(0, eq).trim(), value: unquoteMetaValue(line.slice(eq + 1)) }
}

const numbers = (value: string): number[] => value.split(',').map((n) => Number(n.trim()))

/**
 * Parses a `.mapobjectrecipe`:
 * - `[meta]` id, name, description, tags, order;
 * - `[object]` collision, width, height, footprint (`x, y, w, h` as fractions of the picture);
 * - `[pieces]` one piece per line (`type key=value …`, `base.health=5` for a value inside a value); a line indented under a piece goes inside it.
 */
export function parseMapObjectRecipe(raw: string, fallbackId = 'map_object_recipe'): MapObjectRecipeParseResult {
  const { text, lineOffset } = unwrapCodeFence(raw)
  const errors: MapObjectRecipeIssue[] = []
  const meta: MapObjectRecipeMeta = { id: fallbackId, name: fallbackId, description: '', tags: [] }
  let collision: PropCollision = 'solid'
  const size: Size = { w: 32, h: 32 }
  let collisionBox: CollisionBox | undefined
  const comps: ComponentDef[] = []
  const stack: { indent: number; def: ComponentDef }[] = []
  let section: Section = 'none'

  text.split('\n').forEach((rawLine, index) => {
    const lineNo = index + 1 + lineOffset
    const stripped = stripComment(rawLine)
    const line = stripped.trim()
    if (!line) return
    const fail = (message: string) => errors.push({ line: lineNo, message })

    const header = /^\[(\w+)\]$/.exec(line)
    if (header) {
      const name = header[1].toLowerCase() as Section
      if (SECTIONS.includes(name)) section = name
      else {
        fail(`Unknown section [${header[1]}]`)
        section = 'none'
      }
      return
    }

    if (section === 'meta' || section === 'object') {
      const kv = keyValue(line)
      if (!kv) return void fail(`Expected "key = value" in [${section}]`)
      if (FORBIDDEN_KEYS.has(kv.key)) return void fail(`Forbidden key "${kv.key}"`)
      if (section === 'meta') {
        if (kv.key === 'id' && kv.value) meta.id = kv.value
        else if (kv.key === 'name' && kv.value) meta.name = kv.value
        else if (kv.key === 'description') meta.description = kv.value
        else if (kv.key === 'tags') meta.tags = parseTagList(kv.value)
        else if (kv.key === 'order' && Number.isFinite(Number(kv.value))) meta.order = Number(kv.value)
        else fail(`Unknown [meta] key "${kv.key}"`)
        return
      }
      if (kv.key === 'collision') {
        collision = cleanCollision(kv.value)
        if (collision !== kv.value) fail(`Collision "${kv.value}" is not solid, passable, bridge or water`)
      } else if (kv.key === 'width' || kv.key === 'height') {
        const n = Number(kv.value)
        if (!(n > 0)) return void fail(`${kv.key} must be a positive number`)
        if (kv.key === 'width') size.w = n
        else size.h = n
      } else if (kv.key === 'footprint') {
        const [x, y, w, h] = numbers(kv.value)
        if (![x, y, w, h].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)) return void fail('footprint is "x, y, w, h", each 0 to 1')
        collisionBox = { x, y, w, h }
      } else fail(`Unknown [object] key "${kv.key}"`)
      return
    }

    if (section === 'pieces') {
      const indent = stripped.length - stripped.trimStart().length
      const [type, ...args] = tokenizeArgs(line)
      if (!type) return
      const def: ComponentDef = { type }
      for (const token of args) {
        const kv = splitKeyValue(token)
        if (!kv) return void fail(`Expected "key=value", got "${token}"`)
        if (kv.forbidden) return void fail(`Forbidden key "${kv.key}"`)
        const path = kv.key.split('.')
        if (path.some((p) => !p || FORBIDDEN_KEYS.has(p))) return void fail(`Bad key "${kv.key}"`)
        const leaf = path.pop()!
        let into = def as Record<string, unknown>
        for (const p of path) into = (into[p] && typeof into[p] === 'object' ? into[p] : (into[p] = {})) as Record<string, unknown>
        into[leaf] = parseScalar(kv.value)
      }
      while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop()
      const parent = stack[stack.length - 1]?.def
      if (parent) parent.comps = [...((parent.comps as ComponentDef[] | undefined) ?? []), def]
      else comps.push(def)
      stack.push({ indent, def })
      return
    }

    fail('Content outside any [section]')
  })

  return errors.length ? { recipe: null, errors } : { recipe: { meta, collision, size, ...(collisionBox ? { collisionBox } : {}), comps }, errors }
}
