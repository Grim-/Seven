import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'
import { useApp } from '../../store/app'
import { AlertTriangle, BookMarked, Copy, Crosshair, Pause, Pin, Play, Plus, RotateCcw, SlidersHorizontal, Sparkles, Square, Tv, Zap } from 'lucide-react'
import { createDefaultVfxPrefab, isVfxPrefabLooping, type VfxCategory, type VfxPrefab, type VfxSpace } from '@shared/vfx'
import { PREFAB_NODE_ID, runVfxGraph, vfxGraphOf, vfxPrefabOf } from '@shared/vfx/graph/prefab'
import { vfxNodeRegistry } from '@shared/extensions/vfx/nodes'
import { builtinVfxGraph, vfxRecipeRegistry } from '@shared/extensions/vfx/recipes'
import { formatVfxRecipe, graphEvalKey, nodeParamFields, nodeParams, type GraphRun, type GraphRunCache } from '@shared/graphTypes'
import type { VfxGraph, VfxGraphNode } from '@shared/vfxGraphs'
import { resolveMotionDriver } from '@shared/vfx/motion'
import { cn } from '../../lib/cn'
import { useUndoableState } from '../../lib/commandHistory'
import { useEscapeLayer } from '../../lib/escape'
import { useExtensions } from '../../lib/useExtensions'
import { useUnsaved } from '../../lib/useUnsaved'
import { useViewPlace } from '../../lib/viewPlace'
import { useOptionalWindowId } from '../../lib/window'
import { forgetUnsaved } from '../../store/unsaved'
import { noteFailure } from '../../store/problems'
import { toast } from '../../store/toasts'
import { ANY_STATE, RUN_BOARD_KEY, useKeyActions } from '../../store/keybinds'
import { ensureVfxPrefabStoreLoaded, useVfxPrefabStore } from '../../store/vfxPrefabs'
import { PixiVfxHost, type VfxEngineStats, type VfxHostHandle } from '../../vfx'
import { ExtensionSchemaInspector } from '../canvasEditor'
import { GraphCanvasSlate, GraphProblemsPanel, GraphSlateStackProvider, NodeGraphEditor, useGraphDocEditor, type GraphNodeItem } from '../nodeGraph'
import { failed } from '../../lib/notify'
import { openPortableExport, openPortableImport } from '../portability/portabilityStore'
import { BrowsePick, Button, OptionTile, ScrubNumber, Segmented, confirmDelete } from '../ui'
import { StudioHeader } from '../studio/StudioHeader'
import { tagSuggestions } from '../studio/tagCounts'
import { VfxHome } from './VfxHome'
import { BoardBadge } from '../boards/BoardBadge'
import { VfxRecipeGallery, type VfxGalleryItem } from './VfxRecipeGallery'
import './portEditors'

/** The VFX prefab a node's setting names (a sub-emitter's prefab), if any. */
function prefabRefOf(node: VfxGraphNode): string | undefined {
  const def = vfxNodeRegistry.get(node.kind)
  const field = def ? nodeParamFields(def, node.params).find((f) => f.kind === 'entity' && f.entityKind === 'vfx') : undefined
  const value = field && def ? nodeParams(def, node.params)[field.id] : undefined
  return typeof value === 'string' && value ? value : undefined
}

/** Everything of a prefab that is saved but where its nodes stand, to tell whether it was changed. */
const contentKeyOf = (g: VfxGraph): string =>
  graphEvalKey(g, {
    name: g.name,
    description: g.description ?? '',
    tags: g.tags ?? [],
    category: g.category ?? 'spell',
    space: g.space ?? 'world',
    warmupMs: g.warmupMs ?? 0,
    atmosphere: Boolean(g.atmosphere)
  })

const newGraph = (name: string): VfxGraph => vfxGraphOf(createDefaultVfxPrefab({ name }))

/** The node and every node wired into it, at any depth, with the graph's entry: what that node needs to play. */
function upstreamOf(graph: VfxGraph, nodeId: string): Set<string> {
  const keep = new Set(graph.nodes.filter((n) => vfxNodeRegistry.get(n.kind)?.isEntry).map((n) => n.id))
  const todo = [nodeId]
  while (todo.length) {
    const id = todo.pop() as string
    if (keep.has(id) && id !== nodeId) continue
    keep.add(id)
    for (const e of graph.edges) if (e.toNodeId === id && !keep.has(e.fromNodeId)) todo.push(e.fromNodeId)
  }
  return keep
}

const slateButton = (open: boolean, alert = false) =>
  cn(
    'inline-flex h-7 items-center gap-1 border px-2 font-label text-[10px] font-semibold cursor-pointer',
    open
      ? 'border-accent bg-accent/20 text-accent'
      : alert
        ? 'border-alert/60 tone-well-70 text-alert'
        : 'border-line/55 tone-well-70 text-dim hover:text-ink'
  )

/**
 * VFX Studio: a prefab is a graph of VFX nodes (`vfxNodeRegistry`) edited like every node graph
 * (`useGraphDocEditor`: inline port fields, parts, expose, variadic inputs, settings fold, problems),
 * run to the prefab the live Stage plays. Slates: Library, Stage, Inspector, Problems.
 */
export function VfxStudioView({
  initialPrefabId,
  onSelectSaved,
  onClose
}: {
  initialPrefabId?: string | null
  onSelectSaved?: (prefabId: string) => void
  onClose?: () => void
}) {
  const graphs = useVfxPrefabStore((s) => s.graphs)
  const vfxTagSuggestions = useMemo(() => tagSuggestions(graphs), [graphs])
  const prefabs = useVfxPrefabStore((s) => s.prefabs)
  const saveGraph = useVfxPrefabStore((s) => s.save)
  const removeGraph = useVfxPrefabStore((s) => s.remove)
  const nodeDefs = useExtensions(vfxNodeRegistry)
  const recipes = useExtensions(vfxRecipeRegistry)

  const graphOf = (id: string) => useVfxPrefabStore.getState().graphs.find((g) => g.id === id) ?? builtinVfxGraph(id)
  const [showingHome, setShowingHome] = useState<boolean>(() => !initialPrefabId)
  const [openId, setOpenId] = useState<string>(() => initialPrefabId || 'fireball')
  const [graph, setGraph, history] = useUndoableState<VfxGraph>(`vfx-studio:${openId}`, () =>
    structuredClone(graphOf(initialPrefabId || 'fireball') ?? newGraph('Custom Effect'))
  )
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(PREFAB_NODE_ID)

  const [inspectorSlateOpen, setInspectorSlateOpen] = useState(true)
  const [stageSlateOpen, setStageSlateOpen] = useState(true)
  const [problemsSlateOpen, setProblemsSlateOpen] = useState(false)
  const [recipesSlateOpen, setRecipesSlateOpen] = useState(false)
  const [previewMode, setPreviewMode] = useState<'selected' | 'output'>('output')
  const [liveEval, setLiveEval] = useViewPlace('vfxStudio.live', true)
  const [stale, setStale] = useState(false)
  const [runTrigger, setRunTrigger] = useState(0)
  const [layoutKey, setLayoutKey] = useState(1)
  const [savedNodeDefaults, setSavedNodeDefaults] = useViewPlace<Record<string, Record<string, unknown>>>(
    'vfxStudio.nodeDefaults.v1',
    {}
  )

  const [testMode, setTestMode] = useViewPlace<'stationary' | 'throw'>('vfxStudio.testMode', 'throw')
  const [dragLine, setDragLine] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null)
  const [stats, setStats] = useState<VfxEngineStats & { fps: number }>({
    activeParticles: 0,
    pooledParticles: 0,
    activeInstances: 0,
    maxParticles: 2500,
    fps: 0
  })

  const hostRef = useRef<VfxHostHandle>(null)
  const stageRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    ensureVfxPrefabStoreLoaded()
  }, [])

  /** The prefab as opened or last saved; null when what is open was never saved and is worth asking about. */
  const [baseline, setBaseline] = useState<string | null>(() => contentKeyOf(graph))
  const contentKey = useMemo(() => contentKeyOf(graph), [graph])
  const ownWindow = useOptionalWindowId()
  const view = useApp((s) => s.view)
  const { leave } = useUnsaved({
    name: graph.name || 'Effect',
    where: ownWindow ?? view,
    unsaved: !showingHome && contentKey !== baseline,
    partOf: [{ kind: 'vfx', id: openId }],
    save: () =>
      handleSave().then(
        () => true,
        (err) => {
          failed('Could not save the VFX graph')(err)
          return false
        }
      ),
    discard: () => setBaseline(contentKey)
  })
  useEscapeLayer(Boolean(onClose), () => onClose && leave(onClose))

  /** Opens a graph in place of the one there. `unsaved` when it carries work that is saved nowhere yet. */
  const openGraph = useCallback(
    (next: VfxGraph, autoLayout = true, unsaved = false) => {
      hostRef.current?.clear()
      setGraph(structuredClone(next), `Open ${next.name}`)
      setBaseline(unsaved ? null : contentKeyOf(next))
      setOpenId(next.id)
      setSelectedNodeId(PREFAB_NODE_ID)
      if (autoLayout) setLayoutKey((k) => k + 1)
    },
    [setGraph]
  )

  // The prefab asked for opens as soon as it is known (a vault prefab once the vault's are listed).
  const [wantedId, setWantedId] = useState<string | null>(initialPrefabId ?? null)
  useEffect(() => {
    setWantedId(initialPrefabId ?? null)
    if (initialPrefabId) setShowingHome(false)
  }, [initialPrefabId])
  useEffect(() => {
    if (!wantedId) return
    const found = graphs.find((g) => g.id === wantedId) ?? builtinVfxGraph(wantedId)
    if (!found) return
    setWantedId(null)
    setShowingHome(false)
    if (graph.id !== wantedId) leave(() => openGraph(found))
  }, [wantedId, graphs, graph.id, openGraph, leave])

  // The graph's run (each node's outputs and problems) and the prefab it gives, only when evaluation inputs change.
  const cacheRef = useRef<GraphRunCache>(new Map())
  const latestGraphRef = useRef(graph)
  latestGraphRef.current = graph
  const vfxEvalKey = useMemo(
    () =>
      graphEvalKey(graph, {
        category: graph.category ?? 'spell',
        space: graph.space ?? 'world',
        warmupMs: graph.warmupMs ?? 0,
        atmosphere: Boolean(graph.atmosphere)
      }),
    [graph]
  )
  const [result, setResult] = useState<{ prefab: VfxPrefab; run: GraphRun } | null>(null)
  useEffect(() => {
    cacheRef.current = new Map()
  }, [openId])
  const lastManualRunRef = useRef(0)
  useEffect(() => {
    if (showingHome) return
    const manual = runTrigger !== lastManualRunRef.current
    lastManualRunRef.current = runTrigger
    if (!liveEval && !manual && result !== null) {
      setStale(true)
      return
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      void runVfxGraph(latestGraphRef.current, cacheRef.current)
        .then((res) => {
          if (!cancelled) {
            setResult(res)
            setStale(false)
          }
        })
        .catch((err) => {
          if (!cancelled) noteFailure('vfx', 'VFX graph evaluation failed')(err)
        })
    }, manual ? 0 : 60)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [vfxEvalKey, liveEval, runTrigger, showingHome])

  useKeyActions(
    [
      {
        id: RUN_BOARD_KEY,
        state: ANY_STATE,
        run: () => {
          setRunTrigger((n) => n + 1)
          setStageSlateOpen(true)
        }
      }
    ],
    [],
    !showingHome
  )
  const run = result?.run ?? null
  // Out plays the whole prefab; Node plays the selected node and what is wired into it.
  const previewNode = previewMode === 'selected' && selectedNodeId && !vfxNodeRegistry.get(graph.nodes.find((n) => n.id === selectedNodeId)?.kind ?? '')?.isEntry ? selectedNodeId : null
  const prefab = useMemo(() => {
    if (!result) return null
    if (!previewNode || !graph.nodes.some((n) => n.id === previewNode)) return result.prefab
    const keep = upstreamOf(graph, previewNode)
    const filteredNodes = graph.nodes.filter((n) => keep.has(n.id))
    const filteredEdges = graph.edges.filter((e) => keep.has(e.fromNodeId) && keep.has(e.toNodeId))
    const rootNode = filteredNodes.find((n) => vfxNodeRegistry.get(n.kind)?.isEntry)
    const hasStart = filteredEdges.some((e) => e.toNodeId === previewNode && e.toPort === 'start')
    const previewEdges =
      rootNode && !hasStart
        ? [...filteredEdges, { id: '__preview_start__', fromNodeId: rootNode.id, fromPort: 'start', toNodeId: previewNode, toPort: 'start' }]
        : filteredEdges
    return vfxPrefabOf({ ...graph, nodes: filteredNodes, edges: previewEdges }, result.run)
  }, [result, previewNode, graph])
  const customEvents = useMemo(() => [...new Set(prefab?.events ?? [])], [prefab])

  const { editorProps, problems, applyFix, selected } = useGraphDocEditor<VfxGraphNode, VfxGraph>({
    nodes: vfxNodeRegistry,
    defs: nodeDefs,
    graph,
    setGraph,
    run,
    clipboardScope: 'vfx',
    selectedNodeId,
    nodeDefaults: savedNodeDefaults,
    onSelectNode: (id) => {
      setSelectedNodeId(id)
      if (id) setInspectorSlateOpen(true)
    }
  })

  const galleryItems = useMemo<VfxGalleryItem[]>(() => {
    const builtins: VfxGalleryItem[] = [...recipes]
      .sort((a, b) => (a.order ?? 100) - (b.order ?? 100))
      .map((r) => {
        const g = r.build()
        return {
          id: r.id,
          name: r.name,
          category: (r.category ?? g.category ?? 'spell').replace(/^\w/, (c) => c.toUpperCase()),
          space: r.space ?? g.space ?? 'world',
          description: r.description ?? '',
          looping: Boolean(g.atmosphere) || g.nodes.some((n) => n.params.playMode === 'looping'),
          builtin: true,
          graph: g
        }
      })
    const saved: VfxGalleryItem[] = graphs
      .filter((g) => !g.builtin)
      .map((g) => {
        const p = prefabs.find((x) => x.id === g.id)
        return {
          id: g.id,
          name: g.name,
          category: 'Saved',
          space: g.space ?? p?.space ?? 'world',
          description: g.description ?? `${g.nodes.length} nodes`,
          looping: p ? isVfxPrefabLooping(p) : g.nodes.some((n) => n.params.playMode === 'looping'),
          builtin: false,
          graph: g
        }
      })
    return [...builtins, ...saved]
  }, [recipes, graphs, prefabs])
  const problemErrors = problems.filter((p) => p.severity === 'error').length

  const playPreview = useCallback(
    (origin?: { x: number; y: number }, target?: { x: number; y: number }) => {
      const host = hostRef.current
      if (!host || !prefab) return
      const { width, height } = host.getSize()
      if (prefab.looping) host.clear()
      const isProj = prefab.space === 'projectile' || Boolean(prefab.motion && resolveMotionDriver(prefab.motion.kind)?.travels)
      const start = origin ?? (isProj ? { x: width * 0.16, y: height * 0.56 } : { x: width * 0.5, y: height * 0.52 })
      const end = target ?? (isProj ? { x: width * 0.84, y: height * 0.44 } : undefined)
      host.playPrefab(prefab, { origin: start, ...(end ? { target: end } : {}) })
    },
    [prefab]
  )

  useEffect(() => {
    if (!prefab?.looping || !stageSlateOpen) return
    const timer = setTimeout(() => playPreview(), 90)
    return () => clearTimeout(timer)
  }, [prefab, stageSlateOpen, playPreview])

  const fireLiveEvent = useCallback(
    (eventName: string) => {
      const host = hostRef.current
      if (!host) return
      setStageSlateOpen(true)
      const count = host.emitEvent(eventName)
      if (count === 0) {
        playPreview()
        window.setTimeout(() => {
          hostRef.current?.emitEvent(eventName)
        }, 60)
      }
    },
    [playPreview]
  )

  const handleNew = () => leave(() => openGraph(newGraph(`Custom VFX ${graphs.length + 1}`)))

  /** A new prefab from a recipe (or open a saved prefab) with clean auto-layout. */
  const handlePickGalleryItem = (item: VfxGalleryItem) =>
    leave(() => {
      if (!item.builtin) {
        openGraph(item.graph, false)
        return
      }
      openGraph({ ...item.graph, id: `vfx_${Date.now().toString(36)}`, builtin: undefined, updatedAt: Date.now() }, true)
    })

  const handleCopyGalleryRecipe = async (item: VfxGalleryItem) => {
    try {
      const text = formatVfxRecipe(item.graph, vfxNodeRegistry, { includePositions: false })
      await navigator.clipboard.writeText(text)
      toast.success(`Copied "${item.name}" as .vfxrecipe`)
    } catch (err) {
      noteFailure('vfx', 'Could not copy .vfxrecipe')(err)
    }
  }

  const handleSaveNodeDefaults = () => {
    if (!selected) return
    const next = { ...savedNodeDefaults, [selected.node.kind]: structuredClone(selected.node.params) }
    setSavedNodeDefaults(next)
    toast.success('Node Default Saved', `New "${selected.def.label}" nodes will start with these values.`)
  }

  const handleClearNodeDefaults = () => {
    if (!selected) return
    const { [selected.node.kind]: _, ...rest } = savedNodeDefaults
    setSavedNodeDefaults(rest)
    toast.info('Node Default Reset', `"${selected.def.label}" restored to built-in defaults.`)
  }

  const handleDuplicate = () =>
    openGraph({ ...structuredClone(graph), id: `vfx_${Date.now().toString(36)}`, name: `${graph.name} Copy`, builtin: undefined, updatedAt: Date.now() }, true, true)

  const savedActive = useMemo(() => graphs.find((g) => !g.builtin && g.id === openId) ?? null, [graphs, openId])
  const builtinActive = useMemo(() => recipes.find((r) => r.id === openId) ?? null, [recipes, openId])

  const saveCurrent = async () => {
    const saved = await saveGraph({ ...graph, builtin: undefined }, savedActive ? savedActive.id : null)
    setGraph(structuredClone(saved), 'Save prefab')
    setBaseline(contentKeyOf(saved))
    setOpenId(saved.id)
    return saved
  }

  const handleSave = async () => {
    const saved = await saveCurrent()
    toast.success('VFX Prefab Saved', `"${saved.name}" saved to vault.`)
    onSelectSaved?.(saved.id)
  }

  const handleSaveCopy = async (name: string) => {
    const saved = await saveGraph({ ...graph, name, builtin: undefined }, null)
    openGraph(saved)
    toast.success('VFX Recipe Saved', `"${saved.name}" saved to vault.`)
  }

  const handleExport = async () => {
    const saved = await saveCurrent()
    openPortableExport({ items: [{ kind: 'vfx', id: saved.id, title: saved.name }] })
  }

  const handleCopyRecipe = async () => {
    try {
      const text = formatVfxRecipe(graph, vfxNodeRegistry, { includePositions: false })
      await navigator.clipboard.writeText(text)
      toast.success('Copied .vfxrecipe', `"${graph.name}" copied to clipboard.`)
    } catch (err) {
      noteFailure('vfx', 'Could not copy .vfxrecipe')(err)
    }
  }

  const handleOpenImport = () => {
    openPortableImport({
      targetKind: 'vfx',
      onImported: (imported) => {
        const first = imported.find((i) => i.kind === 'vfx' && i.id)
        if (!first?.id) return
        setWantedId(first.id)
        ensureVfxPrefabStoreLoaded()
      }
    })
  }

  /** The custom events a node starts (an On Event node's), which its FIRE button plays on the Stage. */
  const firedEventsOf = (item: GraphNodeItem<VfxGraphNode>): string[] =>
    Object.values(run?.nodes.get(item.id)?.outputs ?? {}).flatMap((v) =>
      v?.kind === 'trigger' && !v.trigger.layerId && customEvents.includes(v.trigger.event) ? [v.trigger.event] : []
    )

  const handleStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const rect = stageRef.current?.getBoundingClientRect()
    if (!rect) return
    const x0 = e.clientX - rect.left
    const y0 = e.clientY - rect.top
    if (testMode === 'stationary') {
      playPreview({ x: x0, y: y0 })
      return
    }
    setDragLine({ x0, y0, x1: x0, y1: y0 })
    const onMove = (ev: PointerEvent) => {
      setDragLine({ x0, y0, x1: ev.clientX - rect.left, y1: ev.clientY - rect.top })
    }
    const onUp = (ev: PointerEvent) => {
      const x1 = ev.clientX - rect.left
      const y1 = ev.clientY - rect.top
      setDragLine(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      playPreview({ x: x0, y: y0 }, { x: x1, y: y1 })
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const selectedTitle = selected ? selected.node.label || selected.def.label : null
  const inspectorTitle = selected?.def.isEntry ? graph.name || 'Prefab Settings' : (selectedTitle ?? graph.name)
  const inspectorTag = selected ? (selected.def.group ?? 'NODE').toUpperCase() : 'PREFAB'

  if (showingHome) {
    return (
      <VfxHome
        onOpenGraph={(next) => {
          openGraph(next)
          setShowingHome(false)
        }}
        onOpenId={(id) => {
          setWantedId(id)
          setShowingHome(false)
        }}
      />
    )
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-bg">
      <StudioHeader
        className="border-line/50"
        onBack={() =>
          leave(() => {
            if (onClose) {
              onClose()
            } else {
              hostRef.current?.clear()
              setShowingHome(true)
            }
          })
        }
        backLabel={onClose ? 'Back' : 'Effects'}
        lead={
          <>
            <Sparkles className="h-4 w-4 text-tint-purple" />
            <BoardBadge kind="vfx" short />
          </>
        }
        name={graph.name}
        onRename={(name) => setGraph((prev) => ({ ...prev, name }), 'Rename prefab')}
        tags={graph.tags ?? []}
        onTags={(tags) => setGraph((prev) => ({ ...prev, tags }), 'Tag prefab')}
        tagSuggestions={vfxTagSuggestions}
        description={graph.description}
        onDescription={(description) => setGraph((prev) => ({ ...prev, description }), 'Describe prefab', 'vfx:description')}
        status={
          <span className="border border-line/45 tone-well-70 px-1.5 py-0.5 font-data text-[10px] text-dim" title="Effect space and category (edit on VFX Root)">
            {graph.space ?? 'world'} · {graph.category ?? 'spell'}
          </span>
        }
        onNew={handleNew}
        newTitle="New empty VFX graph"
        save={{
          current: savedActive?.name ?? builtinActive?.name ?? graph.name,
          suggestedNewName: savedActive
            ? graph.name.trim() && graph.name.trim() !== savedActive.name
              ? graph.name.trim()
              : `${savedActive.name} (Copy)`
            : builtinActive
              ? graph.name.trim() && graph.name.trim() !== builtinActive.name
                ? graph.name.trim()
                : `${builtinActive.name} (Copy)`
              : graph.name.trim() || 'New Effect',
          canUpdate: savedActive !== null,
          isBuiltin: Boolean(graph.builtin || builtinActive),
          primaryWhenUpdatable: true,
          onUpdate: () => void handleSave().catch(failed('Could not save the VFX graph')),
          onSaveCopy: (name) => void handleSaveCopy(name).catch(failed('Could not save a copy of the VFX graph'))
        }}
        portability={{
          onImport: handleOpenImport,
          importLabel: 'Import VFX Recipe…',
          onExport: () => void handleExport(),
          exportLabel: 'Export VFX Prefab…',
          onCopyRecipe: () => void handleCopyRecipe(),
          copyRecipeLabel: 'Copy .vfxrecipe'
        }}
        onDelete={
          savedActive
            ? () =>
                confirmDelete(`Delete "${savedActive.name}"?`, 'This saved VFX prefab will be removed from your vault.', async () => {
                  await removeGraph(savedActive.id)
                  forgetUnsaved('vfx', savedActive.id)
                  toast.info('VFX Prefab Deleted')
                })
            : undefined
        }
        deleteTitle={savedActive ? `Delete "${savedActive.name}"` : undefined}
        editorControls={
          <>
            <span className="border border-line/45 tone-well-70 px-2 py-0.5 font-data text-[10px] text-dim">
              {stats.fps} fps · {stats.activeParticles}/{stats.maxParticles} pts · pool {stats.pooledParticles}
            </span>
            <Button
              size="sm"
              variant={liveEval ? 'secondary' : 'ghost'}
              icon={liveEval ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              onClick={() => setLiveEval(!liveEval)}
              title={liveEval ? 'Live auto-evaluation ON — click to pause (manual Run)' : 'Live auto-evaluation PAUSED — click to resume'}
            >
              {liveEval ? 'Live' : 'Paused'}
            </Button>
            {(!liveEval || stale) && (
              <Button
                size="sm"
                variant={stale ? 'primary' : 'secondary'}
                icon={<Play className="h-3 w-3" />}
                onClick={() => setRunTrigger((n) => n + 1)}
                title="Run graph now (Ctrl+Enter)"
              >
                Run
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              icon={<Play className="h-3 w-3" />}
              onClick={() => {
                setStageSlateOpen(true)
                playPreview()
              }}
            >
              Test
            </Button>
          </>
        }
      />

      <div className="relative min-h-0 flex-1">
        <GraphSlateStackProvider>
        <NodeGraphEditor<VfxGraphNode>
          editorId="vfx-studio-graph"
          {...editorProps}
          layoutKey={layoutKey}
          layoutFlow="vfx"
          history={history}
          renderNodeBody={(item) => {
            const def = vfxNodeRegistry.get(item.data.kind)
            const nodeRun = run?.nodes.get(item.id)
            const issue = nodeRun?.issues[0]
            const playMode = item.data.params.playMode
            const modeTag = playMode === 'looping' ? 'LOOP' : playMode === 'one_shot' ? '1×' : null
            const isViewed = previewNode === item.id
            const summary = issue || def?.summarize?.(item.data.params, nodeRun?.outputs ?? null) || item.data.kind
            return (
              <div className="flex h-full items-center justify-between gap-2 px-1 text-[10px]">
                <span className={cn('truncate', issue ? 'text-alert' : 'text-dim')}>{summary}</span>
                <div className="flex shrink-0 items-center gap-1">
                  {modeTag && (
                    <span className={cn('px-1 py-0.5 font-mono text-[8.5px] font-bold', playMode === 'looping' ? 'bg-tint-cyan/20 text-tint-cyan' : 'bg-line/35 text-dim')}>
                      {modeTag}
                    </span>
                  )}
                  {isViewed && <span className="rounded-sm bg-accent/20 px-1 py-0.5 font-mono text-[8.5px] font-bold text-accent">VIEW</span>}
                </div>
              </div>
            )
          }}
          onNodeDoubleClick={(item) => {
            const ref = prefabRefOf(item.data)
            const target = ref ? graphs.find((g) => g.id === ref) : undefined
            if (target) leave(() => openGraph(target))
            else setInspectorSlateOpen(true)
          }}
          renderNodeHeaderExtra={(item) =>
            firedEventsOf(item).map((evName) => (
              <button
                key={evName}
                type="button"
                title={`Fire "${evName}" on Live Stage`}
                onClick={(e) => {
                  e.stopPropagation()
                  fireLiveEvent(evName)
                }}
                className="inline-flex h-5 items-center gap-0.5 border border-alert/55 bg-alert/15 px-1.5 font-mono text-[9px] font-bold text-alert hover:bg-alert hover:text-bg cursor-pointer"
              >
                <Zap className="h-2.5 w-2.5" />
                <span>FIRE</span>
              </button>
            ))
          }
          toolbarExtra={
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                title="Toggle Live GPU Preview Stage Slate"
                onClick={() => setStageSlateOpen((v) => !v)}
                className={slateButton(stageSlateOpen)}
              >
                <Tv className="h-3 w-3" />
                <span>Stage</span>
              </button>
              <button
                type="button"
                title="Toggle Selected Node Inspector Slate"
                onClick={() => setInspectorSlateOpen((v) => !v)}
                className={slateButton(inspectorSlateOpen)}
              >
                <SlidersHorizontal className="h-3 w-3" />
                <span>{selectedTitle && !selected?.def.isEntry ? `Edit: ${selectedTitle}` : 'Inspector'}</span>
              </button>
              <button
                type="button"
                title="Toggle Recipes Gallery Slate"
                onClick={() => setRecipesSlateOpen((v) => !v)}
                className={slateButton(recipesSlateOpen)}
              >
                <BookMarked className="h-3 w-3" />
                <span>Recipes</span>
              </button>
              <button
                type="button"
                onClick={() => setProblemsSlateOpen((v) => !v)}
                title={problems.length ? `${problems.length} problem${problems.length === 1 ? '' : 's'} in this graph` : 'No problems'}
                className={slateButton(problemsSlateOpen, problemErrors > 0)}
              >
                <AlertTriangle className="h-3 w-3" />
                <span>{problems.length}</span>
              </button>
            </div>
          }
          canvasOverlayExtra={
            <>
              <GraphCanvasSlate
                open={recipesSlateOpen}
                storageKey="seven.vfxSlate.recipes.v2"
                defaultCorner="top-left"
                title="VFX Recipes"
                tag={`${galleryItems.length}`}
                padded
                defaultWidth={320}
                defaultHeight={480}
                minWidth={260}
                zIndex={38}
                onClose={() => setRecipesSlateOpen(false)}
                actions={
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleNew}
                      title="New empty VFX graph"
                      className="inline-flex items-center gap-1 border border-line/50 px-1.5 py-0.5 text-[9.5px] font-semibold text-dim hover:border-accent hover:text-accent cursor-pointer"
                    >
                      <Plus className="h-2.5 w-2.5" />
                      <span>New</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDuplicate}
                      title="Clone current VFX graph"
                      className="inline-flex items-center gap-1 border border-line/50 px-1.5 py-0.5 text-[9.5px] font-semibold text-dim hover:border-accent hover:text-accent cursor-pointer"
                    >
                      <Copy className="h-2.5 w-2.5" />
                    </button>
                  </div>
                }
              >
                <VfxRecipeGallery
                  items={galleryItems}
                  activeId={openId}
                  onPick={handlePickGalleryItem}
                  onCopyDsl={(item) => void handleCopyGalleryRecipe(item)}
                  onDelete={(id) => {
                    void removeGraph(id).then(() => toast.info('VFX Prefab Deleted'))
                  }}
                />
              </GraphCanvasSlate>

              <GraphCanvasSlate
                open={stageSlateOpen}
                storageKey="seven.vfxSlate.stage.v2"
                defaultCorner="top-right"
                title={`Live Stage · ${previewNode ? (graph.nodes.find((n) => n.id === previewNode)?.label || vfxNodeRegistry.get(graph.nodes.find((n) => n.id === previewNode)?.kind ?? '')?.label || previewNode) : graph.name}`}
                tag={previewNode ? 'NODE' : 'OUT'}
                defaultWidth={440}
                defaultHeight={300}
                minWidth={340}
                zIndex={39}
                onClose={() => setStageSlateOpen(false)}
                actions={
                  <Segmented
                    value={previewMode}
                    onChange={(v) => setPreviewMode(v as 'selected' | 'output')}
                    options={[
                      { value: 'selected', label: 'Node' },
                      { value: 'output', label: 'Out' }
                    ]}
                  />
                }
              >
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/35 tone-well-70 px-2.5 py-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button size="sm" variant="primary" icon={<Play />} onClick={() => playPreview()} title="Fire VFX Root [Start]">
                        Start
                      </Button>
                      <Button size="sm" variant="secondary" icon={<Square />} onClick={() => fireLiveEvent('stop')} title="Fire VFX Root [Stop] (drains looping layers)">
                        Stop
                      </Button>
                      <Button size="sm" variant="ghost" icon={<Zap />} onClick={() => fireLiveEvent('impact')} title="Fire VFX Root [Impact] on active instance">
                        Impact
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => hostRef.current?.clear()} title="Clear all active particles immediately">
                        Clear
                      </Button>
                      {customEvents.map((ev) => (
                        <Button key={ev} size="sm" variant="secondary" icon={<Zap />} onClick={() => fireLiveEvent(ev)} title={`Fire "${ev}" event on active VFX instance`}>
                          {ev}
                        </Button>
                      ))}
                    </div>
                    <Segmented
                      value={testMode}
                      options={[
                        { value: 'stationary', label: 'Click Spawn' },
                        { value: 'throw', label: 'Drag Throw' }
                      ]}
                      onChange={(v) => setTestMode(v as 'stationary' | 'throw')}
                    />
                  </div>
                  <div ref={stageRef} onPointerDown={handleStagePointerDown} className="relative min-h-0 flex-1 overflow-hidden bg-bg cursor-crosshair select-none">
                    <div
                      className="pointer-events-none absolute inset-0 opacity-20"
                      style={{
                        backgroundImage:
                          'linear-gradient(to right, var(--color-line) 1px, transparent 1px), linear-gradient(to bottom, var(--color-line) 1px, transparent 1px)',
                        backgroundSize: '32px 32px'
                      }}
                    />
                    <PixiVfxHost ref={hostRef} onStats={setStats} />
                    {dragLine && (
                      <svg className="pointer-events-none absolute inset-0 h-full w-full">
                        <line x1={dragLine.x0} y1={dragLine.y0} x2={dragLine.x1} y2={dragLine.y1} stroke="var(--color-accent)" strokeWidth={2} strokeDasharray="6 4" />
                        <circle cx={dragLine.x0} cy={dragLine.y0} r={5} fill="var(--color-accent)" />
                        <circle cx={dragLine.x1} cy={dragLine.y1} r={6} fill="none" stroke="var(--color-tint-cyan)" strokeWidth={2} />
                      </svg>
                    )}
                    <div className="pointer-events-none absolute bottom-1.5 left-2.5 font-ui text-[10px] text-faint">
                      <Crosshair className="mr-1 inline h-3 w-3 text-accent" />
                      {testMode === 'stationary'
                        ? 'Click anywhere to spawn · Drag top edge to resize Stage · Click title bar to collapse'
                        : 'Drag Origin → Target to test flight, trails & onImpact layers/sub-emitters'}
                    </div>
                  </div>
                </div>
              </GraphCanvasSlate>

              <GraphCanvasSlate
                open={inspectorSlateOpen}
                storageKey="seven.vfxSlate.inspector.v2"
                defaultCorner="bottom-left"
                title={inspectorTitle}
                tag={inspectorTag}
                padded
                defaultWidth={340}
                defaultHeight={400}
                minWidth={300}
                zIndex={40}
                onClose={() => setInspectorSlateOpen(false)}
                actions={
                  selected && !selected.def.isEntry ? (
                    <div className="flex items-center gap-1">
                      {savedNodeDefaults[selected.node.kind] && (
                        <button
                          type="button"
                          onClick={handleClearNodeDefaults}
                          title="Reset saved default values for this node type"
                          className="inline-flex items-center gap-1 border border-line/50 px-1.5 py-0.5 text-[9.5px] font-semibold text-dim hover:border-alert hover:text-alert cursor-pointer"
                        >
                          <RotateCcw className="h-2.5 w-2.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleSaveNodeDefaults}
                        title="Save current node values as default for new nodes of this type"
                        className="inline-flex items-center gap-1 border border-line/50 px-1.5 py-0.5 text-[9.5px] font-semibold text-dim hover:border-accent hover:text-accent cursor-pointer"
                      >
                        <Pin className="h-2.5 w-2.5" />
                        <span>Keep</span>
                      </button>
                    </div>
                  ) : null
                }
              >
                {selected ? (
                  <div className="flex flex-col gap-3">
                    {selected.def.isEntry && (
                      <div className="flex flex-col gap-2 border-b border-line/35 pb-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-[9px] font-bold caps-8 text-dim">Category</span>
                          <BrowsePick
                            value={graph.category ?? 'spell'}
                            placeholder="Category"
                            onChange={(v) => setGraph((prev) => ({ ...prev, category: (v ?? 'spell') as VfxCategory }), 'Set VFX category')}
                            options={[
                              { value: 'spell', label: 'Spell', group: 'Category' },
                              { value: 'combat', label: 'Combat', group: 'Category' },
                              { value: 'weather', label: 'Weather', group: 'Category' },
                              { value: 'ambient', label: 'Ambient', group: 'Category' },
                              { value: 'screen', label: 'Screen', group: 'Category' },
                              { value: 'prop', label: 'Prop', group: 'Category' }
                            ]}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-[9px] font-bold caps-8 text-dim">Space</span>
                          <Segmented
                            value={graph.space ?? 'world'}
                            onChange={(v) => setGraph((prev) => ({ ...prev, space: v as VfxSpace }), 'Set VFX space')}
                            options={[
                              { value: 'world', label: 'World' },
                              { value: 'projectile', label: 'Projectile' },
                              { value: 'screen', label: 'Screen' }
                            ]}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-[9px] font-bold caps-8 text-dim">Warmup (ms)</span>
                          <ScrubNumber
                            value={graph.warmupMs ?? 0}
                            onChange={(v) => setGraph((prev) => ({ ...prev, warmupMs: Math.max(0, Math.round(v)) }), 'Set VFX warmup', 'vfx:warmup')}
                            min={0}
                            max={6000}
                            step={50}
                          />
                        </div>
                        {(graph.space ?? 'world') === 'screen' && (
                          <OptionTile
                            icon={<Sparkles className="h-3.5 w-3.5" />}
                            title="Atmosphere Preset"
                            hint="Offer in the full-screen Atmosphere picker"
                            checked={Boolean(graph.atmosphere)}
                            onChange={(checked) => setGraph((prev) => ({ ...prev, atmosphere: checked || undefined }), 'Toggle atmosphere preset')}
                          />
                        )}
                      </div>
                    )}
                    {selected.def.description && <p className="text-[10.5px] leading-snug text-dim">{selected.def.description}</p>}
                    <ExtensionSchemaInspector fields={selected.fields} values={selected.values} onChange={selected.patch} onReset={selected.reset} />
                  </div>
                ) : (
                  <div className="flex h-full items-center justify-center p-4 text-center text-[11px] text-dim">
                    Select any node in the graph to inspect its parameters, or right-click the canvas to add nodes.
                  </div>
                )}
              </GraphCanvasSlate>

              <GraphCanvasSlate
                open={problemsSlateOpen}
                storageKey="seven.vfxSlate.problems.v2"
                defaultCorner="bottom-right"
                title="Graph Problems"
                tag={`${problems.length}`}
                padded
                defaultWidth={420}
                defaultHeight={200}
                minWidth={300}
                zIndex={41}
                onClose={() => setProblemsSlateOpen(false)}
              >
                <GraphProblemsPanel problems={problems} selectedNodeId={selectedNodeId} onSelectNode={setSelectedNodeId} onFix={applyFix} />
              </GraphCanvasSlate>
            </>
          }
        />
        </GraphSlateStackProvider>
      </div>
    </div>
  )
}

interface VfxStudioSession {
  initialPrefabId?: string | null
  onSelectSaved?: (prefabId: string) => void
}

const useVfxStudioOverlay = create<{ session: VfxStudioSession | null }>(() => ({
  session: null
}))

/** Opens VFX Studio strictly inside the main workspace container (never covering TitleBar or Taskbar!). */
export function openVfxStudio(opts: VfxStudioSession = {}): void {
  useVfxStudioOverlay.setState({ session: opts })
}

export function closeVfxStudio(): void {
  useVfxStudioOverlay.setState({ session: null })
}

/**
 * Top-level workspace host rendered strictly inside `<main id="seven-main-workspace">`,
 * above the active view and strictly below `TitleBar` and `Taskbar`.
 * Automatically dismisses if the user switches tabs in the main navbar.
 */
export function VfxStudioHost() {
  const session = useVfxStudioOverlay((s) => s.session)
  const view = useApp((s) => s.view)
  const prevViewRef = useRef(view)

  useEffect(() => {
    if (prevViewRef.current !== view && session) {
      closeVfxStudio()
    }
    prevViewRef.current = view
  }, [view, session])

  if (!session) return null
  return (
    <div className="absolute inset-0 z-[60] flex flex-col overflow-hidden bg-bg">
      <VfxStudioView
        initialPrefabId={session.initialPrefabId}
        onSelectSaved={session.onSelectSaved}
        onClose={closeVfxStudio}
      />
    </div>
  )
}

/** Workspace-bounded portal wrapper (never covers TitleBar or Taskbar). */
export function VfxStudioOverlay({
  open,
  initialPrefabId,
  onSelectSaved,
  onClose
}: {
  open: boolean
  initialPrefabId?: string | null
  onSelectSaved?: (prefabId: string) => void
  onClose: () => void
}) {
  if (!open) return null
  const host = typeof document !== 'undefined' ? document.getElementById('seven-main-workspace') : null
  if (!host) return null
  return createPortal(
    <div className="absolute inset-0 z-[60] flex flex-col overflow-hidden bg-bg">
      <VfxStudioView initialPrefabId={initialPrefabId} onSelectSaved={onSelectSaved} onClose={onClose} />
    </div>,
    host
  )
}
