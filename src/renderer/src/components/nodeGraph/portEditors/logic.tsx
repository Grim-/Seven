import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { ZONE_MOOD_PRESETS } from '@shared/game/components/zone/ZoneAtmosphere'
import { BUILTIN_WEATHER_DEFS } from '@shared/game/weather'
import { mapGraphLibrary } from '@shared/mapGen/nodes/library'
import { ensureMapGraphStoreLoaded } from '../../../store/mapGraphs'
import { ensureVfxPrefabStoreLoaded, useVfxPrefabStore } from '../../../store/vfxPrefabs'
import { activeUse, writeMapRef } from '@shared/mapGen/mapRef'
import type { MapMeta } from '@shared/maps'
import { engine } from '../../../lib/ipc'
import { useLive } from '../../../lib/useLive'
import { BrowsePick, InlineEdit, ScrubNumber } from '../../ui'
import { registerPortEditor, shownValue, type PortEditorProps } from './registry'

const WEATHER_OPTIONS = BUILTIN_WEATHER_DEFS.map((w) => ({
  value: w.id,
  label: w.label,
  group: 'Weather',
  note: w.description
}))

const MOOD_OPTIONS = ZONE_MOOD_PRESETS.map((m) => ({
  value: m,
  label: m === 'none' ? 'None (Use Weather Default)' : m.charAt(0).toUpperCase() + m.slice(1),
  group: 'Mood Light'
}))

const FALLBACK_DAMAGE_TYPES = [
  { value: 'physical', label: 'Physical', group: 'Damage' },
  { value: 'piercing', label: 'Piercing', group: 'Damage' },
  { value: 'slashing', label: 'Slashing', group: 'Damage' },
  { value: 'bludgeoning', label: 'Bludgeoning', group: 'Damage' },
  { value: 'fire', label: 'Fire', group: 'Damage' },
  { value: 'cold', label: 'Cold', group: 'Damage' },
  { value: 'lightning', label: 'Lightning', group: 'Damage' },
  { value: 'poison', label: 'Poison', group: 'Damage' },
  { value: 'necrotic', label: 'Necrotic', group: 'Damage' },
  { value: 'radiant', label: 'Radiant', group: 'Damage' },
  { value: 'force', label: 'Force', group: 'Damage' },
  { value: 'psychic', label: 'Psychic', group: 'Damage' }
]

const strOf = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback)

function TextPortEditor({ spec, value, onChange }: PortEditorProps) {
  const shown = shownValue(spec)
  const fallback = shown?.kind === 'string' ? shown.value : shown?.kind === 'ref' ? shown.id : ''
  const current = strOf(value, fallback)
  if (spec.choices?.length) {
    return (
      <div className="w-36">
        <BrowsePick
          value={current}
          options={spec.choices.map((c) => ({ value: c.value, label: c.label, group: spec.label }))}
          placeholder={spec.label}
          onChange={(next) => onChange(next ?? '')}
        />
      </div>
    )
  }
  return (
    <div className="w-32">
      <InlineEdit
        value={current}
        placeholder={spec.hint ?? spec.label}
        onSave={(next) => onChange(next)}
        className="h-6 border border-line/50 tone-well-60 px-1.5 text-[11px]"
      />
    </div>
  )
}

function MoodPortEditor({ spec, value, onChange }: PortEditorProps) {
  const shown = shownValue(spec)
  const fallback = shown?.kind === 'ref' ? shown.id : shown?.kind === 'string' ? shown.value : 'none'
  const current = strOf(value, fallback) || 'none'
  return (
    <div className="w-36">
      <BrowsePick
        value={current}
        options={MOOD_OPTIONS}
        placeholder={spec.label}
        searchable
        onChange={(next) => onChange(next ?? 'none')}
      />
    </div>
  )
}

function VfxPrefabPortEditor({ spec, value, onChange }: PortEditorProps) {
  useEffect(ensureVfxPrefabStoreLoaded, [])
  const prefabs = useVfxPrefabStore((s) => s.prefabs)
  const options = useMemo(
    () => prefabs.map((p) => ({ value: p.id, label: p.name, group: p.category || 'VFX' })),
    [prefabs]
  )
  return (
    <div className="w-36">
      <BrowsePick
        value={strOf(value) || null}
        options={options}
        placeholder={spec.label}
        searchable
        onChange={(next) => onChange(next ?? '')}
      />
    </div>
  )
}

function DamagePortEditor({ spec, value, onChange }: PortEditorProps) {
  const shown = shownValue(spec)
  const defAmount = shown?.kind === 'damage' ? shown.amount : 10
  const defType = shown?.kind === 'damage' ? shown.damageType : 'physical'
  const obj = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
  const amount = typeof obj?.amount === 'number' && Number.isFinite(obj.amount) ? obj.amount : typeof value === 'number' ? value : defAmount
  const damageType = typeof obj?.damageType === 'string' && obj.damageType ? obj.damageType : defType

  return (
    <div className="flex items-center gap-1">
      <ScrubNumber
        min={0}
        max={9999}
        step={1}
        commitOnRelease
        value={amount}
        defaultValue={defAmount}
        onChange={(next) => onChange({ amount: next, damageType })}
        className="h-6 w-16"
      />
      <div className="w-24">
        <BrowsePick
          value={damageType}
          options={FALLBACK_DAMAGE_TYPES}
          placeholder="Type"
          searchable
          onChange={(next) => onChange({ amount, damageType: next ?? 'physical' })}
        />
      </div>
    </div>
  )
}

function makeCatalogRefEditor(kind: string, groupLabel: string, fallbackOptions?: { value: string; label: string; group: string }[]) {
  return function CatalogRefPortEditor({ spec, value, onChange }: PortEditorProps) {
    const entries =
      useLive(
        () => engine('library.find', { query: '', kind, limit: 200 }).catch(() => []),
        [],
        [kind]
      ) ?? []
    const options = useMemo(() => {
      const fromLib = entries.map((e) => ({
        value: e.id,
        label: e.title || e.id,
        group: groupLabel
      }))
      if (fromLib.length > 0) return fromLib
      return fallbackOptions ?? []
    }, [entries])
    return (
      <div className="w-36">
        <BrowsePick
          value={strOf(value) || null}
          options={options}
          placeholder={spec.label}
          searchable
          onChange={(next) => onChange(next ?? '')}
        />
      </div>
    )
  }
}

function WeatherPortEditor({ spec, value, onChange }: PortEditorProps) {
  return (
    <div className="w-32">
      <BrowsePick
        value={strOf(value) || null}
        options={WEATHER_OPTIONS}
        placeholder={spec.label}
        searchable
        onChange={(next) => onChange(next ?? '')}
      />
    </div>
  )
}

async function loadMapRefOptions() {
  const [blueprints, worlds] = await Promise.all([
    engine('maps.list').catch(() => [] as MapMeta[]),
    engine('worlds.list').catch(() => [])
  ])
  const perWorld = await Promise.all(
    worlds.map(async (w) => ({ world: w, uses: await engine('worlds.maps', { id: w.id }).catch(() => []) }))
  )
  return [
    { value: '@active', label: 'Active Map (Current)', group: 'Runtime' },
    ...blueprints.map((m) => ({ value: writeMapRef({ kind: 'blueprint', map: m.id }), label: m.name, group: 'Blueprints' })),
    ...perWorld.flatMap(({ world, uses }) => [
      {
        value: writeMapRef({ kind: 'active', world: world.id }),
        label: `Active Map (${world.name})`,
        group: world.name,
        note: activeUse(world, uses)?.instance.name
      },
      ...uses.map((u) => ({
        value: writeMapRef({ kind: 'world', world: world.id, map: u.map }),
        label: u.instance.name,
        group: world.name
      }))
    ])
  ]
}

function MapRefPortEditor({ spec, value, onChange }: PortEditorProps) {
  const options = useLive(loadMapRefOptions, 'maps.changed') ?? []
  return (
    <div className="w-36">
      <BrowsePick
        value={strOf(value) || null}
        options={options}
        placeholder={spec.label}
        searchable
        onChange={(next) => onChange(next ?? '')}
      />
    </div>
  )
}

const listGraphs = () => mapGraphLibrary.list()
const subscribeGraphs = (fn: () => void) => mapGraphLibrary.subscribe(fn)

function MapGraphPortEditor({ spec, value, onChange }: PortEditorProps) {
  useEffect(ensureMapGraphStoreLoaded, [])
  const entries = useSyncExternalStore(subscribeGraphs, listGraphs)
  const options = useMemo(() => {
    const isMutation = (e: (typeof entries)[number]) =>
      e.group === 'Mutations' || e.graph.nodes.some((n) => n.kind === 'get_map')
    return [...entries]
      .sort((a, b) => Number(isMutation(b)) - Number(isMutation(a)) || a.label.localeCompare(b.label))
      .map((e) => ({
        value: e.id,
        label: isMutation(e) ? e.label : `${e.label} (Replaces Terrain)`,
        group: isMutation(e) ? 'In-Place Mutations' : e.group ?? 'Generators (Replaces Terrain)',
        note: e.description
      }))
  }, [entries])
  return (
    <div className="w-36">
      <BrowsePick
        value={strOf(value) || null}
        options={options}
        placeholder={spec.label}
        searchable
        onChange={(next) => onChange(next ?? '')}
      />
    </div>
  )
}

function WorldPortEditor({ spec, value, onChange }: PortEditorProps) {
  const worlds = useLive(() => engine('worlds.list').catch(() => []), 'worlds.changed') ?? []
  const options = useMemo(
    () => worlds.map((w) => ({ value: w.id, label: w.name, group: 'Worlds' })),
    [worlds]
  )
  return (
    <div className="w-36">
      <BrowsePick
        value={strOf(value) || null}
        options={options}
        placeholder={spec.label}
        searchable
        onChange={(next) => onChange(next ?? '')}
      />
    </div>
  )
}

function StoryboardRefPortEditor({ spec, value, onChange }: PortEditorProps) {
  const boards = useLive(() => engine('storyboards.list', { world: '' }).catch(() => []), 'storyboards.changed') ?? []
  const options = useMemo(
    () => boards.map((b) => ({ value: b.id, label: b.title || b.id, group: 'Boards' })),
    [boards]
  )
  return (
    <div className="w-36">
      <BrowsePick
        value={strOf(value) || null}
        options={options}
        placeholder={spec.label}
        searchable
        onChange={(next) => onChange(next ?? '')}
      />
    </div>
  )
}

registerPortEditor({ id: 'text', component: TextPortEditor })
registerPortEditor({ id: 'damage', component: DamagePortEditor })
registerPortEditor({ id: 'damageType', component: makeCatalogRefEditor('damage_type', 'Damage Types', FALLBACK_DAMAGE_TYPES) })
registerPortEditor({ id: 'item', component: makeCatalogRefEditor('item_template', 'Items') })
registerPortEditor({ id: 'buff', component: makeCatalogRefEditor('buff_template', 'Buffs') })
registerPortEditor({ id: 'creature', component: makeCatalogRefEditor('creature_template', 'Creatures') })
registerPortEditor({ id: 'lootTable', component: makeCatalogRefEditor('loot_table', 'Loot Tables') })
registerPortEditor({ id: 'faction', component: makeCatalogRefEditor('faction', 'Factions') })
registerPortEditor({ id: 'place', component: TextPortEditor })
registerPortEditor({ id: 'region', component: TextPortEditor })
registerPortEditor({ id: 'weather', component: WeatherPortEditor })
registerPortEditor({ id: 'mood', component: MoodPortEditor })
registerPortEditor({ id: 'mapRef', component: MapRefPortEditor })
registerPortEditor({ id: 'mapGraph', component: MapGraphPortEditor })
registerPortEditor({ id: 'world', component: WorldPortEditor })
registerPortEditor({ id: 'storyboardRef', component: StoryboardRefPortEditor })
registerPortEditor({ id: 'vfxPrefab', component: VfxPrefabPortEditor })
