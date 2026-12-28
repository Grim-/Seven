import { useMemo } from 'react'
import { factionRank, type StoredFaction } from '@shared/game/factions'
import { BrowsePick, type BrowseOption } from '../ui'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { useWorldScope } from '../game/worldScope'

function useFaction(factionId: string, worldId?: string): StoredFaction | null {
  const scoped = useWorldScope()
  const world = worldId ?? scoped ?? undefined
  const factions: StoredFaction[] = useLive(() => engine('factions.list', world ? { world } : undefined), 'factions.changed', [world ?? '']) ?? []
  return factions.find((f) => f.id === factionId) ?? null
}

/** Picks a rank from one faction's own ladder. */
export function FactionRankPick({ factionId, value, onChange, worldId }: { factionId: string; value: string; onChange: (rank: string) => void; worldId?: string }) {
  const faction = useFaction(factionId, worldId)
  const options = useMemo<BrowseOption[]>(() => faction ? (faction.ranks ?? []).map((r) => ({ value: r.id, label: r.name, group: faction.name, note: `level ${r.level}` })) : [], [faction])
  if (!factionId) return <span className="text-[12px] text-faint">Pick the faction first.</span>
  if (!faction) return <span className="text-[12px] text-alert">No faction "{factionId}" in this world.</span>
  if (!options.length) return <span className="text-[12px] text-faint">{faction.name} has no ranks yet.</span>
  return <BrowsePick value={value || null} options={options} placeholder="Pick a rank…" onChange={(v) => onChange(v ?? '')} />
}

/** A rank's name on its faction's ladder; a rank not on it shows as missing. */
export function FactionRankName({ factionId, value, worldId }: { factionId: string; value: string; worldId?: string }) {
  const faction = useFaction(factionId, worldId)
  const rank = faction ? factionRank(faction, value) : null
  return rank ? <>{rank.name}</> : <span className="text-alert" title="Not on this faction's ladder">{value}</span>
}
