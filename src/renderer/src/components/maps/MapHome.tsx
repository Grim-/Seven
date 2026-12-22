import { useMemo, useState } from 'react'
import { FileUp, Map as MapIcon, Sparkles, Upload } from 'lucide-react'
import type { MapData, MapMeta } from '@shared/maps'
import type { MapRecipeDef } from '@shared/extensions/mapGen/recipes'
import { generateSubdivision } from '@shared/game/subdivision'
import { anchorSpawners, graphResultTiles, terrainTilesetFor, writeGeneratedMap } from '@shared/mapGen/writeMap'
import type { LibrarySection } from '@shared/types'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { useApp } from '../../store/app'
import { useData, type DataSelection } from '../../store/data'
import { noteFailure } from '../../store/problems'
import { toast } from '../../store/toasts'
import { openPortableExport, openPortableImport } from '../portability/portabilityStore'
import { StudioHome } from '../studio/StudioHome'
import type { StudioItem } from '../studio/studioTypes'
import { Button } from '../ui'
import { MapImporter } from './MapImporter'
import { MapThumb } from './MapSurfaces'
import { MapGeneratorSlateBody, type ExtendedGenerateConfig } from './MapGeneratorSlateBody'
import { MAP_CELL, mapNewSource } from './mapNewSource'

interface MapItem extends StudioItem {
  meta: MapMeta
}

const EMPTY_MAPS: MapMeta[] = []

async function getMap(id: string): Promise<MapData> {
  const map = await engine('maps.get', { id })
  if (!map) throw new Error('That map no longer exists')
  return map
}

/** Landing page for Map Studio, on the shared `StudioHome`. */
export function MapHome({
  select
}: {
  section: LibrarySection
  selected: DataSelection
  select: (s: DataSelection | null) => void
}) {
  const maps = useLive<MapMeta[]>(() => engine('maps.list'), 'maps.changed', []) ?? EMPTY_MAPS
  const [creating, setCreating] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [previewRecipe, setPreviewRecipe] = useState<MapRecipeDef | null>(null)

  const sources = useMemo(() => [mapNewSource({ open: (m) => select({ kind: 'map', id: m.id }), onInspect: setPreviewRecipe })], [select])

  const items = useMemo<MapItem[]>(
    () =>
      [...maps]
        .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
        .map((m) => ({
          id: m.id,
          name: m.name,
          tags: m.tags ?? [],
          meta: m,
          facts: (
            <>
              <span>
                {Math.round(m.size.w / MAP_CELL)}×{Math.round(m.size.h / MAP_CELL)} tiles
              </span>
              {m.updatedAt && <span>· {new Date(m.updatedAt).toLocaleDateString()}</span>}
            </>
          ),
          thumb: () => <MapThumb id={m.id} />
        })),
    [maps]
  )

  const updateMap = async (id: string, change: Partial<MapData>, what: string) => {
    try {
      await engine('maps.save', { map: { ...(await getMap(id)), ...change } })
    } catch (err) {
      failed(`Could not ${what}`)(err)
    }
  }

  const duplicate = async (m: MapMeta) => {
    try {
      const { id: _id, name, updatedAt: _updated, ...rest } = await getMap(m.id)
      const created = await engine('maps.create', { name: `${name} Copy`, init: structuredClone(rest) })
      toast.success('Duplicated', `Created "${created.name}"`)
    } catch (err) {
      failed(`Could not duplicate "${m.name}"`)(err)
    }
  }

  const remove = (m: MapMeta) => engine('maps.remove', { id: m.id })

  const createFromGenerated = async (cfg: ExtendedGenerateConfig, fallbackName: string) => {
    if (creating) return
    setCreating(true)
    try {
      const prebuilt = cfg.prebuilt
      const w = prebuilt?.map.width ?? cfg.graph?.width ?? cfg.width ?? 200
      const h = prebuilt?.map.height ?? cfg.graph?.height ?? cfg.height ?? 200
      const created = await engine('maps.create', {
        name: cfg.graph?.name || fallbackName,
        init: {
          size: { w: w * MAP_CELL, h: h * MAP_CELL },
          tile: { w: MAP_CELL, h: MAP_CELL },
          ...(cfg.graph?.tags?.length ? { tags: [...cfg.graph.tags] } : {}),
          ...(cfg.graph ? { generator: cfg.graph } : {})
        }
      })
      if (prebuilt) {
        const outNode = cfg.graph?.nodes.find((n) => n.kind === 'map_output')
        const recipeTilesetId = (outNode?.params.tilesetAssetId as string | undefined) || null
        const overrideAssetId = recipeTilesetId ?? useApp.getState().settings?.defaultTilesetAssetId ?? null
        const bundled = await engine('maps.ensureDefaultTileset', { overrideAssetId })
        if (bundled) useData.getState().onAsset(bundled.asset.id, bundled.asset)
        const written = writeGeneratedMap(created, {
          label: 'Graph',
          map: prebuilt.map,
          tiles: graphResultTiles(prebuilt),
          tileset: terrainTilesetFor(created, bundled),
          spawners: prebuilt.anchors ? anchorSpawners(prebuilt) : [],
          generator: cfg.graph
        })
        await engine('maps.save', {
          map: { ...written.map, subdivision: generateSubdivision(written.map, written.map.subdivision?.parameters.spacing) }
        })
      } else if (cfg.graph?.id) {
        await engine('mapGraphs.applyToMap', {
          graphId: cfg.graph.id,
          target: { kind: 'blueprint', map: created.id },
          width: w,
          height: h,
          seed: cfg.graph.seed
        }).catch(noteFailure('maps', 'Could not apply generated map graph'))
      }
      setPreviewRecipe(null)
      select({ kind: 'map', id: created.id })
      toast.success('Map Created', `Created "${created.name}"`)
    } catch (err) {
      failed('Could not create map from recipe')(err)
    } finally {
      setCreating(false)
    }
  }

  if (previewRecipe) {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
        <MapGeneratorSlateBody
          key={previewRecipe.id}
          initialRecipeId={previewRecipe.id}
          initialGraph={previewRecipe.graph}
          applyLabel="Create Map"
          onGenerate={(cfg) => createFromGenerated(cfg, previewRecipe.name)}
          onArmStamp={() => toast.info('Open a Map to Stamp', 'Click Create Map to save this graph into a new map first.')}
          onClose={() => setPreviewRecipe(null)}
        />
      </div>
    )
  }

  return (
    <>
      <StudioHome
        title="Map Studio"
        icon={<MapIcon className="h-4.5 w-4.5" />}
        sources={sources}
        source="map"
        items={items}
        itemLabel="Maps"
        emptyHint="Press New, or pick a blank grid, artwork or a map recipe above."
        headerActions={
          <>
            <Button size="sm" icon={<FileUp className="h-3.5 w-3.5" />} onClick={() => setImportOpen(true)} title="Import a Tiled map (.tmj) with layers, tilesets and collision">
              Import Tiled
            </Button>
            <Button size="sm" icon={<Sparkles className="h-3.5 w-3.5" />} onClick={() => openPortableImport({ targetKind: 'mapgraph' })} title="Import a .maprecipe, JSON graph or .sevenpack">
              Import recipe
            </Button>
          </>
        }
        onOpen={(i) => select({ kind: 'map', id: i.id })}
        onRename={(i, name) => void updateMap(i.id, { name }, `rename "${i.name}"`)}
        onSetTags={(i, tags) => void updateMap(i.id, { tags }, `tag "${i.name}"`)}
        onDuplicate={(i) => void duplicate(i.meta)}
        deleteItem={(i) => remove(i.meta)}
        actions={(i) => ({
          menu: [{ label: 'Export…', icon: <Upload className="h-3.5 w-3.5" />, onSelect: () => openPortableExport({ kind: 'map', entries: [i.id] }) }]
        })}
      />
      {importOpen && <MapImporter onClose={() => setImportOpen(false)} />}
    </>
  )
}
