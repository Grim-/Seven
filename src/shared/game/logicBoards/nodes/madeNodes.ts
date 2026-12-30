import { registerLogicNode, type LogicNodeDef } from '../../../extensions/logicBoards/nodes'

/** One node that is made from something registered elsewhere (a port type, a game piece, a condition) instead of written by hand. */
export interface MadeNode {
  key: string
  /** What it is made from: when that is replaced by another under the same key, the node is made again. */
  from: unknown
  make: () => LogicNodeDef
  /** Who brought what it is made from; Seven itself when left out. */
  owner?: string
}

type Follow = (changed: () => void) => unknown

/**
 * Keeps the nodes `wanted` asks for registered, now and each time something in `follow` changes (a Module comes or goes).
 * `settled` runs once they are, for what lists them (a picker group).
 */
export function keepNodesMade(wanted: () => MadeNode[], follow: readonly Follow[], settled?: () => void): void {
  const made = new Map<string, { from: unknown; dispose: () => void }>()

  const pass = () => {
    const list = new Map(wanted().map((node) => [node.key, node]))
    for (const [key, entry] of made) {
      if (list.get(key)?.from === entry.from) continue
      entry.dispose()
      made.delete(key)
    }
    for (const [key, { from, make, owner = 'builtin' }] of list) {
      if (!made.has(key)) made.set(key, { from, dispose: registerLogicNode(make(), owner) })
    }
    settled?.()
  }

  // Registering a node may itself be one of the changes followed: it asks for one more look, not one inside this one.
  let looking = false
  let again = false
  const look = () => {
    again = true
    if (looking) return
    looking = true
    try {
      while (again) {
        again = false
        pass()
      }
    } finally {
      looking = false
    }
  }
  for (const on of follow) on(look)
  look()
}
