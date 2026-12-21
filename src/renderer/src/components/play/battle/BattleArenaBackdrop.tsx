import { useEffect, useState } from 'react'
import { evaluateGraph, MAP_GRAPH_KIND } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { mapRecipeRegistry } from '@shared/extensions/mapGen/recipes'
import { mapGraphResult } from '@shared/mapGen/nodes/result'
import '@shared/mapGen'
import type { BattleArenaConfig } from '@shared/game/state/battle'
import { useExtensions } from '../../../lib/useExtensions'
import { ensureMapGraphStoreLoaded, useMapGraphStore } from '../../../store/mapGraphs'
import { noteFailure } from '../../../store/problems'
import { renderValueToCanvas } from '../../maps/generator/renderSignalToCanvas'

const ARENA_CACHE_MAX = 32
const arenaImageCache = new Map<string, string>()

function cacheArenaUrl(key: string, url: string): void {
  if (arenaImageCache.size >= ARENA_CACHE_MAX) {
    const oldest = arenaImageCache.keys().next().value
    if (oldest !== undefined) arenaImageCache.delete(oldest)
  }
  arenaImageCache.set(key, url)
}

/**
 * Deterministically materializes a `.maprecipe` (or saved Map Graph) for `battle.arena`
 * into a cached offscreen canvas image rendered underneath the battle combatants.
 * Generates once per `recipeId:seed` pair — zero per-turn or per-frame recomputation.
 */
export function BattleArenaBackdrop({ arena }: { arena: BattleArenaConfig }) {
  useEffect(ensureMapGraphStoreLoaded, [])
  const registeredRecipes = useExtensions(mapRecipeRegistry)
  const savedGraphs = useMapGraphStore((s) => s.graphs)
  const cacheKey = `${arena.recipeId}:${arena.seed}`

  const [imageUrl, setImageUrl] = useState<string | null>(() => arenaImageCache.get(cacheKey) ?? null)

  useEffect(() => {
    const cached = arenaImageCache.get(cacheKey)
    if (cached) {
      setImageUrl(cached)
      return
    }
    const recipeGraph =
      savedGraphs.find((g) => g.id === arena.recipeId) ??
      registeredRecipes.find((r) => r.id === arena.recipeId)?.graph ??
      null
    if (!recipeGraph) return

    let cancelled = false
    void evaluateGraph(
      recipeGraph,
      mapNodeRegistry,
      MAP_GRAPH_KIND,
      { width: 36, height: 22, seed: arena.seed, maxSide: 36 }
    )
      .then((run) => {
        if (cancelled) return
        const out = mapGraphResult(recipeGraph, run)
        if (!out) return
        const canvas = document.createElement('canvas')
        renderValueToCanvas(canvas, { kind: 'map', map: out.map }, null, 576)
        const url = canvas.width > 0 && canvas.height > 0 ? canvas.toDataURL('image/png') : null
        canvas.width = 0
        canvas.height = 0
        if (url) {
          cacheArenaUrl(cacheKey, url)
          setImageUrl(url)
        }
      })
      .catch(noteFailure('play', `Could not generate battle arena "${arena.recipeId}"`))

    return () => {
      cancelled = true
    }
  }, [cacheKey, arena.recipeId, arena.seed, registeredRecipes, savedGraphs])

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={arena.title ?? 'Battle Arena'}
          draggable={false}
          className="h-full w-full object-cover opacity-70 [image-rendering:pixelated]"
        />
      ) : (
        <div className="h-full w-full bg-well/60" />
      )}
      {/* Atmospheric vignette framing the central combat pit */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_28%,color-mix(in_srgb,var(--color-bg)_78%,transparent)_100%)]" />
      <div className="absolute inset-0 bg-gradient-to-b from-bg/55 via-transparent to-bg/85" />
    </div>
  )
}
