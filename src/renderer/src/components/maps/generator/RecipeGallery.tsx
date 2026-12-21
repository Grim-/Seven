import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Map as MapIcon, Trash2 } from 'lucide-react'
import { evaluateGraph, MAP_GRAPH_KIND, seedNumber } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { mapGraphResult } from '@shared/mapGen/nodes/result'
import type { MapGenRecipe } from '@shared/mapGen/recipeParts'
import { cn } from '../../../lib/cn'
import { openMenu, SearchBox, ToggleChips, type MenuItem } from '../../ui'
import { renderValueToCanvas } from './renderSignalToCanvas'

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
      // Skip host-dependent image_field / get_map recipes when rendering static gallery thumbs
      if (recipe.graph.nodes.some((n) => n.kind === 'image_field' || n.kind === 'get_map')) {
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
        .catch(() => null)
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

  return (
    <div ref={ref} className={cn('relative overflow-hidden bg-bg', className)}>
      {thumb ? (
        <img src={thumb} alt={recipe.name} draggable={false} className="h-full w-full object-cover [image-rendering:pixelated]" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-faint">
          <MapIcon className="h-5 w-5 opacity-45" />
        </div>
      )}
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

  return (
    <button
      ref={ref}
      type="button"
      onClick={() => onPick(recipe.id)}
      onContextMenu={(e) => openMenu(e, recipe.name, menu())}
      title={recipe.description}
      className={cn(
        'group flex flex-col overflow-hidden border text-left transition-colors cursor-pointer',
        active ? 'border-accent bg-accent/12' : 'border-line/45 tone-well-70 hover:border-line hover:tone-panel-80'
      )}
    >
      <div className="relative aspect-square w-full overflow-hidden border-b border-line/35 bg-bg">
        {thumb ? (
          <img src={thumb} alt={recipe.name} className="h-full w-full object-cover [image-rendering:pixelated]" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-faint">
            <MapIcon className="h-5 w-5 opacity-45" />
          </div>
        )}
        <span className="absolute left-1 top-1 border border-line/40 tone-panel-85 px-1 py-0.5 font-label text-[8.5px] caps-8 text-dim">
          {recipe.category}
        </span>
      </div>
      <div className="flex items-center justify-between gap-1 px-1.5 py-1">
        <span className={cn('truncate font-ui text-[10.5px] font-medium', active ? 'text-accent' : 'text-ink')}>{recipe.name}</span>
      </div>
    </button>
  )
}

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

  const allCategories = useMemo(
    () => [...new Set(recipes.map((r) => r.category))].map((c) => ({ value: c, label: c })),
    [recipes]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return recipes.filter((r) => {
      if (categories.length && !categories.includes(r.category)) return false
      if (!q) return true
      return r.name.toLowerCase().includes(q) || r.category.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)
    })
  }, [recipes, query, categories])

  return (
    <div className="flex flex-col gap-2">
      <SearchBox value={query} onChange={setQuery} placeholder="Filter recipes…" />
      {allCategories.length > 1 && <ToggleChips options={allCategories} value={categories} onChange={setCategories} />}
      <div className="grid grid-cols-2 gap-2">
        {filtered.map((rec) => (
          <RecipeCard key={rec.id} recipe={rec} active={rec.id === activeId} onPick={onPick} onCopyDsl={onCopyDsl} onDelete={onDelete} />
        ))}
      </div>
      {!filtered.length && <div className="py-6 text-center text-[11px] text-dim">No matching recipes.</div>}
    </div>
  )
}
