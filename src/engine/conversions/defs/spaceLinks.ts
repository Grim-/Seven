import fs from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { outlineEdit } from '@shared/mapLayers'
import { mapLayerHolding, mapSpaces, thingsInSpaces, withEachSpace } from '@shared/mapLayers/completeMap'
import { cleanLinks, mapRows, mapThingOf, PROP_THING, TRIGGER_THING, type MapData, type Wire } from '@shared/maps'
import { isVaultLocked } from '@shared/sealed'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes, readJson, writeJson } from '../../util/fs'
import { worlds } from '../../worlds/store'
import { registerConversion } from '../registry'

interface LegacyWorldLinks {
  worldId: string
  usesFile: string
  maps: { mapId: string; mapFile: string; links: Wire[] }[]
}

/**
 * Places legacy `WorldMapUse.links` onto the map space (`MapLayerData.links`) holding their source/target prop or trigger
 * (falling back to the map's first space), deduplicating by wire `id` and preserving any wires already on the space.
 */
export function migrateUseLinksToSpaces(map: MapData, links: readonly Wire[]): MapData {
  if (!links.length) return map
  const spaces = mapSpaces(map)
  const fallbackSpaceId = spaces[0]?.id ?? null
  if (!fallbackSpaceId) return map

  const spaceOfThing = (thingKey: string): string | null => {
    const { type, id } = mapThingOf(thingKey)
    if (type === PROP_THING) return mapLayerHolding(map.layers, id)?.id ?? null
    if (type === TRIGGER_THING) return spaces.find((s) => (s.triggers ?? []).some((t) => t.id === id))?.id ?? null
    return null
  }

  const bySpace = new Map<string, Wire[]>()
  for (const wire of links) {
    const targetSpace = spaceOfThing(wire.from) ?? spaceOfThing(wire.to) ?? fallbackSpaceId
    const list = bySpace.get(targetSpace) ?? []
    list.push(wire)
    bySpace.set(targetSpace, list)
  }

  return withEachSpace(map, (space) => {
    const incoming = bySpace.get(space.id)
    if (!incoming?.length) return space
    const existing = space.links ?? []
    const seen = new Set(existing.map((w) => w.id))
    const merged = [...existing, ...incoming.filter((w) => !seen.has(w.id))]
    return { ...space, links: merged }
  })
}

function pendingWorlds(): LegacyWorldLinks[] {
  return worlds.list().flatMap(({ id: worldId }) => {
    const usesFile = worlds.usesFile(worldId)
    if (!fs.existsSync(usesFile)) return []
    const doc = readJson<unknown>(usesFile, null)
    if (!doc || typeof doc !== 'object' || !Array.isArray((doc as { maps?: unknown }).maps)) return []
    const rows = mapRows(doc)
    const maps: LegacyWorldLinks['maps'] = []
    for (const row of rows) {
      if (!Object.hasOwn(row, 'links')) continue
      const mapId = typeof row.map === 'string' ? row.map : ''
      if (!mapId) continue
      const mapFile = worlds.mapFile(worldId, mapId)
      if (!fs.existsSync(mapFile)) continue
      const links = cleanLinks(row.links)
      // Include even empty `links: []` keys so legacy `row.links` fields are retired cleanly once verified.
      if (links.length > 0 || Array.isArray(row.links)) {
        maps.push({ mapId, mapFile, links })
      }
    }
    return maps.length ? [{ worldId, usesFile, maps }] : []
  })
}

registerConversion({
  id: 'world-map-links-into-spaces',
  domain: 'space-links',
  title: 'Move Map Signal Wires onto Map Spaces',
  description:
    'Signal wires between props and triggers now live directly on each map space (MapLayerData.links) so both Map Studio blueprints and World Studio maps share trigger and wire authoring.',
  inspect() {
    const items = pendingWorlds()
    const withWires = items.filter((w) => w.maps.some((m) => m.links.length > 0))
    if (!items.length) return null
    if (!withWires.length) {
      return {
        affects: [
          ...items.map((w) => `worlds/${w.worldId}/maps.json · retires empty legacy links field on ${w.maps.length} map row(s)`)
        ]
      }
    }
    return {
      affects: [
        ...items.flatMap((w) =>
          w.maps.map(
            (m) => `worlds/${w.worldId}/maps/${m.mapId}.json ← ${m.links.length} wire(s) from worlds/${w.worldId}/maps.json`
          )
        ),
        'Retires WorldMapUse.links from worlds/<world>/maps.json after verifying all wires on disk.'
      ]
    }
  },
  collectBackup() {
    const files: ArchiveFileInput[] = []
    for (const item of pendingWorlds()) {
      if (fs.existsSync(item.usesFile)) {
        files.push({ name: `worlds/${item.worldId}/maps.json`, data: readBytes(item.usesFile) })
      }
      for (const m of item.maps) {
        if (fs.existsSync(m.mapFile)) {
          files.push({ name: `worlds/${item.worldId}/maps/${m.mapId}.json`, data: readBytes(m.mapFile) })
        }
      }
    }
    return files
  },
  apply() {
    const items = pendingWorlds()
    let movedWires = 0
    let touchedMaps = 0
    const issues: string[] = []

    for (const item of items) {
      try {
        for (const m of item.maps) {
          const use = worlds.outlineUse(item.worldId, m.mapId)
          const read = worlds.mapRead(item.worldId, m.mapId)
          if (!use || !read) throw new Error(`Could not read map "${m.mapId}" in world "${item.worldId}".`)
          if (m.links.length > 0) {
            const migratedMap = migrateUseLinksToSpaces(read.outline, m.links)
            const edit = outlineEdit({ map: read.outline, layers: read.layers }, migratedMap)
            worlds.saveMapParts(item.worldId, { ...use, instance: migratedMap }, edit)

            // Verify every wire exists on disk before retiring legacy `row.links`.
            const verified = worlds.outlineUse(item.worldId, m.mapId)
            if (!verified) throw new Error(`Verification read failed for "${m.mapId}" in "${item.worldId}".`)
            const savedIds = new Set(thingsInSpaces(verified.instance, 'links').map((w) => w.id))
            for (const expected of m.links) {
              if (!savedIds.has(expected.id)) {
                throw new Error(`Wire "${expected.id}" missing on disk after migrating "${m.mapId}" in "${item.worldId}".`)
              }
            }
            movedWires += m.links.length
          }
          touchedMaps++
        }

        // Strip retired `links` property from `worlds/<world>/maps.json` and verify on disk.
        const rawDoc = readJson<Record<string, unknown> | null>(item.usesFile, null)
        if (rawDoc && Array.isArray(rawDoc.maps)) {
          const cleanedRows = rawDoc.maps.map((entry) => {
            if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry
            const { links: _retired, ...rest } = entry as Record<string, unknown>
            return rest
          })
          const expectedDoc = { ...rawDoc, maps: cleanedRows }
          writeJson(item.usesFile, expectedDoc)
          const diskDoc = readJson<Record<string, unknown> | null>(item.usesFile, null)
          if (!isDeepStrictEqual(diskDoc, JSON.parse(JSON.stringify(expectedDoc)))) {
            throw new Error(`Failed verifying worlds/${item.worldId}/maps.json after retiring row.links.`)
          }
        }
        worlds.emit('changed', item.worldId)
      } catch (err) {
        if (isVaultLocked(err)) throw err
        issues.push(`${item.worldId}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    const summary = `Migrated and verified ${movedWires} wire(s) across ${touchedMaps} world map(s) onto map spaces.`
    if (issues.length) throw new Error([summary, ...issues].join('\n'))
    return { summary }
  }
})
