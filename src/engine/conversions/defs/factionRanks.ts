import fs from 'node:fs'
import { DEFAULT_FACTION_RANKS, type StoredFaction } from '@shared/game/factions'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes } from '../../util/fs'
import { factions } from '../../factions/store'
import { worlds } from '../../worlds/store'
import { registerConversion } from '../registry'

/** The four ranks every faction shared before each faction had its own ladder. */
const OLD_RANKS = DEFAULT_FACTION_RANKS.map((r) => ({ ...r }))

function unranked(): Map<string, StoredFaction[]> {
  const out = new Map<string, StoredFaction[]>()
  for (const w of worlds.list()) {
    const list = factions.list(w.id, 'template').filter((f) => !f.ranks?.length)
    if (list.length) out.set(w.id, list)
  }
  return out
}

registerConversion({
  id: 'faction-ranks-v1',
  domain: 'faction-ranks',
  title: 'Factions get their own rank ladders',
  description:
    'Each faction now has its own ladder of ranks. Faction Authority, Command Tables, storyboards and world changes keep the ranks they were set to (Envoy, Officer, Steward, Leader), so every faction without a ladder gets those four. Rename, reorder or replace them afterwards.',
  inspect() {
    const found = unranked()
    if (!found.size) return null
    const count = [...found.values()].reduce((n, list) => n + list.length, 0)
    return {
      affects: [`${count} ${count === 1 ? 'faction' : 'factions'} across ${found.size} ${found.size === 1 ? 'world' : 'worlds'} get Envoy, Officer, Steward and Leader`],
      options: [],
      decisions: []
    }
  },
  collectBackup() {
    const files: ArchiveFileInput[] = []
    for (const worldId of unranked().keys()) {
      const file = factions.fileFor(worldId)
      if (fs.existsSync(file)) files.push({ name: `worlds/${worldId}/factions.json`, data: readBytes(file) })
    }
    return files
  },
  apply() {
    let count = 0
    for (const [worldId, list] of unranked()) {
      const ids = new Set(list.map((f) => f.id))
      factions.writeWorld(worldId, factions.list(worldId, 'template').map((f) => (ids.has(f.id) ? { ...f, ranks: OLD_RANKS } : f)))
      const missing = factions.list(worldId, 'template').filter((f) => ids.has(f.id) && f.ranks?.length !== OLD_RANKS.length)
      if (missing.length) throw new Error(`Verification failed: ${missing.map((f) => f.id).join(', ')} in world "${worldId}" have no ladder.`)
      count += list.length
    }
    factions.emit('changed')
    return { summary: `Gave ${count} ${count === 1 ? 'faction' : 'factions'} the four old ranks.` }
  }
})
