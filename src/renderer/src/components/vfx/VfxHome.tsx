import { useEffect, useMemo, useState } from 'react'
import { CloudRain, Copy, Download, FileUp, Flame, Plus, Repeat, Search, Sparkles, Trash2 } from 'lucide-react'
import { createDefaultVfxPrefab, isVfxPrefabLooping, type VfxPrefab, type VfxSpace } from '@shared/vfx'
import { vfxGraphOf } from '@shared/vfx/graph/prefab'
import { vfxNodeRegistry } from '@shared/extensions/vfx/nodes'
import { builtinVfxGraph, vfxRecipeRegistry } from '@shared/extensions/vfx/recipes'
import { formatVfxRecipe } from '@shared/graphTypes'
import type { VfxGraph } from '@shared/vfxGraphs'
import { cn } from '../../lib/cn'
import { useExtensions } from '../../lib/useExtensions'
import { noteFailure } from '../../store/problems'
import { toast } from '../../store/toasts'
import { ensureVfxPrefabStoreLoaded, useVfxPrefabStore } from '../../store/vfxPrefabs'
import { openPortableExport, openPortableImport } from '../portability/portabilityStore'
import { Input, SearchBar, Segmented, ToggleChips, confirmDelete, openMenu, type MenuItem } from '../ui'
import { VfxPreviewThumb } from './VfxPreviewThumb'
import { vfxNodeCountOf, type VfxGalleryItem } from './VfxRecipeGallery'

type ScopeFilter = 'all' | 'saved' | 'builtin'

interface VfxHomeItem extends VfxGalleryItem {
  prefab: VfxPrefab | null
}

/**
 * Visual VFX Studio Landing & Creation Flow.
 * Matches `MapHome` and `StoryboardHome` so all Seven studios share one cohesive visual entry flow.
 */
export function VfxHome({
  onOpenGraph,
  onOpenId
}: {
  onOpenGraph: (graph: VfxGraph) => void
  onOpenId: (id: string) => void
}) {
  useEffect(ensureVfxPrefabStoreLoaded, [])
  const graphs = useVfxPrefabStore((s) => s.graphs)
  const prefabs = useVfxPrefabStore((s) => s.prefabs)
  const removeGraph = useVfxPrefabStore((s) => s.remove)
  const recipes = useExtensions(vfxRecipeRegistry)

  const [newName, setNewName] = useState('')
  const [space, setSpace] = useState<VfxSpace>('world')
  const [scope, setScope] = useState<ScopeFilter>('all')
  const [selectedCategories, setSelectedCategories] = useState<string[]>([])
  const [search, setSearch] = useState('')

  const items = useMemo<VfxHomeItem[]>(() => {
    const out: VfxHomeItem[] = []
    const seen = new Set<string>()
    for (const g of graphs) {
      if (g.builtin) continue
      seen.add(g.id)
      const prefab = prefabs.find((p) => p.id === g.id) ?? null
      out.push({
        id: g.id,
        name: g.name,
        category: g.category || 'spell',
        space: g.space || 'world',
        description: g.description || '',
        looping: prefab ? isVfxPrefabLooping(prefab) : false,
        builtin: false,
        graph: g,
        prefab
      })
    }
    for (const r of recipes) {
      if (seen.has(r.id)) continue
      const g = r.build()
      const prefab = prefabs.find((p) => p.id === r.id) ?? null
      out.push({
        id: r.id,
        name: r.name || g.name,
        category: r.category ?? g.category ?? 'spell',
        space: r.space ?? g.space ?? 'world',
        description: r.description ?? g.description ?? '',
        looping: prefab ? isVfxPrefabLooping(prefab) : false,
        builtin: true,
        graph: g,
        prefab
      })
    }
    return out
  }, [graphs, prefabs, recipes])

  const categories = useMemo(
    () => Array.from(new Set(items.map((i) => i.category))).sort((a, b) => a.localeCompare(b)),
    [items]
  )

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      if (scope === 'saved' && item.builtin) return false
      if (scope === 'builtin' && !item.builtin) return false
      if (selectedCategories.length > 0 && !selectedCategories.includes(item.category)) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.space.toLowerCase().includes(q)
      )
    })
  }, [items, scope, selectedCategories, search])

  const savedCount = useMemo(() => items.filter((i) => !i.builtin).length, [items])

  const createBlank = () => {
    const name = newName.trim() || 'Custom Effect'
    const g = vfxGraphOf(createDefaultVfxPrefab({ name, space }))
    setNewName('')
    onOpenGraph(g)
  }

  const createFromTemplate = (templateId: string, fallbackName: string, overrideSpace?: VfxSpace) => {
    const base = builtinVfxGraph(templateId)
    const name = newName.trim() || `${base?.name ?? fallbackName} Copy`
    const next: VfxGraph = base
      ? {
          ...structuredClone(base),
          id: `vfx_${Date.now().toString(36)}`,
          name,
          space: overrideSpace ?? base.space,
          builtin: undefined,
          updatedAt: Date.now()
        }
      : vfxGraphOf(createDefaultVfxPrefab({ name, space: overrideSpace ?? space }))
    setNewName('')
    onOpenGraph(next)
  }

  const handleImport = () => {
    openPortableImport({
      targetKind: 'vfx',
      onImported: (imported) => {
        const first = imported.find((i) => i.kind === 'vfx' && i.id)
        if (!first?.id) return
        ensureVfxPrefabStoreLoaded()
        onOpenId(first.id)
      }
    })
  }

  const handleCopyDsl = async (item: VfxGalleryItem) => {
    try {
      const text = formatVfxRecipe(item.graph, vfxNodeRegistry, { includePositions: false })
      await navigator.clipboard.writeText(text)
      toast.success('Copied .vfxrecipe', `"${item.name}" copied to clipboard.`)
    } catch (err) {
      noteFailure('vfx', 'Could not copy .vfxrecipe')(err)
    }
  }

  const handleDuplicate = (item: VfxGalleryItem) => {
    onOpenGraph({
      ...structuredClone(item.graph),
      id: `vfx_${Date.now().toString(36)}`,
      name: `${item.name} Copy`,
      builtin: undefined,
      updatedAt: Date.now()
    })
  }

  const handleDelete = (item: VfxGalleryItem) => {
    if (item.builtin) return
    confirmDelete(`Delete "${item.name}"?`, 'This saved VFX prefab will be permanently removed.', async () => {
      await removeGraph(item.id)
      toast.info('VFX Prefab Deleted', `Removed "${item.name}".`)
    })
  }

  const menuFor = (item: VfxGalleryItem): MenuItem[] => [
    { label: 'Open in Studio', icon: <Sparkles className="h-3.5 w-3.5" />, onSelect: () => onOpenGraph(item.graph) },
    { label: 'Duplicate as New', icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => handleDuplicate(item) },
    { label: 'Copy .vfxrecipe', icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => void handleCopyDsl(item) },
    ...(!item.builtin
      ? [
          {
            label: 'Export…',
            icon: <Download className="h-3.5 w-3.5" />,
            onSelect: () => openPortableExport({ items: [{ kind: 'vfx', id: item.id, title: item.name }] })
          },
          {
            label: 'Delete',
            icon: <Trash2 className="h-3.5 w-3.5" />,
            danger: true,
            onSelect: () => handleDelete(item)
          }
        ]
      : [])
  ]

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto bg-bg p-5 font-ui text-ink">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        {/* Visual Creation Header */}
        <section className="flex flex-col gap-3 border border-line/55 tone-panel-85 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center border border-accent/50 bg-accent/12 text-accent">
                <Sparkles className="h-4.5 w-4.5" />
              </div>
              <div className="flex flex-col">
                <h1 className="font-display text-[16px] font-bold text-ink">VFX Studio</h1>
                <span className="text-[11px] text-dim">
                  Build event-driven particle effects, spells, projectiles, trails, and weather prefabs
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Effect name (optional)…"
                className="h-7 w-52 text-[11.5px]"
              />
              <Segmented
                value={space}
                onChange={(v) => setSpace(v as VfxSpace)}
                options={[
                  { value: 'world', label: 'World' },
                  { value: 'projectile', label: 'Projectile' },
                  { value: 'screen', label: 'Screen' }
                ]}
              />
            </div>
          </div>

          {/* 4 Visual Starter Paths */}
          <div className="grid grid-cols-1 gap-2.5 tablet:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={createBlank}
              className="group flex flex-col gap-2 border border-accent/45 bg-accent/8 p-3 text-left transition-colors hover:border-accent hover:bg-accent/14 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <Plus className="h-5 w-5 text-accent" />
                <span className="border border-accent/40 px-1.5 py-0.5 font-data text-[9px] font-bold text-accent">BLANK</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-display text-[13px] font-bold text-ink">New Effect</span>
                <span className="text-[10.5px] leading-snug text-dim">
                  Clean VFX Root wired to a starter emitter in the chosen space.
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => createFromTemplate('fireball', 'Projectile Spell', 'projectile')}
              className="group flex flex-col gap-2 border border-tint-cyan/45 bg-tint-cyan/8 p-3 text-left transition-colors hover:border-tint-cyan hover:bg-tint-cyan/14 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <Flame className="h-5 w-5 text-tint-cyan" />
                <span className="border border-tint-cyan/40 px-1.5 py-0.5 font-data text-[9px] font-bold text-tint-cyan">PROJECTILE</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-display text-[13px] font-bold text-ink">Spell Projectile</span>
                <span className="text-[10.5px] leading-snug text-dim">
                  Arcing flight, ribbon trail, embers, and impact burst starter.
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => createFromTemplate('torch_flame', 'Looping Aura', 'world')}
              className="group flex flex-col gap-2 border border-tint-amber/45 bg-tint-amber/8 p-3 text-left transition-colors hover:border-tint-amber hover:bg-tint-amber/14 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <CloudRain className="h-5 w-5 text-tint-amber" />
                <span className="border border-tint-amber/40 px-1.5 py-0.5 font-data text-[9px] font-bold text-tint-amber">LOOPING</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-display text-[13px] font-bold text-ink">Aura / Ambient</span>
                <span className="text-[10.5px] leading-snug text-dim">
                  Continuous looping particles and soft light glow for props or weather.
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={handleImport}
              className="group flex flex-col gap-2 border border-line/55 tone-well-70 p-3 text-left transition-colors hover:border-accent/60 hover:tone-panel-85 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <FileUp className="h-5 w-5 text-dim group-hover:text-accent" />
                <span className="border border-line/45 px-1.5 py-0.5 font-data text-[9px] text-dim">.VFXRECIPE</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-display text-[13px] font-bold text-ink">Import VFX</span>
                <span className="text-[10.5px] leading-snug text-dim">
                  Paste or load a .vfxrecipe DSL, sidecar sprites, or .seven bundle.
                </span>
              </div>
            </button>
          </div>
        </section>

        {/* Visual Effects Gallery */}
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-[13px] font-bold text-ink">
                Effects <span className="font-data text-dim">({filteredItems.length})</span>
              </h2>
              <Segmented
                value={scope}
                onChange={(v) => setScope(v as ScopeFilter)}
                options={[
                  { value: 'all', label: `All (${items.length})` },
                  { value: 'saved', label: `Saved (${savedCount})` },
                  { value: 'builtin', label: `Built-in (${items.length - savedCount})` }
                ]}
              />
            </div>
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Filter effects…"
              className="w-64"
            />
          </div>

          {categories.length > 1 && (
            <ToggleChips
              value={selectedCategories}
              onChange={setSelectedCategories}
              options={categories.map((c) => ({ value: c, label: c }))}
            />
          )}

          {filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 border border-dashed border-line/50 tone-well-50 py-12 text-center">
              <Search className="h-6 w-6 text-faint" />
              <div className="text-[12px] font-semibold text-dim">
                {items.length === 0 ? 'No effects yet' : 'No effects match that filter'}
              </div>
              <div className="text-[11px] text-faint">
                Pick a starter card above to create a new VFX prefab or import a .vfxrecipe.
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2 lg:grid-cols-3">
              {filteredItems.map((item) => (
                <VfxHomeCard
                  key={item.id}
                  item={item}
                  onOpen={() => onOpenGraph(item.graph)}
                  onDuplicate={() => handleDuplicate(item)}
                  onDelete={item.builtin ? undefined : () => handleDelete(item)}
                  onContextMenu={(e) => openMenu(e, item.name, menuFor(item))}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function VfxHomeCard({
  item,
  onOpen,
  onDuplicate,
  onDelete,
  onContextMenu
}: {
  item: VfxHomeItem
  onOpen: () => void
  onDuplicate: () => void
  onDelete?: () => void
  onContextMenu: (e: React.MouseEvent) => void
}) {
  const [hovered, setHovered] = useState(false)
  const nodeCount = useMemo(() => vfxNodeCountOf(item.graph), [item.graph])
  const cacheKey = `${item.id}:${item.graph.updatedAt ?? 0}`

  return (
    <div
      onClick={onOpen}
      onContextMenu={onContextMenu}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        'group flex flex-col overflow-hidden border border-line/50 tone-panel-85 transition-colors hover:border-accent/70 cursor-pointer'
      )}
    >
      {/* Live / GPU-rendered particle preview stage */}
      <div className="relative h-32 w-full overflow-hidden border-b border-line/40 bg-bg">
        <VfxPreviewThumb prefab={item.prefab} cacheKey={cacheKey} live={hovered} />

        <div className="pointer-events-none absolute top-1.5 left-1.5 flex items-center gap-1">
          <span className="border border-line/45 tone-panel-85 px-1.5 py-0.5 font-label text-[8.5px] caps-8 text-dim">
            {item.category}
          </span>
          <span
            className={cn(
              'border px-1.5 py-0.5 font-data text-[8.5px]',
              item.builtin
                ? 'border-line/40 tone-panel-85 text-faint'
                : 'border-accent/45 bg-accent/15 text-accent'
            )}
          >
            {item.builtin ? 'BUILT-IN' : 'SAVED'}
          </span>
        </div>

        <div className="pointer-events-none absolute top-1.5 right-1.5 flex items-center gap-1">
          {item.looping && (
            <span
              title="Looping"
              className="inline-flex items-center gap-0.5 border border-tint-cyan/45 bg-tint-cyan/15 px-1.5 py-0.5 font-label text-[8.5px] text-tint-cyan"
            >
              <Repeat className="h-2.5 w-2.5" />
              LOOP
            </span>
          )}
          <span className="border border-line/40 tone-panel-85 px-1.5 py-0.5 font-data text-[8.5px] text-dim">
            {item.space}
          </span>
        </div>
      </div>

      {/* Info + Quick Actions */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate font-display text-[13px] font-bold text-ink group-hover:text-accent">
            {item.name}
          </span>
          <span className="truncate text-[10.5px] text-dim">
            {item.description || `${nodeCount} ${nodeCount === 1 ? 'node' : 'nodes'}`}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <span className="font-data text-[9.5px] text-faint">{nodeCount}n</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onDuplicate()
            }}
            title="Duplicate as new effect"
            className="flex h-6 w-6 items-center justify-center border border-line/45 tone-well-70 text-dim transition-colors hover:border-accent/60 hover:text-accent cursor-pointer"
          >
            <Copy className="h-3 w-3" />
          </button>
          {onDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onDelete()
              }}
              title="Delete saved prefab"
              className="flex h-6 w-6 items-center justify-center border border-line/45 tone-well-70 text-dim transition-colors hover:border-alert/60 hover:text-alert cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
