import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'
import { useApp } from '../../store/app'
import {
  ArrowLeft,
  Crosshair,
  Download,
  Flame,
  GitBranch,
  Layers,
  Music,
  Play,
  Save,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Tv,
  Upload,
  Wind,
  Zap
} from 'lucide-react'
import {
  createDefaultAudioLayer,
  createDefaultEmitterLayer,
  createDefaultLightLayer,
  createDefaultRibbonLayer,
  createDefaultScreenFxLayer,
  createDefaultVfxPrefab,
  type VfxLayerDef,
  type VfxLayerTriggerEvent,
  type VfxPrefab,
  type VfxSubEmitterEvent,
  type VfxSubEmitterRef
} from '@shared/vfx'
import { cn } from '../../lib/cn'
import { useCommandHistory } from '../../lib/commandHistory'
import { useEscapeLayer } from '../../lib/escape'
import { toast } from '../../store/toasts'
import { ensureVfxPrefabStoreLoaded, useVfxPrefabStore } from '../../store/vfxPrefabs'
import { PixiVfxHost, type VfxEngineStats, type VfxHostHandle } from '../../vfx'
import type { Point2D } from '../canvasEditor'
import {
  GraphCanvasSlate,
  GraphSlateStackProvider,
  NodeGraphEditor,
  type GraphEdgeItem,
  type GraphNodeItem,
  type GraphNodeTemplate,
  type GraphPort,
  type GraphPortTone
} from '../nodeGraph'
import { openPortableExport, openPortableImportFromFiles } from '../portability/portabilityStore'
import { Button, Segmented } from '../ui'
import { VfxInspectorPanels } from './VfxInspectorPanels'
import { VfxLibraryPanel } from './VfxLibraryPanel'
import { VfxSpriteThumb, type VfxSpriteSelection } from './VfxSpritePicker'

const ROOT_NODE_ID = '__vfx_root__'

const LAYER_TONE: Record<string, GraphPortTone> = {
  particle_emitter: 'accent',
  ribbon_trail: 'cyan',
  light_glow: 'ok',
  audio_cue: 'default',
  screen_fx: 'alert'
}

const VALID_TRIGGER_PORTS = new Set<string>(['onSpawn', 'onTravel', 'onImpact', 'onEnd'])
const VALID_SUB_PORTS = new Set<string>(['onSpawn', 'onTravel', 'onImpact', 'onParticleDeath', 'onEnd'])

type VfxGraphNodeData =
  | { kind: 'root' }
  | { kind: 'layer'; layer: VfxLayerDef }
  | { kind: 'sub'; sub: VfxSubEmitterRef }

/**
 * Full-Viewport Node-Graph VFX Studio built on Seven's `NodeGraphEditor` + `GraphCanvasSlate`
 * pattern (identical to the Storyboard Node Editor):
 * - Full-canvas multi-output node graph (Prefab Root + Layers + Sub-Emitters, layer chaining,
 *   per-emitter `onParticleDeath` & `onEnd` outputs, drag-wire connect & wire-drop spawn).
 * - Dockable, floatable, resizable, header-collapsible Slates (`Library`, `Stage`, `Inspector`)
 *   toggled directly from `.shell-slate` buttons in `toolbarExtra`.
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
  const prefabs = useVfxPrefabStore((s) => s.prefabs)
  const savePrefab = useVfxPrefabStore((s) => s.save)
  const removePrefab = useVfxPrefabStore((s) => s.remove)

  const [selectedId, setSelectedId] = useState<string>(() => initialPrefabId || 'fireball')
  const [draft, setDraft] = useState<VfxPrefab>(() => {
    const found = useVfxPrefabStore.getState().resolve(initialPrefabId || 'fireball')
    return structuredClone(found ?? createDefaultVfxPrefab({ name: 'Custom Effect' }))
  })
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(ROOT_NODE_ID)
  const [nodePositions, setNodePositions] = useState<Record<string, Point2D>>({})

  // Dockable, resizable, collapsible Slates (same architecture as StoryboardGraphEditor)
  const [librarySlateOpen, setLibrarySlateOpen] = useState(true)
  const [inspectorSlateOpen, setInspectorSlateOpen] = useState(true)
  const [stageSlateOpen, setStageSlateOpen] = useState(true)

  const [testMode, setTestMode] = useState<'stationary' | 'throw'>('throw')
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
  const history = useCommandHistory(`vfx-studio:${selectedId}`)

  useEffect(() => {
    ensureVfxPrefabStoreLoaded()
  }, [])

  useEffect(() => {
    if (!initialPrefabId) return
    const found = useVfxPrefabStore.getState().resolve(initialPrefabId)
    if (found) {
      const clone = structuredClone(found)
      setSelectedId(clone.id)
      setDraft(clone)
      setSelectedNodeId(ROOT_NODE_ID)
      setNodePositions({})
    }
  }, [initialPrefabId])

  const commitDraft = useCallback(
    (next: VfxPrefab, label: string, mergeKey?: string) => {
      const before = structuredClone(draft)
      const after = structuredClone(next)
      history.execute({
        label,
        mergeKey,
        execute: () => setDraft(structuredClone(after)),
        undo: () => setDraft(structuredClone(before))
      })
    },
    [draft, history]
  )

  const patchDraft = (patch: Partial<VfxPrefab>, label = 'Edit prefab', mergeKey?: string) => {
    commitDraft({ ...draft, ...patch }, label, mergeKey)
  }

  const patchLayer = (layerId: string, patch: Partial<VfxLayerDef>, label = 'Edit layer', mergeKey?: string) => {
    commitDraft(
      {
        ...draft,
        layers: draft.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l))
      },
      label,
      mergeKey
    )
  }

  const patchSub = (subId: string, patch: Partial<VfxSubEmitterRef>, label = 'Edit sub-emitter', mergeKey?: string) => {
    commitDraft(
      {
        ...draft,
        subEmitters: (draft.subEmitters ?? []).map((s) => (s.id === subId ? { ...s, ...patch } : s))
      },
      label,
      mergeKey
    )
  }

  const playPreview = useCallback(
    (origin?: { x: number; y: number }, target?: { x: number; y: number }) => {
      const host = hostRef.current
      if (!host) return
      const { width, height } = host.getSize()
      if (draft.looping) host.clear()
      const isProj =
        draft.space === 'projectile' ||
        draft.motion?.kind === 'linear' ||
        draft.motion?.kind === 'arc' ||
        draft.motion?.kind === 'beam'
      const start = origin ?? (isProj ? { x: width * 0.16, y: height * 0.56 } : { x: width * 0.5, y: height * 0.52 })
      const end = target ?? (isProj ? { x: width * 0.84, y: height * 0.44 } : undefined)
      host.playPrefab(draft, { origin: start, ...(end ? { target: end } : {}) })
    },
    [draft]
  )

  useEffect(() => {
    if (!draft.looping || !stageSlateOpen) return
    const timer = setTimeout(() => playPreview(), 90)
    return () => clearTimeout(timer)
  }, [draft, stageSlateOpen, playPreview])

  const selectPrefab = (p: VfxPrefab) => {
    hostRef.current?.clear()
    const clone = structuredClone(p)
    setSelectedId(clone.id)
    setDraft(clone)
    setSelectedNodeId(ROOT_NODE_ID)
    setNodePositions({})
  }

  const handleNew = () => {
    hostRef.current?.clear()
    const fresh = createDefaultVfxPrefab({ name: `Custom VFX ${prefabs.length + 1}` })
    setSelectedId(fresh.id)
    setDraft(fresh)
    setSelectedNodeId(ROOT_NODE_ID)
    setNodePositions({})
  }

  const handleDuplicate = () => {
    const copy: VfxPrefab = {
      ...structuredClone(draft),
      id: `vfx_${Date.now().toString(36)}`,
      name: `${draft.name} Copy`,
      builtin: undefined,
      updatedAt: Date.now()
    }
    setSelectedId(copy.id)
    setDraft(copy)
    setSelectedNodeId(ROOT_NODE_ID)
  }

  const handleSave = async () => {
    const saved = await savePrefab(draft, draft.builtin ? null : selectedId)
    setSelectedId(saved.id)
    setDraft(structuredClone(saved))
    toast.success('VFX Prefab Saved', `"${saved.name}" saved to vault.`)
    onSelectSaved?.(saved.id)
    return saved
  }

  const handleExport = async () => {
    const saved = await savePrefab(draft, draft.builtin ? null : selectedId)
    setSelectedId(saved.id)
    setDraft(structuredClone(saved))
    openPortableExport({
      items: [{ kind: 'vfx', id: saved.id, title: saved.name }]
    })
  }

  const handleDelete = async () => {
    if (draft.builtin) return
    await removePrefab(draft.id)
    toast.info('VFX Prefab Deleted', `"${draft.name}" removed.`)
    const fb = useVfxPrefabStore.getState().prefabs[0]
    if (fb) selectPrefab(fb)
  }

  // Build real multi-output Graph Nodes (Root + Layers with live outputs + Sub-Emitters)
  const graphNodes = useMemo<GraphNodeItem<VfxGraphNodeData>[]>(() => {
    const rootPos = nodePositions[ROOT_NODE_ID] ?? { x: 80, y: 120 }
    const out: GraphNodeItem<VfxGraphNodeData>[] = [
      {
        id: ROOT_NODE_ID,
        title: draft.name || 'VFX Prefab',
        subtitle: `${draft.category} · ${draft.looping ? 'looping' : `${draft.durationMs}ms`}${draft.motion ? ` · ${draft.motion.kind}` : ''}`,
        badge: 'PREFAB',
        accentTone: 'accent',
        x: rootPos.x,
        y: rootPos.y,
        width: 248,
        isEntry: true,
        outputs: [
          { id: 'onSpawn', label: 'onSpawn', tone: 'accent' },
          { id: 'onTravel', label: 'onTravel', tone: 'cyan' },
          { id: 'onImpact', label: 'onImpact', tone: 'alert' },
          { id: 'onEnd', label: 'onEnd', tone: 'ok' }
        ],
        data: { kind: 'root' }
      }
    ]

    draft.layers.forEach((layer, i) => {
      const id = `layer:${layer.id}`
      const defaultCol = layer.afterLayerId ? 740 : 420
      const pos = nodePositions[id] ?? { x: defaultCol, y: 40 + i * 145 }
      const layerOutputs: GraphPort[] =
        layer.kind === 'particle_emitter'
          ? [
              { id: 'onParticleDeath', label: 'onParticleDeath', tone: 'cyan' },
              { id: 'onEnd', label: 'onEnd', tone: 'ok' }
            ]
          : [{ id: 'onEnd', label: 'onEnd', tone: 'ok' }]

      out.push({
        id,
        title: layer.name,
        subtitle:
          layer.kind === 'particle_emitter'
            ? `${layer.customTileCrop ? 'Tilesheet' : layer.customAssetId ? 'Custom' : (layer.sprite ?? 'soft_orb')} · ${layer.ratePerSec ?? 0}/s`
            : layer.kind === 'light_glow'
              ? `Radius ${layer.lightRadius ?? 110}px · ${(layer.lightIntensity ?? 0.65).toFixed(2)}`
              : layer.kind === 'ribbon_trail'
                ? `Width ${layer.ribbonWidth ?? 16}px · Len ${layer.ribbonLength ?? 14}`
                : layer.kind === 'screen_fx'
                  ? layer.screenImpactId ?? 'shake_light'
                  : layer.sfx?.trackId || 'Audio cue',
        badge: layer.detached
          ? 'DETACHED'
          : layer.enabled === false
            ? 'MUTED'
            : layer.kind.replace('_', ' ').toUpperCase(),
        accentTone: layer.detached ? 'default' : (LAYER_TONE[layer.kind] ?? 'default'),
        x: pos.x,
        y: pos.y,
        width: 236,
        bodyHeight: layer.kind === 'particle_emitter' ? 44 : 26,
        outputs: layerOutputs,
        data: { kind: 'layer', layer }
      })
    })

    ;(draft.subEmitters ?? []).forEach((sub, i) => {
      const id = `sub:${sub.id}`
      const targetPrefab = prefabs.find((p) => p.id === sub.prefabId)
      const defaultCol = sub.sourceLayerId ? 760 : 420
      const pos =
        nodePositions[id] ?? {
          x: defaultCol,
          y: Math.max(220, 60 + draft.layers.length * 145) + i * 118
        }
      out.push({
        id,
        title: targetPrefab?.name ?? sub.prefabId,
        subtitle: `${sub.detached ? 'detached' : sub.event} · scale ${(sub.scale ?? 1).toFixed(1)}×`,
        badge: sub.detached ? 'DETACHED' : 'SUB-EMITTER',
        accentTone: sub.detached ? 'default' : sub.event === 'onImpact' ? 'alert' : 'cyan',
        x: pos.x,
        y: pos.y,
        width: 232,
        bodyHeight: 26,
        outputs: [],
        data: { kind: 'sub', sub }
      })
    })

    return out
  }, [draft, nodePositions, prefabs])

  // Real graph edges reflecting Root -> Layer, Layer -> Layer chaining, Root -> Sub, and Layer -> Sub!
  const graphEdges = useMemo<GraphEdgeItem[]>(() => {
    const out: GraphEdgeItem[] = []
    const layerIds = new Set(draft.layers.map((l) => l.id))

    for (const layer of draft.layers) {
      if (layer.detached) continue
      if (layer.afterLayerId && layerIds.has(layer.afterLayerId)) {
        out.push({
          id: `e_layer_${layer.id}`,
          fromNodeId: `layer:${layer.afterLayerId}`,
          fromPort: 'onEnd',
          toNodeId: `layer:${layer.id}`,
          label: 'then'
        })
      } else {
        const port = layer.triggerEvent ?? (layer.kind === 'ribbon_trail' ? 'onTravel' : 'onSpawn')
        out.push({
          id: `e_layer_${layer.id}`,
          fromNodeId: ROOT_NODE_ID,
          fromPort: port,
          toNodeId: `layer:${layer.id}`
        })
      }
    }

    for (const sub of draft.subEmitters ?? []) {
      if (sub.detached) continue
      const fromLayer = sub.sourceLayerId && layerIds.has(sub.sourceLayerId) ? `layer:${sub.sourceLayerId}` : null
      const fallbackEmitter =
        !fromLayer && sub.event === 'onParticleDeath'
          ? draft.layers.find((l) => l.kind === 'particle_emitter')
          : null
      out.push({
        id: `e_sub_${sub.id}`,
        fromNodeId: fromLayer ?? (fallbackEmitter ? `layer:${fallbackEmitter.id}` : ROOT_NODE_ID),
        fromPort: sub.event,
        toNodeId: `sub:${sub.id}`,
        label: sub.event
      })
    }
    return out
  }, [draft.layers, draft.subEmitters])

  const templates = useMemo<GraphNodeTemplate[]>(() => {
    const layerTemplates: GraphNodeTemplate[] = [
      { kind: 'layer:particle_emitter', group: 'Layers', label: 'Particle Emitter', description: 'GPU pooled particles with sprite picker & forces', tone: 'accent', icon: <Flame className="h-3.5 w-3.5" /> },
      { kind: 'layer:ribbon_trail', group: 'Layers', label: 'Ribbon Trail', description: 'Tapered additive motion streak', tone: 'cyan', icon: <Wind className="h-3.5 w-3.5" /> },
      { kind: 'layer:light_glow', group: 'Layers', label: 'Point Glow / Light', description: 'Soft flickering additive glow', tone: 'ok', icon: <Sun className="h-3.5 w-3.5" /> },
      { kind: 'layer:audio_cue', group: 'Layers', label: 'Audio / SFX Cue', description: 'Timed sound effect cue', tone: 'default', icon: <Music className="h-3.5 w-3.5" /> },
      { kind: 'layer:screen_fx', group: 'Layers', label: 'Screen / Camera Impact', description: 'Camera shake, flash, lightning, zoom punch', tone: 'alert', icon: <Zap className="h-3.5 w-3.5" /> }
    ]
    const subTemplates: GraphNodeTemplate[] = prefabs.map((p) => ({
      kind: `sub:${p.id}`,
      group: 'Sub-Emitters',
      subgroup: p.category,
      label: p.name,
      description: `Spawn "${p.name}" on lifecycle event`,
      tone: 'cyan',
      icon: <GitBranch className="h-3.5 w-3.5" />
    }))
    return [...layerTemplates, ...subTemplates]
  }, [prefabs])

  const handleAddNode = (kind: string, at: Point2D, autoConnectFrom?: { fromNodeId: string; fromPort: string }) => {
    if (kind.startsWith('layer:')) {
      const layerKind = kind.slice(6)
      const baseLayer =
        layerKind === 'ribbon_trail'
          ? createDefaultRibbonLayer('Motion Trail')
          : layerKind === 'light_glow'
            ? createDefaultLightLayer('Point Glow')
            : layerKind === 'audio_cue'
              ? createDefaultAudioLayer('Sound Cue')
              : layerKind === 'screen_fx'
                ? createDefaultScreenFxLayer('Camera Impact')
                : createDefaultEmitterLayer('Particles')

      const layer: VfxLayerDef = { ...baseLayer }
      if (autoConnectFrom) {
        if (autoConnectFrom.fromNodeId.startsWith('layer:')) {
          layer.afterLayerId = autoConnectFrom.fromNodeId.slice(6)
          layer.triggerEvent = undefined
        } else if (VALID_TRIGGER_PORTS.has(autoConnectFrom.fromPort)) {
          layer.triggerEvent = autoConnectFrom.fromPort as VfxLayerTriggerEvent
        }
      }
      const nodeId = `layer:${layer.id}`
      setNodePositions((prev) => ({ ...prev, [nodeId]: at }))
      commitDraft({ ...draft, layers: [...draft.layers, layer] }, `Add ${layer.name}`)
      setSelectedNodeId(nodeId)
      setInspectorSlateOpen(true)
      return nodeId
    }

    if (kind.startsWith('sub:')) {
      const prefabId = kind.slice(4)
      const sourceLayerId = autoConnectFrom?.fromNodeId.startsWith('layer:')
        ? autoConnectFrom.fromNodeId.slice(6)
        : undefined
      const ev: VfxSubEmitterEvent =
        autoConnectFrom && VALID_SUB_PORTS.has(autoConnectFrom.fromPort)
          ? (autoConnectFrom.fromPort as VfxSubEmitterEvent)
          : sourceLayerId
            ? 'onParticleDeath'
            : 'onImpact'
      const sub: VfxSubEmitterRef = {
        id: `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 4)}`,
        event: ev,
        prefabId,
        ...(sourceLayerId ? { sourceLayerId } : {}),
        scale: 1
      }
      const nodeId = `sub:${sub.id}`
      setNodePositions((prev) => ({ ...prev, [nodeId]: at }))
      commitDraft({ ...draft, subEmitters: [...(draft.subEmitters ?? []), sub] }, `Add sub-emitter`)
      setSelectedNodeId(nodeId)
      setInspectorSlateOpen(true)
      return nodeId
    }
    return undefined
  }

  // Genuine graph connecting: Root -> Layer, Layer -> Layer chaining, Root -> Sub, Layer -> Sub!
  const handleConnect = (fromNodeId: string, fromPort: string, toNodeId: string) => {
    if (fromNodeId === toNodeId) return

    if (toNodeId.startsWith('layer:')) {
      const targetLayerId = toNodeId.slice(6)
      if (fromNodeId === ROOT_NODE_ID && VALID_TRIGGER_PORTS.has(fromPort)) {
        patchLayer(
          targetLayerId,
          {
            triggerEvent: fromPort as VfxLayerTriggerEvent,
            afterLayerId: undefined,
            detached: undefined,
            enabled: true
          },
          `Wire layer to ${fromPort}`
        )
        return
      }
      if (fromNodeId.startsWith('layer:')) {
        const sourceLayerId = fromNodeId.slice(6)
        if (sourceLayerId === targetLayerId) return
        patchLayer(
          targetLayerId,
          {
            afterLayerId: sourceLayerId,
            triggerEvent: undefined,
            detached: undefined,
            enabled: true
          },
          `Chain layer after ${sourceLayerId}`
        )
      }
      return
    }

    if (toNodeId.startsWith('sub:')) {
      const subId = toNodeId.slice(4)
      if (!VALID_SUB_PORTS.has(fromPort)) return
      const sourceLayerId = fromNodeId.startsWith('layer:') ? fromNodeId.slice(6) : undefined
      patchSub(
        subId,
        {
          event: fromPort as VfxSubEmitterEvent,
          sourceLayerId,
          detached: undefined
        },
        `Wire sub-emitter to ${fromPort}`
      )
    }
  }

  // Disconnecting detaches the wire without destroying your node so you can rewire freely!
  const handleDisconnect = (edgeId: string) => {
    if (edgeId.startsWith('e_sub_')) {
      const subId = edgeId.slice(6)
      patchSub(subId, { detached: true, sourceLayerId: undefined }, 'Detach sub-emitter')
      return
    }
    if (edgeId.startsWith('e_layer_')) {
      const layerId = edgeId.slice(8)
      patchLayer(layerId, { detached: true, afterLayerId: undefined }, 'Detach layer')
    }
  }

  const handleDeleteNodes = (ids: readonly string[]) => {
    const layerIds = new Set(ids.filter((id) => id.startsWith('layer:')).map((id) => id.slice(6)))
    const subIds = new Set(ids.filter((id) => id.startsWith('sub:')).map((id) => id.slice(4)))
    if (!layerIds.size && !subIds.size) return
    commitDraft(
      {
        ...draft,
        layers: draft.layers
          .filter((l) => !layerIds.has(l.id))
          .map((l) => (l.afterLayerId && layerIds.has(l.afterLayerId) ? { ...l, afterLayerId: undefined } : l)),
        subEmitters: (draft.subEmitters ?? [])
          .filter((s) => !subIds.has(s.id))
          .map((s) => (s.sourceLayerId && layerIds.has(s.sourceLayerId) ? { ...s, sourceLayerId: undefined } : s))
      },
      'Delete VFX nodes'
    )
    if (selectedNodeId && ids.includes(selectedNodeId)) setSelectedNodeId(ROOT_NODE_ID)
  }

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

  const selectedLayer = selectedNodeId?.startsWith('layer:')
    ? draft.layers.find((l) => l.id === selectedNodeId.slice(6)) ?? null
    : null
  const selectedSub = selectedNodeId?.startsWith('sub:')
    ? (draft.subEmitters ?? []).find((s) => s.id === selectedNodeId.slice(4)) ?? null
    : null

  const handleApplySpriteFromLibrary = (sel: VfxSpriteSelection) => {
    const target =
      selectedLayer && selectedLayer.kind === 'particle_emitter'
        ? selectedLayer
        : draft.layers.find((l) => l.kind === 'particle_emitter')
    if (!target) {
      toast.info('No Particle Emitter', 'Add a Particle Emitter node first to apply a sprite.')
      return
    }
    patchLayer(
      target.id,
      {
        ...(sel.sprite ? { sprite: sel.sprite } : {}),
        customAssetId: sel.customAssetId,
        customTileCrop: sel.customTileCrop
      },
      'Apply library sprite'
    )
    setSelectedNodeId(`layer:${target.id}`)
    toast.success('Sprite Applied', `Updated sprite on "${target.name}".`)
  }

  const inspectorTitle = selectedLayer
    ? selectedLayer.name
    : selectedSub
      ? `Sub: ${prefabs.find((p) => p.id === selectedSub.prefabId)?.name ?? selectedSub.prefabId}`
      : draft.name || 'Prefab Settings'
  const inspectorTag = selectedLayer
    ? selectedLayer.kind.replace('_', ' ').toUpperCase()
    : selectedSub
      ? 'SUB-EMITTER'
      : 'PREFAB'

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-bg">
      {/* Slim Studio Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/50 tone-panel-90 px-3 py-1.5">
        <div className="flex items-center gap-2">
          {onClose && (
            <Button size="sm" variant="ghost" icon={<ArrowLeft />} onClick={onClose}>
              Back
            </Button>
          )}
          <Sparkles className="h-4 w-4 text-accent" />
          <span className="font-display text-[13px] font-bold text-ink">VFX Studio</span>
          <span className="font-ui text-[11px] text-dim">— {draft.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="border border-line/45 tone-well-70 px-2 py-0.5 font-data text-[10px] text-dim">
            {stats.fps} fps · {stats.activeParticles}/{stats.maxParticles} pts · pool {stats.pooledParticles}
          </span>
          <Button size="sm" variant="secondary" icon={<Play />} onClick={() => { setStageSlateOpen(true); playPreview() }}>
            Test
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Upload />}
            title="Import VFX Prefab Card (.png), JSON, or Bundle (.sevenpack)"
            onClick={() => void openPortableImportFromFiles('vfx')}
          >
            Import
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Download />}
            title="Export VFX Prefab (with sprites, tilesheets, audio & sub-emitters) as Card or Bundle"
            onClick={() => void handleExport()}
          >
            Export
          </Button>
          <Button size="sm" variant="primary" icon={<Save />} onClick={() => void handleSave()}>
            Save Prefab
          </Button>
        </div>
      </header>

      {/* Full-Viewport NodeGraphEditor with Dockable / Resizable / Collapsible GraphCanvasSlates */}
      <div className="min-h-0 flex-1">
        <NodeGraphEditor<VfxGraphNodeData>
          editorId="vfx-studio-graph"
          nodes={graphNodes}
          edges={graphEdges}
          entryNodeId={ROOT_NODE_ID}
          templates={templates}
          selectedNodeId={selectedNodeId}
          onSelectNode={(id) => {
            setSelectedNodeId(id)
            if (id) setInspectorSlateOpen(true)
          }}
          onMoveNodes={(pos) => setNodePositions((prev) => ({ ...prev, ...pos }))}
          onConnect={handleConnect}
          onDisconnect={handleDisconnect}
          onAddNode={handleAddNode}
          onDeleteNodes={handleDeleteNodes}
          onNodeDoubleClick={(node) => {
            const d = node.data
            if (d.kind === 'sub') {
              const target = prefabs.find((p) => p.id === d.sub.prefabId)
              if (target) selectPrefab(target)
            } else {
              setInspectorSlateOpen(true)
            }
          }}
          renderNodeBody={(item) => {
            if (item.data.kind !== 'layer' || item.data.layer.kind !== 'particle_emitter') return null
            const l = item.data.layer
            return (
              <div className="flex items-center gap-2">
                <VfxSpriteThumb
                  sprite={l.sprite ?? 'soft_orb'}
                  customAssetId={l.customAssetId}
                  customTileCrop={l.customTileCrop}
                  size={28}
                />
                <div className="flex min-w-0 flex-1 flex-col leading-tight">
                  <span className="truncate font-data text-[10px] text-ink">
                    {l.ratePerSec ?? 0}/s · {l.bursts?.[0]?.count ? `burst ${l.bursts[0].count}` : 'continuous'}
                  </span>
                  <span className="truncate font-ui text-[9.5px] text-dim">
                    {l.shape?.kind ?? 'point'} · {l.behaviors?.length ?? 0} forces
                  </span>
                </div>
              </div>
            )
          }}
          toolbarExtra={
            <>
              <button
                type="button"
                title="Toggle Prefabs & Sprite Library Slate"
                onClick={() => setLibrarySlateOpen((v) => !v)}
                className={cn(
                  'shell-slate flex h-8 items-center gap-1.5 border-l-2 px-2.5 font-ui text-[11.5px] font-semibold cursor-pointer',
                  librarySlateOpen ? 'border-l-accent text-accent' : 'border-l-line text-dim hover:text-ink'
                )}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Library</span>
              </button>
              <button
                type="button"
                title="Toggle Live GPU Preview Stage Slate"
                onClick={() => setStageSlateOpen((v) => !v)}
                className={cn(
                  'shell-slate flex h-8 items-center gap-1.5 border-l-2 px-2.5 font-ui text-[11.5px] font-semibold cursor-pointer',
                  stageSlateOpen ? 'border-l-tint-cyan text-tint-cyan' : 'border-l-line text-dim hover:text-ink'
                )}
              >
                <Tv className="h-3.5 w-3.5" />
                <span>Stage</span>
              </button>
              <button
                type="button"
                title="Toggle Selected Node Inspector Slate"
                onClick={() => setInspectorSlateOpen((v) => !v)}
                className={cn(
                  'shell-slate flex h-8 items-center gap-1.5 border-l-2 px-2.5 font-ui text-[11.5px] font-semibold cursor-pointer',
                  inspectorSlateOpen ? 'border-l-accent text-accent' : 'border-l-line text-dim hover:text-ink'
                )}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{selectedLayer || selectedSub ? `Edit: ${inspectorTitle}` : 'Inspector'}</span>
              </button>
            </>
          }
          canvasOverlayExtra={
            <GraphSlateStackProvider>
              {/* Prefabs & Sprite Library Slate (Dockable Left / Right / Bottom / Float, Stackable, Resizable, Header-Collapsible) */}
              <GraphCanvasSlate
                open={librarySlateOpen}
                storageKey="seven.vfxSlate.library.v1"
                defaultDock="left"
                title="Prefabs & Sprites"
                tag="LIBRARY"
                defaultWidth={320}
                defaultHeight={520}
                minWidth={280}
                anchor="left"
                zIndex={38}
                onClose={() => setLibrarySlateOpen(false)}
              >
                <VfxLibraryPanel
                  prefabs={prefabs}
                  selectedId={selectedId}
                  draftBuiltin={Boolean(draft.builtin)}
                  hasTargetEmitter={Boolean(selectedLayer && selectedLayer.kind === 'particle_emitter')}
                  onSelectPrefab={selectPrefab}
                  onNew={handleNew}
                  onDuplicate={handleDuplicate}
                  onDelete={() => void handleDelete()}
                  onApplySprite={handleApplySpriteFromLibrary}
                />
              </GraphCanvasSlate>

              {/* Live GPU Preview Stage Slate (Dockable Bottom / Top / Float, Edge-Resizable, Header-Collapsible!) */}
              <GraphCanvasSlate
                open={stageSlateOpen}
                storageKey="seven.vfxSlate.stage.v1"
                defaultDock="bottom"
                title={`Live Stage — ${draft.name}`}
                tag="GPU PREVIEW"
                defaultWidth={680}
                defaultHeight={300}
                minWidth={360}
                anchor="center"
                zIndex={39}
                onClose={() => setStageSlateOpen(false)}
              >
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
                  <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line/35 tone-well-70 px-2.5 py-1">
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="primary" icon={<Play />} onClick={() => playPreview()}>
                        Play
                      </Button>
                      <Button size="sm" variant="ghost" icon={<Square />} onClick={() => hostRef.current?.clear()}>
                        Clear
                      </Button>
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
                  <div
                    ref={stageRef}
                    onPointerDown={handleStagePointerDown}
                    className="relative min-h-0 flex-1 overflow-hidden bg-bg cursor-crosshair select-none"
                  >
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
                        <line
                          x1={dragLine.x0}
                          y1={dragLine.y0}
                          x2={dragLine.x1}
                          y2={dragLine.y1}
                          stroke="var(--color-accent)"
                          strokeWidth={2}
                          strokeDasharray="6 4"
                        />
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

              {/* Tabbed Multi-Column Node Inspector Slate */}
              <GraphCanvasSlate
                open={inspectorSlateOpen}
                storageKey="seven.vfxSlate.inspector.v1"
                defaultDock="right"
                title={inspectorTitle}
                tag={inspectorTag}
                defaultWidth={430}
                defaultHeight={520}
                minWidth={340}
                anchor="right"
                zIndex={40}
                onClose={() => setInspectorSlateOpen(false)}
              >
                <VfxInspectorPanels
                  draft={draft}
                  prefabs={prefabs}
                  selectedLayer={selectedLayer}
                  selectedSub={selectedSub}
                  patchDraft={patchDraft}
                  patchLayer={patchLayer}
                  patchSub={patchSub}
                />
              </GraphCanvasSlate>
            </GraphSlateStackProvider>
          }
          history={history.canvasHistory}
        />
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

  useEscapeLayer(Boolean(session), closeVfxStudio)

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
  useEscapeLayer(open, onClose)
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
