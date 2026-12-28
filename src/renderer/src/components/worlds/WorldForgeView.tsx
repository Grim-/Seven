import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Check, Compass, ImagePlus, Map as MapIcon, Sparkles, Swords } from 'lucide-react'
import { mapRecipeRegistry, type MapRecipeDef } from '@shared/extensions/mapGen/recipes'
import '@shared/mapGen'
import type { MapMeta } from '@shared/maps'
import type { WorldMeta } from '@shared/world'
import { cn } from '../../lib/cn'
import { useEscapeLayer } from '../../lib/escape'
import { errorText } from '../../lib/format'
import { engine } from '../../lib/ipc'
import { useExtensions } from '../../lib/useExtensions'
import { useLive } from '../../lib/useLive'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { graphNeedsHost, graphTakes } from '@shared/graphTypes'
import { ensureMapGraphStoreLoaded, useMapGraphStore } from '../../store/mapGraphs'
import { noteFailure } from '../../store/problems'
import { toast } from '../../store/toasts'
import { openArtMenu } from '../play/stageVisuals'
import { MapRecipeThumb } from '../maps/generator/RecipeGallery'
import { MapThumb } from '../maps/MapSurfaces'
import { AssetMedia } from '../pictures/AssetMedia'
import { Button, Input, SearchBox, Segmented, Textarea, ToggleChips } from '../ui'

const VIBE_OPTIONS = [
  'Dark Fantasy',
  'High Fantasy',
  'Cyberpunk',
  'Sci-Fi',
  'Horror',
  'Cozy',
  'Mythic',
  'Post-Apocalyptic',
  'Steampunk',
  'Noir',
  'Sandbox'
].map((v) => ({ value: v, label: v }))

const CELL = 32

type MapSourceTab = 'yours' | 'recipes' | 'presets' | 'blank'
type PickedMap =
  | { kind: 'existing'; mapId: string; name: string }
  | { kind: 'recipe'; recipeId: string; name: string }
  | null

interface Props {
  onBack: () => void
  onCreated: (world: WorldMeta) => void
}

/**
 * Full-viewport World Forge View — immersive studio page for creating a new World:
 * cover art (pick or generate), identity, atmosphere vibes, premise, rules,
 * and starting map selection from **your own Map Studio maps**, **Starter Map Recipes**, or **Start Blank**.
 */
export function WorldForgeView({ onBack, onCreated }: Props) {
  const userMaps =
    useLive<MapMeta[]>(
      () =>
        engine('maps.list').catch((err) => {
          noteFailure('worlds', 'Could not load Map Studio maps')(err)
          return []
        }),
      'maps.changed',
      []
    ) ?? []

  useEffect(ensureMapGraphStoreLoaded, [])
  const savedGraphs = useMapGraphStore((s) => s.graphs)
  const registeredRecipes = useExtensions(mapRecipeRegistry)
  const allRecipes = useMemo<MapRecipeDef[]>(() => {
    const isStandaloneGenerator = (r: MapRecipeDef) =>
      !graphNeedsHost(r.graph, mapNodeRegistry) && !graphTakes(r.graph, mapNodeRegistry)
    const custom: MapRecipeDef[] = savedGraphs
      .map((g) => ({
        id: g.id,
        name: g.name,
        category: 'Saved',
        description: g.description ?? 'Saved custom procedural map graph.',
        order: -10,
        graph: g
      }))
      .filter(isStandaloneGenerator)
    const builtins = [...registeredRecipes]
      .filter(isStandaloneGenerator)
      .sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.name.localeCompare(b.name))
    return [...custom, ...builtins]
  }, [savedGraphs, registeredRecipes])

  const [name, setName] = useState('')
  const [coverImage, setCoverImage] = useState('')
  const [vibes, setVibes] = useState<string[]>([])
  const [premise, setPremise] = useState('')
  const [rules, setRules] = useState('')
  const [mapTab, setMapTab] = useState<MapSourceTab>('yours')
  const [userTabInitialized, setUserTabInitialized] = useState(false)
  const [mapQuery, setMapQuery] = useState('')
  const [pickedMap, setPickedMap] = useState<PickedMap>(null)
  const [creating, setCreating] = useState(false)

  useEscapeLayer(true, () => {
    if (!creating) onBack()
  })

  // Default to "Your Maps" when the user has custom maps; otherwise show Starter Recipes.
  useEffect(() => {
    if (userTabInitialized) return
    if (userMaps.length > 0) {
      setMapTab('yours')
      setUserTabInitialized(true)
    } else if (allRecipes.length > 0) {
      setMapTab('recipes')
    }
  }, [userMaps.length, allRecipes.length, userTabInitialized])

  const q = mapQuery.trim().toLowerCase()

  const filteredMaps = useMemo(
    () => (q ? userMaps.filter((m) => m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)) : userMaps),
    [userMaps, q]
  )

  const filteredRecipes = useMemo(
    () =>
      q
        ? allRecipes.filter(
            (r) =>
              r.name.toLowerCase().includes(q) ||
              r.category.toLowerCase().includes(q) ||
              (r.description ?? '').toLowerCase().includes(q)
          )
        : allRecipes,
    [allRecipes, q]
  )

  const handleCreate = async () => {
    const cleanName = name.trim()
    if (!cleanName || creating) return
    setCreating(true)
    try {
      const created = await engine('worlds.create', { name: cleanName })
      if (vibes.length > 0) {
        await engine('worlds.setTags', { id: created.id, tags: vibes }).catch(
          noteFailure('worlds', 'Could not save world tags')
        )
      }

      let startingMapId: string | null = null
      if (pickedMap?.kind === 'existing') {
        startingMapId = await engine('worlds.addMap', { id: created.id, template: pickedMap.mapId })
      } else if (pickedMap?.kind === 'recipe') {
        const chosenRecipe = allRecipes.find((r) => r.id === pickedMap.recipeId)
        if (chosenRecipe) {
          const { width: w, height: h } = chosenRecipe.graph
          const map = await engine('maps.create', {
            name: `${cleanName} — ${chosenRecipe.name}`,
            init: {
              tile: { w: CELL, h: CELL }
            }
          })
          await engine('mapGraphs.applyToMap', {
            graphId: chosenRecipe.id,
            target: { kind: 'blueprint', map: map.id },
            width: w,
            height: h
          })
          startingMapId = await engine('worlds.addMap', { id: created.id, template: map.id })
        }
      }

      if (premise.trim() || rules.trim() || coverImage || vibes.length > 0 || startingMapId) {
        await engine('worlds.setLaunch', {
          id: created.id,
          launch: {
            premise: premise.trim(),
            setting: rules.trim(),
            tone: vibes.join(', '),
            ...(coverImage ? { coverImage } : {}),
            ...(startingMapId ? { startingMap: startingMapId } : {})
          }
        }).catch(noteFailure('worlds', 'Could not save world launch settings'))
      }

      toast.success('World Forged', `"${created.name}" is ready in World Studio.`)
      onCreated(created)
    } catch (err) {
      toast.error('Could not create world', errorText(err))
      setCreating(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg font-ui text-ink">
      {/* Top Studio Header Bar */}
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-line/60 tone-sidebar-90 px-6 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            size="sm"
            variant="ghost"
            icon={<ArrowLeft className="h-3.5 w-3.5" />}
            disabled={creating}
            onClick={onBack}
          >
            Worlds
          </Button>
          <span className="h-4 w-px bg-line/60" aria-hidden />
          <div className="flex min-w-0 flex-col">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-accent" />
              <h1 className="truncate font-display text-[17px] font-bold text-ink">Forge a New World</h1>
            </div>
            <span className="truncate text-[11px] text-dim">
              Set its identity, pick cover art, and attach one of your Map Studio maps or a starter generator recipe.
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {pickedMap && (
            <span className="hidden items-center gap-1.5 border border-ok/45 bg-ok/10 px-2.5 py-1 font-label text-[10px] font-bold caps-8 text-ok md:inline-flex">
              <MapIcon className="h-3 w-3" />
              {pickedMap.name}
            </span>
          )}
          <Button variant="ghost" disabled={creating} onClick={onBack}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!name.trim() || creating}
            icon={<Sparkles className="h-3.5 w-3.5" />}
            onClick={() => void handleCreate()}
          >
            {creating ? 'Forging World…' : 'Create World'}
          </Button>
        </div>
      </header>

      {/* Full-Viewport Two-Column Studio Body */}
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[minmax(360px,0.95fr)_minmax(420px,1.25fr)]">
        {/* Left Column: World Identity, Cover Art, Tone & Rules */}
        <section className="flex min-h-0 flex-col gap-5 overflow-y-auto border-b border-line/50 p-6 lg:border-b-0 lg:border-r">
          {/* Illustrated Cover Art Banner */}
          <button
            type="button"
            onClick={(e) =>
              openArtMenu(e, {
                title: 'World Cover Art',
                prompt: [name.trim() || 'Fantasy world vista', vibes.join(', '), premise.trim()]
                  .filter(Boolean)
                  .join('. '),
                currentImage: coverImage || null,
                onPicked: (next) => setCoverImage(next ?? '')
              })
            }
            className="group relative flex h-56 w-full shrink-0 flex-col items-center justify-center overflow-hidden border border-line/60 tone-well-70 text-center transition-colors hover:border-accent cursor-pointer"
          >
            {coverImage ? (
              <>
                <AssetMedia id={coverImage} className="h-full w-full object-cover" />
                <div className="absolute inset-0 flex items-end justify-end bg-gradient-to-t from-bg/75 via-transparent to-transparent p-3 opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="border border-accent/60 tone-panel-90 px-2.5 py-1 font-label text-[10px] font-bold caps-8 text-accent">
                    Change Cover Art
                  </span>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 px-6">
                <div className="flex h-12 w-12 items-center justify-center border border-accent/50 bg-accent/12 text-accent">
                  <ImagePlus className="h-5 w-5" />
                </div>
                <span className="font-display text-[14px] font-bold text-ink">Add or Generate World Cover Art</span>
                <span className="max-w-sm text-[11.5px] text-dim">
                  Click to pick an image or generate an illustrated vista for World Studio and the Play launcher
                </span>
              </div>
            )}
          </button>

          <div className="flex flex-col gap-1.5">
            <label className="font-label text-[10px] font-bold caps-12 text-accent-soft">World Name</label>
            <Input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && name.trim() && !creating) void handleCreate()
              }}
              placeholder="e.g. The Sunken Spire, Neon Kowloon, Ashen Reach…"
              className="h-10 text-[15px] font-semibold"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="font-label text-[10px] font-bold caps-12 text-dim">Genre &amp; Atmosphere</label>
            <ToggleChips options={VIBE_OPTIONS} value={vibes} onChange={setVibes} />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="font-label text-[10px] font-bold caps-12 text-dim">
              Premise &amp; Opening Hook (Optional)
            </label>
            <Textarea
              value={premise}
              onChange={(e) => setPremise(e.target.value)}
              rows={3}
              placeholder="What defines this world? Who holds power, what feels strange or dangerous, and where do stories begin?"
              className="text-[12.5px]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="font-label text-[10px] font-bold caps-12 text-dim">
              Tone &amp; World Rules for Agents (Optional)
            </label>
            <Textarea
              value={rules}
              onChange={(e) => setRules(e.target.value)}
              rows={4}
              placeholder="House rules, magic/tech constraints, or storytelling notes shared with Play DM agents…"
              className="text-[12.5px]"
            />
          </div>
        </section>

        {/* Right Column: Starting Map Picker (Your Maps + Starter Recipes + Blank) */}
        <section className="flex min-h-0 flex-col overflow-hidden tone-panel-30">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line/50 tone-panel-60 px-6 py-3.5">
            <div className="flex items-center gap-2">
              <MapIcon className="h-4 w-4 text-ok" />
              <span className="font-label text-[11px] font-bold caps-10 text-ink">Starting Map</span>
              {pickedMap && (
                <button
                  type="button"
                  onClick={() => setPickedMap(null)}
                  className="ml-1 text-[11px] text-dim underline-offset-2 hover:text-ink hover:underline cursor-pointer"
                >
                  Clear ({pickedMap.name})
                </button>
              )}
            </div>

            <Segmented<MapSourceTab>
              value={mapTab}
              onChange={(next) => {
                setUserTabInitialized(true)
                setMapTab(next)
                if (next === 'blank') setPickedMap(null)
              }}
              options={[
                { value: 'yours', label: `Your Maps (${userMaps.length})` },
                { value: 'recipes', label: `Map Recipes (${allRecipes.length})` },
                { value: 'presets', label: 'World Presets (1)' },
                { value: 'blank', label: 'Start Blank' }
              ]}
            />
          </div>

          {mapTab !== 'blank' && mapTab !== 'presets' && (
            <div className="shrink-0 border-b border-line/40 px-6 py-2.5">
              <SearchBox
                value={mapQuery}
                onChange={setMapQuery}
                placeholder={
                  mapTab === 'yours'
                    ? 'Search your Map Studio maps…'
                    : 'Search starter map recipes by name or biome…'
                }
              />
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            {mapTab === 'yours' &&
              (filteredMaps.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 border border-dashed border-line/60 tone-well-50 px-6 py-14 text-center">
                  <MapIcon className="h-8 w-8 text-dim/50" />
                  <div className="flex flex-col gap-1">
                    <span className="font-display text-[14px] font-bold text-ink">
                      {userMaps.length === 0 ? 'No Map Studio Maps Yet' : 'No Maps Match Your Search'}
                    </span>
                    <span className="max-w-md text-[12px] text-dim">
                      {userMaps.length === 0
                        ? 'Create a map in Map Studio first, or switch to Starter Recipes to generate a fresh map right now.'
                        : 'Try clearing your filter or pick a Starter Recipe.'}
                    </span>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => setMapTab('recipes')}>
                    Browse Starter Recipes
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredMaps.map((m) => {
                    const active = pickedMap?.kind === 'existing' && pickedMap.mapId === m.id
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          setPickedMap(active ? null : { kind: 'existing', mapId: m.id, name: m.name })
                        }
                        className={cn(
                          'group relative flex flex-col overflow-hidden border text-left transition-all cursor-pointer',
                          active
                            ? 'border-ok bg-ok/12 ring-1 ring-ok/50'
                            : 'border-line/55 tone-well-70 hover:border-accent/70'
                        )}
                      >
                        <div className="relative h-32 w-full overflow-hidden border-b border-line/40 tone-panel-90">
                          <MapThumb id={m.id} />
                          {active && (
                            <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center bg-ok text-on-accent shadow">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </div>
                        <div className="flex flex-col gap-0.5 px-3 py-2">
                          <span className="truncate font-display text-[12.5px] font-bold text-ink">{m.name}</span>
                          <span className="font-data text-[10px] text-dim">
                            Map Studio
                          </span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              ))}

            {mapTab === 'recipes' && (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                {filteredRecipes.map((r) => {
                  const active = pickedMap?.kind === 'recipe' && pickedMap.recipeId === r.id
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() =>
                        setPickedMap(active ? null : { kind: 'recipe', recipeId: r.id, name: r.name })
                      }
                      className={cn(
                        'group relative flex flex-col overflow-hidden border text-left transition-all cursor-pointer',
                        active
                          ? 'border-accent bg-accent/14 ring-1 ring-accent/50'
                          : 'border-line/55 tone-well-70 hover:border-accent/70'
                      )}
                    >
                      <div className="relative h-28 w-full overflow-hidden border-b border-line/40">
                        <MapRecipeThumb recipe={r} className="h-full w-full" />
                        {active && (
                          <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center bg-accent text-on-accent shadow">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col gap-0.5 px-3 py-2">
                        <span className="truncate font-display text-[12.5px] font-bold text-ink">{r.name}</span>
                        <span className="font-data text-[9.5px] uppercase text-faint">{r.category}</span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}

            {mapTab === 'presets' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col justify-between gap-4 border border-accent/45 tone-well-70 p-4">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-display text-[15px] font-bold text-ink">
                        <Swords className="h-4 w-4 text-accent" />
                        The Crucible Spire
                      </span>
                      <span className="border border-accent/40 bg-accent/10 px-1.5 py-0.5 font-label text-[9.5px] font-bold uppercase text-accent">
                        100 Floors
                      </span>
                    </div>
                    <p className="text-[12px] leading-relaxed text-dim">
                      Complete Battle Tower &amp; Tournament World built from reusable Map, Logic Board, and Storyboard
                      recipes: Sanctuary Hall hub (Rest Hearthfire, Quartermaster Armory, Ascension Gate), 4 procedural
                      Battle Arenas with reactive spectators, and an editable Floor Loop Logic Board.
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    disabled={creating}
                    icon={<Swords className="h-3.5 w-3.5" />}
                    onClick={async () => {
                      setCreating(true)
                      try {
                        const world = await engine('worlds.createPreset', {
                          preset: 'crucible_spire',
                          name: name.trim() || undefined
                        })
                        toast.success(`Created "${world.name}"`)
                        onCreated(world)
                      } catch (err) {
                        noteFailure('worlds', 'Could not create Crucible Spire world')(err)
                        toast.error('Could not create Crucible Spire world', errorText(err))
                        setCreating(false)
                      }
                    }}
                  >
                    {creating ? 'Creating World…' : 'Create Crucible Spire World'}
                  </Button>
                </div>
              </div>
            )}

            {mapTab === 'blank' && (
              <div className="flex flex-col items-center justify-center gap-3 border border-ok/45 bg-ok/8 px-6 py-16 text-center">
                <Compass className="h-10 w-10 text-ok" />
                <div className="flex flex-col gap-1">
                  <span className="font-display text-[16px] font-bold text-ink">Start With a Blank World</span>
                  <span className="max-w-md text-[12.5px] text-dim">
                    Your world will open immediately in World Studio with no starting map attached. You can link any Map
                    Studio map or generate one whenever you are ready.
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
