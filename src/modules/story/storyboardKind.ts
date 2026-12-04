import {
  cleanStoryboard,
  describeStoryboardForAgent,
  type Storyboard
} from '@shared/game/storyboards'
import { type Kind } from '../../engine/library/kinds'
import type { EntryRef } from '../../engine/library/packing'
import { storyboards } from '../../engine/worlds/storyboards'
import { worlds } from '../../engine/worlds/store'

/** Standalone boards are addressed by their own id; a world's boards by `<world>/<id>`. */
function parseRef(ref: string): { world: string; id: string } {
  const cut = ref.indexOf('/')
  return cut < 0 ? { world: '', id: ref } : { world: ref.slice(0, cut), id: ref.slice(cut + 1) }
}

function refOf(board: Storyboard): string {
  return board.worldId ? `${board.worldId}/${board.id}` : board.id
}

function allBoards(): Storyboard[] {
  const out = [...storyboards.list('')]
  for (const world of worlds.list()) out.push(...storyboards.list(world.id))
  return out
}

function boardAt(ref: string): Storyboard {
  const { world, id } = parseRef(ref)
  const board = storyboards.get(world, id)
  if (!board) throw new Error(`There is no storyboard "${ref}".`)
  return board
}

function worldName(worldId: string): string {
  if (!worldId) return 'Chat'
  return worlds.list().find((w) => w.id === worldId)?.name ?? worldId
}

export const storyboardKind: Kind = {
  kind: 'storyboard',
  inKindList: false,
  label: 'Storyboard',
  plural: 'Storyboards',
  icon: 'workflow',
  description: 'storyboard node graphs: scenes, choices, checks and effects wired as a behaviour tree',
  group: 'Worlds',
  parts: [],
  actions: [],
  available: () => true,
  exportable: true,
  export: (ref) => {
    const board = boardAt(ref)
    return { title: board.title, markdown: describeStoryboardForAgent(board), json: board }
  },
  search(query, limit) {
    const q = query.trim().toLowerCase()
    return allBoards()
      .filter(
        (b) =>
          !q ||
          b.title.toLowerCase().includes(q) ||
          b.id.toLowerCase().includes(q) ||
          b.description.toLowerCase().includes(q) ||
          (b.tags ?? []).some((t) => t.toLowerCase().includes(q))
      )
      .slice(0, limit)
      .map((b) => ({
        kind: 'storyboard',
        id: refOf(b),
        title: b.title,
        excerpt: `storyboard in ${worldName(b.worldId)}`,
        at: b.updatedAt
      }))
  },
  resolve(ref) {
    const direct = allBoards().find((b) => refOf(b) === ref || b.id === ref)
    if (direct) return refOf(direct)
    const lower = ref.trim().toLowerCase()
    const named = allBoards().find((b) => b.title.toLowerCase() === lower)
    return named ? refOf(named) : null
  },
  title(ref) {
    try {
      return boardAt(ref).title
    } catch {
      return ref
    }
  },
  line(ref) {
    const board = boardAt(ref)
    const nodes = `${board.nodes.length} node${board.nodes.length === 1 ? '' : 's'}`
    return `${nodes} · ${worldName(board.worldId)}${board.tags?.length ? ` · #${board.tags.join(' #')}` : ''}`
  },
  card: (ref) => describeStoryboardForAgent(boardAt(ref)),
  full: (ref) => describeStoryboardForAgent(boardAt(ref)),
  remove(ref) {
    const { world, id } = parseRef(ref)
    storyboards.remove(world, id)
  },
  rename(ref, name) {
    const board = boardAt(ref)
    storyboards.save(board.worldId, { ...board, title: name }, board.id)
  },
  pack(ref) {
    const board = boardAt(ref)
    return { ...board, worldId: undefined, updatedAt: undefined }
  },
  uses(ref) {
    const board = boardAt(ref)
    const out: EntryRef[] = []
    const seen = new Set<string>()
    for (const node of board.nodes) {
      const sub = node.data.storyboardId?.trim()
      if (!sub || seen.has(sub)) continue
      seen.add(sub)
      out.push({ kind: 'storyboard', id: board.worldId ? `${board.worldId}/${sub}` : sub })
    }
    return out
  },
  unpack(value, how) {
    const replace = how.replace ? parseRef(how.replace) : null
    const world = replace ? replace.world : (how.targetWorld ?? '')
    const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : null
    if (!raw) throw new Error('The storyboard in this picture is damaged')
    const cleaned = cleanStoryboard({ ...raw, worldId: world }, world, typeof raw.id === 'string' ? raw.id : undefined)
    if (!cleaned) throw new Error('The storyboard in this picture is damaged')
    const id = replace ? replace.id : storyboards.freeId(world, cleaned.id || cleaned.title)
    const saved = storyboards.save(world, { ...cleaned, id }, replace ? replace.id : null)
    return refOf(saved)
  }
}
