import type { ComponentDef } from '../game/core/registry'
import { cleanCollision, type CollisionBox, type CollisionTypeId, type ObjectStateMatch, type ObjectStateRule } from '../maps'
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

/** What a `.mapobjectrecipe` makes: the object's shape, in-world description, states, and its pieces. */
export interface MapObjectRecipe {
  meta: MapObjectRecipeMeta
  collision: CollisionTypeId
  size: Size
  collisionBox?: CollisionBox
  description?: string
  states?: ObjectStateRule[]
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

type Section = 'none' | 'meta' | 'object' | 'states' | 'pieces'
const SECTIONS: readonly Section[] = ['meta', 'object', 'states', 'pieces']

const keyValue = (line: string): { key: string; value: string } | null => {
  const eq = line.indexOf('=')
  if (eq <= 0) return null
  return { key: line.slice(0, eq).trim(), value: unquoteMetaValue(line.slice(eq + 1)) }
}

const numbers = (value: string): number[] => value.split(',').map((n) => Number(n.trim()))

/**
 * Parses a `.mapobjectrecipe`:
 * - `[meta]` id, name, description, tags, order;
 * - `[object]` collision (a collision type id, empty for none; `when_allowed` when left out), width, height, footprint (`x, y, w, h` as fractions of the picture);
 * - `[states]` one state rule per line (`<flag> [name="…"] [collision=""] [opacity=0.5] [visible=false] [match=is_set|is_not_set|equals] [value=…] [priority=0]`);
 * - `[pieces]` one piece per line (`type key=value …`, `base.health=5` for a value inside a value); a line indented under a piece goes inside it.
 */
export function parseMapObjectRecipe(raw: string, fallbackId = 'map_object_recipe'): MapObjectRecipeParseResult {
  const { text, lineOffset } = unwrapCodeFence(raw)
  const errors: MapObjectRecipeIssue[] = []
  const meta: MapObjectRecipeMeta = { id: fallbackId, name: fallbackId, description: '', tags: [] }
  let collision: CollisionTypeId = 'when_allowed'
  const size: Size = { w: 32, h: 32 }
  let collisionBox: CollisionBox | undefined
  let objectDescription: string | undefined
  const states: ObjectStateRule[] = []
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
      } else if (kv.key === 'width' || kv.key === 'height') {
        const n = Number(kv.value)
        if (!(n > 0)) return void fail(`${kv.key} must be a positive number`)
        if (kv.key === 'width') size.w = n
        else size.h = n
      } else if (kv.key === 'footprint') {
        const [x, y, w, h] = numbers(kv.value)
        if (![x, y, w, h].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)) return void fail('footprint is "x, y, w, h", each 0 to 1')
        collisionBox = { x, y, w, h }
      } else if (kv.key === 'description') {
        objectDescription = kv.value
      } else fail(`Unknown [object] key "${kv.key}"`)
      return
    }

    if (section === 'states') {
      const [flag, ...args] = tokenizeArgs(line)
      if (!flag) return
      const rule: ObjectStateRule = { id: flag, flag }
      for (const token of args) {
        const kv = splitKeyValue(token)
        if (!kv) return void fail(`Expected "key=value", got "${token}"`)
        if (kv.forbidden) return void fail(`Forbidden key "${kv.key}"`)
        if (kv.key === 'id' && kv.value) rule.id = kv.value
        else if (kv.key === 'name') rule.name = kv.value
        else if (kv.key === 'collision') rule.collision = cleanCollision(kv.value)
        else if (kv.key === 'priority') {
          const n = Number(kv.value)
          if (!Number.isFinite(n)) return void fail(`priority must be a number`)
          rule.priority = n
        } else if (kv.key === 'opacity') {
          const n = Number(kv.value)
          if (!Number.isFinite(n) || n < 0 || n > 1) return void fail(`opacity must be 0 to 1`)
          rule.opacity = n
        } else if (kv.key === 'visible') {
          if (kv.value !== 'true' && kv.value !== 'false') return void fail(`visible must be true or false`)
          rule.visible = kv.value === 'true'
        } else if (kv.key === 'match') {
          if (kv.value !== 'is_set' && kv.value !== 'is_not_set' && kv.value !== 'equals') return void fail(`Unknown match "${kv.value}"`)
          rule.match = kv.value as ObjectStateMatch
        } else if (kv.key === 'value') {
          const parsed = parseScalar(kv.value)
          rule.value = typeof parsed === 'boolean' || typeof parsed === 'number' ? parsed : String(parsed ?? '')
        } else fail(`Unknown [states] key "${kv.key}"`)
      }
      states.push(rule)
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

  return errors.length
    ? { recipe: null, errors }
    : {
        recipe: {
          meta,
          collision,
          size,
          ...(collisionBox ? { collisionBox } : {}),
          ...(objectDescription !== undefined ? { description: objectDescription } : {}),
          ...(states.length ? { states } : {}),
          comps
        },
        errors
      }
}
