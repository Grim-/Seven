import { useMemo, useState } from 'react'
import {
  Box,
  Cable,
  Compass,
  Layers,
  MapPin,
  Skull,
  Users,
  Waves,
  Zap
} from 'lucide-react'
import { showName } from '@shared/ids'
import { classifyMapTerrain, terrainDomainAt } from '@shared/game/mapTerrain'
import { PREDEFINED_OBJECTS, type PredefinedObject } from '@shared/game/predefinedObjects'
import type { StoredMapObject } from '@shared/game/mapObjects'
import type { CreatureDisposition, MapData, WorldMapUse } from '@shared/maps'
import { shapeBounds, type Point } from '@shared/shapes'
import type { WorldEntity } from '@shared/world'
import type { WorldNpc } from '@shared/worldNpcs'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { assetUrl, useAsset } from '../../store/data'
import { useCompendiumList } from '../dnd/useCompendiumList'
import { SheetPortrait } from '../data/SheetPortrait'
import { CountStepper, Segmented } from '../ui'
import type { AtlasCanvasTool, StampBrush } from './AtlasToolDock'
import {
  BuildPaletteDock,
  type BuildPaletteCategory,
  type BuildPaletteItem
} from './BuildPaletteDock'

type AtlasPaletteCat = 'npcs' | 'props' | 'regions' | 'spawners' | 'triggers'

const DISPOSITION_OPTS: { value: CreatureDisposition; label: string }[] = [
  { value: 'friendly', label: 'Friendly' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'hostile', label: 'Hostile' }
]

function AtlasPropThumb({ image, name }: { image?: string; name: string }) {
  const isDirect = Boolean(image && (image.startsWith('data:') || image.startsWith('http') || image.includes('/')))
  const asset = useAsset(isDirect ? '' : image ?? '')
  const src = isDirect ? image : asset ? assetUrl(asset) : ''
  if (!src) return <Box className="h-7 w-7 text-faint" />
  return <img src={src} alt={name} className="max-h-11 max-w-11 object-contain [image-rendering:pixelated]" />
}

interface AtlasBuildPaletteProps {
  worldId: string
  map: MapData
  use: WorldMapUse
  regions: Record<string, WorldEntity>
  places: Record<string, WorldEntity>
  regionSeeds: Record<string, Point>
  selectedRegion: string | null
  selectedPlace: string | null
  activeTool: AtlasCanvasTool
  stampBrush: StampBrush | null
  quickProp: PredefinedObject | StoredMapObject | null
  quickMonster: { id: string; name: string } | null
  showVoronoi: boolean
  onSelectTool: (tool: AtlasCanvasTool) => void
  onPickStamp: (brush: StampBrush) => void
  onPickProp: (prop: PredefinedObject | StoredMapObject) => void
  onPickMonster: (monster: { id: string; name: string }) => void
  onSelectRegion: (key: string) => void
  onSelectPlace: (key: string) => void
  onPanTo: (at: Point) => void
  onStartCreateRegion: () => void
  onStartCreatePlace: () => void
  onToggleVoronoi: () => void
  onAutoSeedVoronoi: () => void
}

/**
 * Sims 4 Expandable Bottom Visual Build Catalog tailored exclusively to **Worlds → Editor → Atlas**:
 * Cast/NPC Portraits, World Props, Land/Water Voronoi Regions & Places, Spawners, and Triggers.
 * Zero blueprint tile-painting tools — stays 100% faithful to World Atlas authoring.
 */
export function AtlasBuildPalette({
  worldId,
  map,
  use,
  regions,
  places,
  regionSeeds,
  selectedRegion,
  selectedPlace,
  activeTool,
  stampBrush,
  quickProp,
  quickMonster,
  showVoronoi,
  onSelectTool,
  onPickStamp,
  onPickProp,
  onPickMonster,
  onSelectRegion,
  onSelectPlace,
  onPanTo,
  onStartCreateRegion,
  onStartCreatePlace,
  onToggleVoronoi,
  onAutoSeedVoronoi
}: AtlasBuildPaletteProps) {
  const [cat, setCat] = useState<AtlasPaletteCat>('npcs')
  const [count, setCount] = useState(1)
  const [disposition, setDisposition] = useState<CreatureDisposition>('neutral')

  const templateNpcs: WorldNpc[] =
    useLive(() => engine('npcs.list', { world: worldId, layer: 'template' }), 'npcs.changed', [worldId]) ?? []
  const libraryObjects: StoredMapObject[] = useLive(() => engine('mapObjects.list'), 'mapObjects.changed') ?? []
  const { refs: monsters } = useCompendiumList('monster')

  const terrainMask = useMemo(() => classifyMapTerrain(map), [map.layers, map.tile.w, map.tile.h, map.tilesets])

  const categories = useMemo<BuildPaletteCategory[]>(
    () => [
      {
        id: 'npcs',
        label: 'Cast & NPCs',
        icon: <Users />,
        count: templateNpcs.length + monsters.length,
        subFilters: ['World NPCs', 'Archetypes', 'Bestiary']
      },
      {
        id: 'props',
        label: 'World Props',
        icon: <Box />,
        count: libraryObjects.length + PREDEFINED_OBJECTS.length,
        subFilters: ['Library', 'Containers', 'Doors & Portals', 'Interactables', 'Environment']
      },
      {
        id: 'regions',
        label: 'Regions',
        icon: <Layers />,
        count: Object.keys(regions).length + Object.keys(places).length,
        subFilters: ['Tools', 'Regions', 'Places']
      },
      {
        id: 'spawners',
        label: 'Spawners',
        icon: <Skull />,
        count: monsters.length
      },
      {
        id: 'triggers',
        label: 'Triggers',
        icon: <Zap />
      }
    ],
    [templateNpcs.length, monsters.length, libraryObjects.length, regions, places]
  )

  const items = useMemo<BuildPaletteItem[]>(() => {
    if (cat === 'npcs') {
      const npcCards: BuildPaletteItem[] = templateNpcs.map((npc) => ({
        id: `npc-${npc.id}`,
        label: showName(npc.title),
        subFilter: npc.archetype ? 'Archetypes' : 'World NPCs',
        badge: npc.archetype ? 'ARCH' : 'NPC',
        description: `Stamp ${showName(npc.title)} (×${count}) directly onto this World Atlas.`,
        active: activeTool === 'stamp' && stampBrush?.source === 'world-npc' && stampBrush.id === npc.id,
        art: <SheetPortrait image={npc.image} className="h-12 w-12 border border-line/40 object-cover" />,
        previewArt: <SheetPortrait image={npc.image} className="h-14 w-14 object-cover" />,
        onPick: () => {
          onPickStamp({
            source: 'world-npc',
            id: npc.id,
            name: showName(npc.title),
            count,
            faction: npc.faction ?? null,
            disposition: npc.disposition ?? disposition
          })
          onSelectTool('stamp')
        }
      }))

      const beastCards: BuildPaletteItem[] = monsters.slice(0, 60).map((m) => ({
        id: `beast-${m.id}`,
        label: m.name,
        subFilter: 'Bestiary',
        badge: m.facts?.cr !== undefined ? `CR ${String(m.facts.cr)}` : 'FOE',
        description: `Stamp ${m.name} (×${count}) as a live encounter token on this World Atlas.`,
        active: activeTool === 'stamp' && stampBrush?.source === 'bestiary' && stampBrush.id === m.id,
        art: (
          <div className="flex h-11 w-11 items-center justify-center border border-alert/35 bg-alert/10 text-alert">
            <Skull className="h-5 w-5" />
          </div>
        ),
        onPick: () => {
          onPickStamp({
            source: 'bestiary',
            id: m.id,
            name: m.name,
            count,
            faction: null,
            disposition: 'hostile'
          })
          onSelectTool('stamp')
        }
      }))

      return [...npcCards, ...beastCards]
    }

    if (cat === 'props') {
      const libCards: BuildPaletteItem[] = libraryObjects.map((o) => ({
        id: `lib-${o.id}`,
        label: o.name,
        subFilter: 'Library',
        badge: o.collision === 'passable' ? 'WALK' : undefined,
        description: o.description || 'Library map object. Pick and click anywhere on this World Atlas to drop.',
        active: activeTool === 'prop' && quickProp?.id === o.id,
        art: <AtlasPropThumb image={o.image} name={o.name} />,
        onPick: () => {
          onPickProp(o)
          onSelectTool('prop')
        }
      }))
      const preCards: BuildPaletteItem[] = PREDEFINED_OBJECTS.map((o) => ({
        id: `pre-${o.id}`,
        label: o.name,
        subFilter: o.category,
        badge: o.collision === 'passable' ? 'WALK' : undefined,
        description: `${o.description} Click anywhere on the World Atlas to place.`,
        active: activeTool === 'prop' && quickProp?.id === o.id,
        art: <AtlasPropThumb image={o.image} name={o.name} />,
        onPick: () => {
          onPickProp(o)
          onSelectTool('prop')
        }
      }))
      return [...libCards, ...preCards]
    }

    if (cat === 'regions') {
      const toolCards: BuildPaletteItem[] = [
        {
          id: 'voronoi-drop-land',
          label: '+ Land Region',
          subFilter: 'Tools',
          badge: 'VORONOI',
          description: 'Click any dry land on the map to drop a new Land Voronoi Region pin and partition coastlines automatically.',
          active: activeTool === 'voronoi',
          art: <Compass className="h-7 w-7 text-ok" />,
          onPick: () => onSelectTool('voronoi')
        },
        {
          id: 'voronoi-drop-sea',
          label: '+ Sea Region',
          subFilter: 'Tools',
          badge: 'SEA',
          description: 'Click any ocean or water on the map to drop a new Water/Sea Voronoi Region pin (separate polygon set from land).',
          active: activeTool === 'voronoi',
          art: <Waves className="h-7 w-7 text-tint-cyan" />,
          onPick: () => onSelectTool('voronoi')
        },
        {
          id: 'reg-new',
          label: 'Custom Zone',
          subFilter: 'Tools',
          badge: 'POLY',
          description: 'Hand-draw an explicit box or polygon Region override.',
          art: <Layers className="h-7 w-7 text-secondary-ink" />,
          onPick: onStartCreateRegion
        },
        {
          id: 'place-new',
          label: 'New Place',
          subFilter: 'Tools',
          badge: 'DRAW',
          description: 'Draw a new enterable Place or landmark footprint on this World Atlas.',
          art: <MapPin className="h-7 w-7 text-accent" />,
          onPick: onStartCreatePlace
        },
        {
          id: 'voronoi-seed',
          label: 'Auto-Seed All',
          subFilter: 'Tools',
          badge: 'LAND',
          description: 'Distribute Voronoi pins for all existing Regions onto dry land tiles (zero ocean bleed).',
          art: <MapPin className="h-7 w-7 text-ok" />,
          onPick: onAutoSeedVoronoi
        },
        {
          id: 'voronoi-toggle',
          label: showVoronoi ? 'Hide Voronoi' : 'Show Voronoi',
          subFilter: 'Tools',
          badge: showVoronoi ? 'ON' : 'OFF',
          description: 'Toggle Land & Water Voronoi Region overlays.',
          active: showVoronoi,
          art: <Layers className="h-7 w-7 text-accent-soft" />,
          onPick: onToggleVoronoi
        }
      ]

      const regionCards: BuildPaletteItem[] = Object.entries(regions).map(([rKey, rec]) => {
        const seed = regionSeeds[rKey]
        const isSea = Boolean(seed && terrainMask && terrainMask.waterCount > 0 && terrainDomainAt(terrainMask, seed) === 'water')
        return {
          id: `r-${rKey}`,
          label: String(rec?.Name || rKey),
          subFilter: 'Regions',
          badge: isSea ? 'SEA' : 'LAND',
          description: 'Click to focus this Region and inspect its Zone ECS components.',
          active: selectedRegion === rKey,
          art: isSea ? <Waves className="h-6 w-6 text-tint-cyan" /> : <Layers className="h-6 w-6 text-secondary-ink" />,
          onPick: () => {
            onSelectRegion(rKey)
            if (seed) onPanTo(seed)
          }
        }
      })

      const placeCards: BuildPaletteItem[] = Object.entries(places).map(([pKey, rec]) => {
        const sp = use.spawns?.[pKey]
        const fm = use.shapes[pKey]
        const pt = sp ?? (fm ? { x: Math.round(shapeBounds(fm).x + shapeBounds(fm).w / 2), y: Math.round(shapeBounds(fm).y + shapeBounds(fm).h / 2) } : null)
        return {
          id: `p-${pKey}`,
          label: String(rec?.Name || pKey),
          subFilter: 'Places',
          badge: fm ? 'ZONED' : undefined,
          description: 'Click to jump to this Place and configure Scene, Map Portal, or Zone ECS components.',
          active: selectedPlace === pKey,
          art: <MapPin className="h-6 w-6 text-accent" />,
          onPick: () => {
            onSelectPlace(pKey)
            if (pt) onPanTo(pt)
          }
        }
      })

      return [...toolCards, ...regionCards, ...placeCards]
    }

    if (cat === 'spawners') {
      return monsters.slice(0, 80).map((m) => ({
        id: `spw-${m.id}`,
        label: m.name,
        badge: m.facts?.cr !== undefined ? `CR ${String(m.facts.cr)}` : undefined,
        description: `Place a live ${m.name} spawner on this World Atlas. Click map to drop.`,
        active: activeTool === 'spawner' && quickMonster?.id === m.id,
        art: (
          <div className="flex h-11 w-11 items-center justify-center border border-alert/35 bg-alert/10 text-alert">
            <Skull className="h-5 w-5" />
          </div>
        ),
        onPick: () => {
          onPickMonster({ id: m.id, name: m.name })
          onSelectTool('spawner')
        }
      }))
    }

    return [
      {
        id: 'trig-add',
        label: 'Place Trigger',
        badge: 'ZONE',
        description: 'Click anywhere on the World Atlas to drop a Storyboard trigger zone (portal, trap, shop, check, or linked Storyboard).',
        active: activeTool === 'trigger',
        art: <Zap className="h-7 w-7 text-accent" />,
        onPick: () => onSelectTool('trigger')
      },
      {
        id: 'trig-link',
        label: 'Wire Link',
        badge: 'LINK',
        description: 'Connect a prop or trigger source directly to a target prop or trigger.',
        active: activeTool === 'link',
        art: <Cable className="h-7 w-7 text-tint-cyan" />,
        onPick: () => onSelectTool('link')
      }
    ]
  }, [
    cat,
    templateNpcs,
    monsters,
    libraryObjects,
    regions,
    places,
    regionSeeds,
    terrainMask,
    use.spawns,
    use.shapes,
    count,
    disposition,
    activeTool,
    stampBrush,
    quickProp,
    quickMonster,
    showVoronoi,
    selectedRegion,
    selectedPlace
  ])

  const controls =
    cat === 'npcs' ? (
      <div className="flex items-center gap-2">
        <CountStepper value={count} min={1} max={12} small onChange={setCount} />
        <Segmented value={disposition} onChange={setDisposition} options={DISPOSITION_OPTS} />
      </div>
    ) : cat === 'props' && quickProp ? (
      <span className="font-ui text-[11px] text-accent">
        Placing <strong>{quickProp.name}</strong> · Click map · Right-click cancels
      </span>
    ) : cat === 'spawners' && quickMonster ? (
      <span className="font-ui text-[11px] text-alert">
        Placing <strong>{quickMonster.name}</strong> spawner · Click map · Right-click cancels
      </span>
    ) : undefined

  return (
    <BuildPaletteDock
      storageKey="worldAtlasBuildCatalogHeight"
      title="Atlas Catalog"
      categories={categories}
      activeCategory={cat}
      onSelectCategory={(id) => setCat(id as AtlasPaletteCat)}
      items={items}
      controls={controls}
    />
  )
}
