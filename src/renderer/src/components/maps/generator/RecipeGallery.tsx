import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Map as MapIcon, Trash2, Wand2 } from 'lucide-react'
import { evaluateGraph, graphNeedsHost, graphTakes, MAP_GRAPH_KIND, seedNumber } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { mapGraphResult } from '@shared/mapGen/nodes/result'
import type { MapGenRecipe } from '@shared/mapGen/recipeParts'
import { cn } from '../../../lib/cn'
import { noteFailure } from '../../../store/problems'
import { openMenu, SearchBox, Segmented, ToggleChips, type MenuItem } from '../../ui'
import { renderValueToCanvas } from './renderSignalToCanvas'
import { MAP_GRAPH_KINDS, recipeUseOf } from './recipeUse'
import { RecipeUseMark } from './RecipeUseMark'

/** Cached 48×48 preview data URLs per recipe ID (tiny ~2 KB PNGs, zero Float32Arrays retained). */
const thumbCache = new Map<string, string>()
const inflight = new Map<string, Promise<string | null>>()
const queue: (() => void)[] = []
let running = false

function drainQueue(): void {
  if (running || !queue.length) return
  running = true
  const next = queue.shift()!
  next()
}

function renderRecipeThumb(recipe: MapGenRecipe): Promise<string | null> {
  const key = `${recipe.id}:${recipe.graph.updatedAt ?? 0}`
  const hit = thumbCache.get(key)
  if (hit) return Promise.resolve(hit)
  const existing = inflight.get(key)
  if (existing) return existing

  const promise = new Promise<string | null>((resolve) => {
    queue.push(() => {
      if (graphNeedsHost(recipe.graph, mapNodeRegistry) || graphTakes(recipe.graph, mapNodeRegistry)) {
        running = false
        drainQueue()
        resolve(null)
        return
      }
      void evaluateGraph(
        recipe.graph,
        mapNodeRegistry,
        MAP_GRAPH_KIND,
        { width: 48, height: 48, seed: seedNumber(recipe.graph.seed), maxSide: 48 }
      )
        .then((run) => {
          const out = mapGraphResult(recipe.graph, run)
          if (!out) return null
          const canvas = document.createElement('canvas')
          renderValueToCanvas(canvas, { kind: 'map', map: out.map }, null, 96)
          const url = canvas.width > 0 && canvas.height > 0 ? canvas.toDataURL('image/png') : null
          canvas.width = 0
          canvas.height = 0
          if (url) thumbCache.set(key, url)
          return url
        })
        .catch(noteFailure('maps', `Could not draw the "${recipe.name}" recipe's picture`, () => null))
        .finally(() => {
          inflight.delete(key)
          running = false
          window.setTimeout(drainQueue, 12)
        })
        .then(resolve)
    })
    drainQueue()
  })

  inflight.set(key, promise)
  return promise
}

/** Reusable lazy-rendered, cached `.maprecipe` preview thumbnail shared by `RecipeGallery` and `MapHome`. */
export function MapRecipeThumb({
  recipe,
  className
}: {
  recipe: MapGenRecipe
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const key = `${recipe.id}:${recipe.graph.updatedAt ?? 0}`
  const [thumb, setThumb] = useState<string | null>(() => thumbCache.get(key) ?? null)

  useEffect(() => {
    const hit = thumbCache.get(key)
    if (hit) {
      setThumb(hit)
      return
    }
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      void renderRecipeThumb(recipe).then((u) => {
        if (u) setThumb(u)
      })
      return
    }
    let cancelled = false
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        io.disconnect()
        void renderRecipeThumb(recipe).then((u) => {
          if (!cancelled && u) setThumb(u)
        })
      },
      { rootMargin: '120px' }
    )
    io.observe(el)
    return () => {
      cancelled = true
      io.disconnect()
    }
  }, [key, recipe])

  const use = recipeUseOf(recipe.graph)
  const meta = MAP_GRAPH_KINDS[use]

  return (
    <div ref={ref} className={cn('relative overflow-hidden bg-bg', className)}>
      <div className={cn('pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5', meta.dot)} aria-hidden />
      {thumb ? (
        <img src={thumb} alt={recipe.name} draggable={false} className="h-full w-full object-cover [image-rendering:pixelated]" />
      ) : use === 'change' ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-tint-cyan/5 px-3 text-center">
          <Wand2 className="h-5 w-5 text-tint-cyan/80" />
          <span className="font-label text-[9px] font-semibold caps-8 text-tint-cyan">Modifies Existing Map</span>
        </div>
      ) : (
        <div className="flex h-full w-full items-center justify-center text-faint">
          <MapIcon className="h-5 w-5 opacity-45" />
        </div>
      )}
      <RecipeUseMark graph={recipe.graph} />
    </div>
  )
}

function RecipeCard({
  recipe,
  active,
  onPick,
  onCopyDsl,
  onDelete
}: {
  recipe: MapGenRecipe
  active: boolean
  onPick: (id: string) => void
  onCopyDsl: (recipe: MapGenRecipe) => void
  onDelete?: (id: string) => void
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const key = `${recipe.id}:${recipe.graph.updatedAt ?? 0}`
  const [thumb, setThumb] = useState<string | null>(() => thumbCache.get(key) ?? null)

  useEffect(() => {
    const hit = thumbCache.get(key)
    if (hit) {
      setThumb(hit)
      return
    }
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      void renderRecipeThumb(recipe).then((u) => {
        if (u) setThumb(u)
      })
      return
    }
    let cancelled = false
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        io.disconnect()
        void renderRecipeThumb(recipe).then((u) => {
          if (!cancelled && u) setThumb(u)
        })
      },
      { rootMargin: '120px' }
    )
    io.observe(el)
    return () => {
      cancelled = true
      io.disconnect()
    }
  }, [key, recipe])

  const menu = (): MenuItem[] => [
    { label: 'Load recipe', onSelect: () => onPick(recipe.id) },
    { label: 'Copy .maprecipe', icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => onCopyDsl(recipe) },
    ...(!recipe.builtin && onDelete
      ? [{ label: 'Delete saved recipe', icon: <Trash2 className="h-3.5 w-3.5" />, danger: true, onSelect: () => onDelete(recipe.id) }]
      : [])
  ]

  const use = recipeUseOf(recipe.graph)
  const meta = MAP_GRAPH_KINDS[use]

  return (
    <button
      ref={ref}
      type="button"
      onClick={() => onPick(recipe.id)}
      onContextMenu={(e) => openMenu(e, recipe.name, menu())}
      title={`${meta.label}: ${recipe.description}`}
      className={cn(
        'group flex flex-col overflow-hidden border border-l-2 text-left transition-colors cursor-pointer',
        meta.rail,
        active ? 'border-accent bg-accent/12' : 'border-line/45 tone-well-70 hover:border-line hover:tone-panel-80'
      )}
    >
      <div className="relative aspect-square w-full overflow-hidden border-b border-line/35 bg-bg">
        {thumb ? (
          <img src={thumb} alt={recipe.name} className="h-full w-full object-cover [image-rendering:pixelated]" />
        ) : use === 'change' ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-tint-cyan/5 px-2 text-center">
            <Wand2 className="h-5 w-5 text-tint-cyan/80" />
            <span className="font-label text-[8.5px] font-semibold caps-8 text-tint-cyan">Modifies Map</span>
          </div>
        ) : (
          <div className="flex h-full w-full items-center justify-center text-faint">
            <MapIcon className="h-5 w-5 opacity-45" />
          </div>
        )}
        <span className="absolute left-1 top-1 border border-line/40 tone-panel-85 px-1 py-0.5 font-label text-[8.5px] caps-8 text-dim">
          {recipe.category}
        </span>
        <RecipeUseMark graph={recipe.graph} />
      </div>
      <div className="flex items-center justify-between gap-1 px-1.5 py-1">
        <span className={cn('truncate font-ui text-[10.5px] font-medium', active ? 'text-accent' : 'text-ink')}>{recipe.name}</span>
      </div>
    </button>
  )
}

const USE_TABS = [
  { value: 'all', label: 'All' },
  { value: 'make', label: 'Generators' },
  { value: 'change', label: 'Mutators' }
] as const

export function RecipeGallery({
  recipes,
  activeId,
  onPick,
  onCopyDsl,
  onDelete
}: {
  recipes: readonly MapGenRecipe[]
  activeId: string
  onPick: (id: string) => void
  onCopyDsl: (recipe: MapGenRecipe) => void
  onDelete: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [categories, setCategories] = useState<string[]>([])
  const [useTab, setUseTab] = useState<'all' | 'make' | 'change'>('all')

  const allCategories = useMemo(
    () => [...new Set(recipes.map((r) => r.category))].map((c) => ({ value: c, label: c })),
    [recipes]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return recipes.filter((r) => {
      if (categories.length && !categories.includes(r.category)) return false
      if (useTab !== 'all' && recipeUseOf(r.graph) !== useTab) return false
      if (!q) return true
      return r.name.toLowerCase().includes(q) || r.category.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)
    })
  }, [recipes, query, categories, useTab])

  return (
    <div className="flex flex-col gap-2">
      <SearchBox value={query} onChange={setQuery} placeholder="Filter generators & mutators…" />
      <Segmented options={[...USE_TABS]} value={useTab} onChange={(v) => setUseTab(v as 'all' | 'make' | 'change')} />
      {allCategories.length > 1 && <ToggleChips options={allCategories} value={categories} onChange={setCategories} />}
      <div className="grid grid-cols-2 gap-2">
        {filtered.map((rec) => (
          <RecipeCard key={rec.id} recipe={rec} active={rec.id === activeId} onPick={onPick} onCopyDsl={onCopyDsl} onDelete={onDelete} />
        ))}
      </div>
      {!filtered.length && <div className="py-6 text-center text-[11px] text-dim">No matching map graphs.</div>}
    </div>
  )
}
