import { useMemo } from 'react'
import { triggerFlagsIn } from '@shared/game/triggers'
import { thingsInSpaces } from '@shared/mapLayers/completeMap'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'

/** Every flag a World has set, or that its triggers, layers and props ask about, sorted. */
export function useWorldFlagNames(world?: string): string[] {
  const flags = useLive(() => (world ? engine('worlds.flags', { id: world }) : Promise.resolve({})), 'worlds.changed', [world])
  const uses = useLive(() => (world ? engine('worlds.outlineUses', { id: world }) : Promise.resolve([])), 'worlds.changed', [world])

  return useMemo(() => {
    const names = new Set<string>(Object.keys(flags ?? {}))
    for (const u of uses ?? []) {
      for (const t of thingsInSpaces(u.instance, 'triggers')) for (const f of triggerFlagsIn(t)) names.add(f)
      for (const gating of [...Object.values(u.layerGating ?? {}), ...Object.values(u.propGating ?? {})]) {
        if (gating.needsFlag) names.add(gating.needsFlag)
        if (gating.hiddenIfFlag) names.add(gating.hiddenIfFlag)
      }
    }
    return [...names].sort()
  }, [flags, uses])
}
