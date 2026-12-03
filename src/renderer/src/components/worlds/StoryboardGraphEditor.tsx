import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  BookOpen,
  CloudRain,
  Film,
  Footprints,
  GitBranch,
  ImagePlus,
  MessageCircle,
  Play,
  Plus,
  ScrollText,
  Sparkles,
  Swords,
  Trash2,
  UserPlus,
  Wand2
} from 'lucide-react'
import { ZONE_MOOD_PRESETS, type ZoneMoodPreset } from '@shared/game/components'
import { describeMutation, WORLD_MUTATION_KINDS, type WorldMutation } from '@shared/game/mutations'
import {
  storyNodeOutputPorts,
  type Storyboard,
  type StoryboardTriggerMode,
  type StoryNode,
  type StoryNodeKind,
  type StoryScrollChoice
} from '@shared/game/storyboards'
import { BUILTIN_WEATHER_DEFS } from '@shared/game/weather'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { useApp } from '../../store/app'
import { toast } from '../../store/toasts'
import { AssetMedia } from '../pictures/AssetMedia'
import { openArtMenu } from '../play/stageVisuals'
import { usePlayMode } from '../play/state/playModeStore'
import { NodeGraphEditor, type GraphEdgeItem, type GraphNodeItem, type GraphNodeTemplate, type GraphPortTone } from '../nodeGraph'
import { BrowsePick, Button, EmptyState, confirmDelete } from '../ui'

const NODE_META: Record<
  StoryNodeKind,
  { label: string; description: string; tone: GraphPortTone; badge: string; icon: ReactNode }
> = {
  curtain: {
    label: 'Curtain',
    description: 'Fade to black, fade in, or title card beat.',
    tone: 'default',
    badge: 'CURTAIN',
    icon: <Film className="h-3.5 w-3.5" />
  },
  narration: {
    label: 'Narration',
    description: 'Illustrated full-screen comic narration beat.',
    tone: 'accent',
    badge: 'STORY',
    icon: <BookOpen className="h-3.5 w-3.5" />
  },
  story_scroll: {
    label: 'Story Scroll',
    description: 'WOTR illustrated multi-choice book page with skill checks.',
    tone: 'accent',
    badge: 'SCROLL',
    icon: <ScrollText className="h-3.5 w-3.5" />
  },
  character_setup: {
    label: 'Character Setup',
    description: 'Pick a preset or ask the DM to synthesize your hero.',
    tone: 'cyan',
    badge: 'HERO',
    icon: <UserPlus className="h-3.5 w-3.5" />
  },
  move_actor: {
    label: 'Move Actor',
    description: 'Walk an NPC or party member to a place or spot.',
    tone: 'cyan',
    badge: 'MOVE',
    icon: <Footprints className="h-3.5 w-3.5" />
  },
  dialogue: {
    label: 'Dialogue',
    description: 'Slide into Hades dialogue with a speaker.',
    tone: 'ok',
    badge: 'TALK',
    icon: <MessageCircle className="h-3.5 w-3.5" />
  },
  meta_event: {
    label: 'Meta-Event',
    description: 'Launch a faction confrontation scene.',
    tone: 'alert',
    badge: 'EVENT',
    icon: <Swords className="h-3.5 w-3.5" />
  },
  world_mutation: {
    label: 'World Mutation',
    description: 'Atomically mutate flags, places, NPCs, layers, or factions.',
    tone: 'ok',
    badge: 'MUTATE',
    icon: <Wand2 className="h-3.5 w-3.5" />
  },
  atmosphere: {
    label: 'Atmosphere',
    description: 'Change weather, MoodGlow light, audio, or clock.',
    tone: 'cyan',
    badge: 'MOOD',
    icon: <CloudRain className="h-3.5 w-3.5" />
  },
  branch: {
    label: 'Flag Branch',
    description: 'Split graph flow True / False on a story flag.',
    tone: 'default',
    badge: 'IF',
    icon: <GitBranch className="h-3.5 w-3.5" />
  }
}

const NODE_TEMPLATES: GraphNodeTemplate[] = (Object.keys(NODE_META) as StoryNodeKind[]).map((kind) => ({
  kind,
  label: NODE_META[kind].label,
  description: NODE_META[kind].description,
  tone: NODE_META[kind].tone,
  icon: NODE_META[kind].icon
}))

const TRIGGER_OPTIONS: { value: StoryboardTriggerMode; label: string; group: string }[] = [
  { value: 'manual', label: 'Manual / DM Tool', group: 'Triggers' },
  { value: 'new_save', label: 'New Save Opening', group: 'Triggers' },
  { value: 'enter_place', label: 'On Enter Place', group: 'Triggers' },
  { value: 'enter_region', label: 'On Enter Region', group: 'Triggers' },
  { value: 'on_flag', label: 'When Flag Set', group: 'Triggers' }
]

const CURTAIN_OPTIONS = [
  { value: 'fade_black', label: 'Fade to Black', group: 'Curtain' },
  { value: 'fade_in', label: 'Fade In', group: 'Curtain' },
  { value: 'hold', label: 'Hold Black Card', group: 'Curtain' }
]

const MOOD_OPTIONS = ZONE_MOOD_PRESETS.map((m) => ({ value: m, label: m, group: 'Mood' }))
const WEATHER_OPTIONS = BUILTIN_WEATHER_DEFS.map((w) => ({ value: w.id, label: w.label, group: 'Weather' }))
const MUTATION_KIND_OPTIONS = WORLD_MUTATION_KINDS.map((k) => ({ value: k, label: k.replace(/_/g, ' '), group: 'Mutations' }))

function defaultMutation(kind: WorldMutation['kind']): WorldMutation {
  if (kind === 'set_flag') return { kind, flag: 'story_flag', value: true }
  if (kind === 'clear_flag') return { kind, flag: 'story_flag' }
  if (kind === 'move_npc') return { kind, npcId: '', placeKey: '' }
  if (kind === 'set_npc_dead') return { kind, npcId: '', dead: true }
  if (kind === 'set_object_flag') return { kind, mapId: '', objectId: '', flag: 'opened', value: true }
  if (kind === 'toggle_map_layer') return { kind, mapId: '', layerId: '', visible: true }
  if (kind === 'update_place') return { kind, placeKey: '', now: '' }
  if (kind === 'update_region') return { kind, regionKey: '', summary: '' }
  if (kind === 'shift_faction') return { kind, factionId: '', powerDelta: 5 }
  if (kind === 'set_atmosphere') return { kind, weather: 'storm', moodPreset: 'storm', moodStrength: 0.4 }
  if (kind === 'grant_item') return { kind, itemId: '', quantity: 1, gold: 0 }
  if (kind === 'award_xp') return { kind, amount: 100, reason: 'Story milestone' }
  return { kind: 'activate_event', eventId: '' }
}

/**
 * Visual Storyboard & *Pathfinder: WOTR* Story Scroll Graph Editor
 * built directly on Seven's reusable `NodeGraphEditor` (`CanvasEditorShell` + `CanvasStage2D`).
 */
export function StoryboardGraphEditor({ worldId }: { worldId: string }) {
  const boards = useLive<Storyboard[]>(
    () => engine('storyboards.list', { world: worldId }).catch(() => []),
    'storyboards.changed',
    [worldId]
  ) ?? []

  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(null)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [newMutKind, setNewMutKind] = useState<WorldMutation['kind']>('set_flag')
  const [optimistic, setOptimistic] = useState<Record<string, Storyboard>>({})

  const activeBoard = useMemo(() => {
    const base = boards.find((b) => b.id === selectedBoardId) ?? boards[0] ?? null
    if (!base) return null
    const local = optimistic[base.id]
    return local && local.updatedAt >= base.updatedAt ? local : base
  }, [boards, selectedBoardId, optimistic])

  useEffect(() => {
    if (activeBoard && activeBoard.id !== selectedBoardId) {
      setSelectedBoardId(activeBoard.id)
    }
  }, [activeBoard, selectedBoardId])

  const persistBoard = (next: Storyboard) => {
    const stamped: Storyboard = { ...next, updatedAt: Date.now() }
    setOptimistic((prev) => ({ ...prev, [stamped.id]: stamped }))
    void engine('storyboards.save', { world: worldId, storyboard: stamped, previousId: stamped.id }).catch(
      failed('Could not save storyboard')
    )
  }

  const createNewBoard = async () => {
    try {
      const created = await engine('storyboards.createStarter', { world: worldId })
      setSelectedBoardId(created.id)
      setSelectedNodeId(created.entryNodeId)
      toast.success('Storyboard Created', `Opened "${created.title}"`)
    } catch (err) {
      failed('Could not create storyboard')(err)
    }
  }

  const testPlayBoard = () => {
    if (!activeBoard) return
    usePlayMode.getState().enterStoryboard(activeBoard.id)
    useApp.getState().setView('play')
  }

  const graphNodes = useMemo<GraphNodeItem<StoryNode>[]>(() => {
    if (!activeBoard) return []
    return activeBoard.nodes.map((node) => {
      const meta = NODE_META[node.kind]
      return {
        id: node.id,
        title: node.title,
        badge: meta.badge,
        accentTone: meta.tone,
        x: node.x,
        y: node.y,
        isEntry: activeBoard.entryNodeId === node.id,
        outputs: storyNodeOutputPorts(node),
        data: node
      }
    })
  }, [activeBoard])

  const graphEdges = useMemo<GraphEdgeItem[]>(() => {
    if (!activeBoard) return []
    return activeBoard.edges.map((e) => ({
      id: e.id,
      fromNodeId: e.fromNodeId,
      fromPort: e.fromPort,
      toNodeId: e.toNodeId,
      label: e.label
    }))
  }, [activeBoard])

  const selectedNode = useMemo(
    () => activeBoard?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [activeBoard, selectedNodeId]
  )

  const updateSelectedNode = (patch: Partial<StoryNode>, dataPatch?: Partial<StoryNode['data']>) => {
    if (!activeBoard || !selectedNode) return
    const nextNodes = activeBoard.nodes.map((n) =>
      n.id === selectedNode.id
        ? { ...n, ...patch, data: dataPatch ? { ...n.data, ...dataPatch } : n.data }
        : n
    )
    persistBoard({ ...activeBoard, nodes: nextNodes })
  }

  if (!activeBoard) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-8">
        <EmptyState title="No storyboards yet">
          Build visual node graphs for opening cutscenes, Pathfinder-style illustrated Story Scrolls, NPC arrivals, and branching world mutations.
          <div className="mt-4 flex justify-center">
            <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => void createNewBoard()}>
              Create Opening Storyboard
            </Button>
          </div>
        </EmptyState>
      </div>
    )
  }

  const inspectorPanel = (
    <div className="flex flex-col gap-3 p-3 text-[12px]">
      {/* Storyboard Metadata Section */}
      <div className="flex flex-col gap-2 border-b border-line/40 pb-3">
        <div className="font-label text-[10px] font-bold caps-8 text-accent-soft">Storyboard</div>
        <input
          value={activeBoard.title}
          onChange={(e) => persistBoard({ ...activeBoard, title: e.target.value })}
          placeholder="Storyboard title"
          className="h-8 border border-line/60 tone-well-80 px-2.5 font-display text-[13px] font-bold text-ink focus:border-accent focus:outline-none"
        />
        <div className="grid grid-cols-2 gap-1.5">
          <BrowsePick
            value={activeBoard.trigger.on}
            options={TRIGGER_OPTIONS}
            placeholder="Trigger"
            clearable={false}
            onChange={(val) => {
              if (!val) return
              persistBoard({ ...activeBoard, trigger: { ...activeBoard.trigger, on: val as StoryboardTriggerMode } })
            }}
          />
          {activeBoard.trigger.on !== 'manual' && activeBoard.trigger.on !== 'new_save' ? (
            <input
              value={activeBoard.trigger.refId ?? ''}
              onChange={(e) => persistBoard({ ...activeBoard, trigger: { ...activeBoard.trigger, refId: e.target.value } })}
              placeholder={activeBoard.trigger.on === 'on_flag' ? 'Flag key' : 'Place / Region key'}
              className="h-8 border border-line/60 tone-well-80 px-2 text-[11.5px] text-ink focus:border-accent focus:outline-none"
            />
          ) : (
            <label className="flex items-center gap-1.5 px-1 text-[11px] text-dim cursor-pointer">
              <input
                type="checkbox"
                checked={activeBoard.trigger.once !== false}
                onChange={(e) => persistBoard({ ...activeBoard, trigger: { ...activeBoard.trigger, once: e.target.checked } })}
              />
              Play once per save
            </label>
          )}
        </div>
      </div>

      {/* Selected Node Properties */}
      {!selectedNode ? (
        <div className="py-4 text-center text-[11.5px] text-dim">
          Select any node on the canvas to edit its beat, artwork, choices, or world mutations. Drag from an output socket to wire nodes together.
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="font-label text-[10px] font-bold caps-8 text-accent">
              {NODE_META[selectedNode.kind].label} Node
            </span>
            <div className="flex items-center gap-1">
              {activeBoard.entryNodeId !== selectedNode.id && (
                <button
                  type="button"
                  onClick={() => persistBoard({ ...activeBoard, entryNodeId: selectedNode.id })}
                  className="shell-slate px-2 py-0.5 text-[10.5px] font-semibold text-ok hover:brightness-110 cursor-pointer"
                >
                  Set Entry
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const nextNodes = activeBoard.nodes.filter((n) => n.id !== selectedNode.id)
                  const nextEdges = activeBoard.edges.filter((e) => e.fromNodeId !== selectedNode.id && e.toNodeId !== selectedNode.id)
                  persistBoard({
                    ...activeBoard,
                    nodes: nextNodes,
                    edges: nextEdges,
                    entryNodeId: activeBoard.entryNodeId === selectedNode.id ? (nextNodes[0]?.id ?? '') : activeBoard.entryNodeId
                  })
                  setSelectedNodeId(null)
                }}
                className="flex h-6 w-6 items-center justify-center text-dim hover:text-alert cursor-pointer"
                title="Delete node"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <input
            value={selectedNode.title}
            onChange={(e) => updateSelectedNode({ title: e.target.value })}
            placeholder="Node title"
            className="h-8 border border-line/60 tone-well-80 px-2.5 font-display text-[12.5px] font-bold text-ink focus:border-accent focus:outline-none"
          />

          {/* Curtain fields */}
          {selectedNode.kind === 'curtain' && (
            <>
              <BrowsePick
                value={selectedNode.data.curtainMode ?? 'fade_black'}
                options={CURTAIN_OPTIONS}
                placeholder="Curtain mode"
                clearable={false}
                onChange={(val) => val && updateSelectedNode({}, { curtainMode: val as StoryNode['data']['curtainMode'] })}
              />
              <input
                value={selectedNode.data.caption ?? ''}
                onChange={(e) => updateSelectedNode({}, { caption: e.target.value })}
                placeholder="Optional caption text across the black screen…"
                className="h-8 border border-line/60 tone-well-80 px-2.5 text-[12px] text-ink focus:border-accent focus:outline-none"
              />
            </>
          )}

          {/* Narration & Story Scroll shared art + prose */}
          {(selectedNode.kind === 'narration' || selectedNode.kind === 'story_scroll') && (
            <>
              <div className="flex items-center gap-2">
                <div className="h-14 w-24 shrink-0 overflow-hidden border border-line/60 tone-well-80">
                  {selectedNode.data.image ? (
                    <AssetMedia id={selectedNode.data.image} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-faint">
                      <ImagePlus className="h-4 w-4" />
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-1">
                  <button
                    type="button"
                    onClick={(e) =>
                      openArtMenu(e, {
                        title: `${selectedNode.title} · Beat Art`,
                        prompt: `Illustrated storybook RPG scene: ${selectedNode.title}. ${selectedNode.data.text || ''}`.trim(),
                        currentImage: selectedNode.data.image ?? null,
                        onPicked: (assetId) => updateSelectedNode({}, { image: assetId ?? '' })
                      })
                    }
                    className="shell-slate flex h-8 items-center justify-center gap-1.5 px-2.5 text-[11px] font-semibold text-ink hover:text-accent cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-accent" />
                    {selectedNode.data.image ? 'Change Artwork' : 'Generate / Pick Art'}
                  </button>
                  <BrowsePick
                    value={selectedNode.data.moodPreset ?? 'none'}
                    options={MOOD_OPTIONS}
                    placeholder="Mood light"
                    clearable={false}
                    onChange={(val) => val && updateSelectedNode({}, { moodPreset: val as ZoneMoodPreset })}
                  />
                </div>
              </div>

              {selectedNode.kind === 'story_scroll' && (
                <input
                  value={selectedNode.data.subtitle ?? ''}
                  onChange={(e) => updateSelectedNode({}, { subtitle: e.target.value })}
                  placeholder="Scroll subtitle (e.g. Prologue, Chapter I)"
                  className="h-8 border border-line/60 tone-well-80 px-2.5 text-[11.5px] text-ink focus:border-accent focus:outline-none"
                />
              )}

              <textarea
                rows={4}
                value={selectedNode.data.text ?? ''}
                onChange={(e) => updateSelectedNode({}, { text: e.target.value })}
                placeholder="Write the illustrated narration or Story Scroll prose…"
                className="resize-y border border-line/60 tone-well-80 p-2 font-serif text-[12.5px] leading-relaxed text-ink focus:border-accent focus:outline-none"
              />
            </>
          )}

          {/* Story Scroll Choices (each spawns real output ports on the graph node!) */}
          {selectedNode.kind === 'story_scroll' && (
            <div className="flex flex-col gap-2 border-t border-line/35 pt-2">
              <div className="flex items-center justify-between">
                <span className="font-label text-[10px] font-bold caps-8 text-accent-soft">Scroll Choices</span>
                <button
                  type="button"
                  onClick={() => {
                    const prev = selectedNode.data.choices ?? []
                    const nextChoice: StoryScrollChoice = {
                      id: `c_${Date.now().toString(36)}`,
                      label: `Choice ${prev.length + 1}`
                    }
                    updateSelectedNode({}, { choices: [...prev, nextChoice] })
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Add Choice
                </button>
              </div>
              {(selectedNode.data.choices ?? []).map((choice, idx) => (
                <div key={choice.id} className="flex flex-col gap-1.5 border border-line/45 tone-well-60 p-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      value={choice.label}
                      onChange={(e) => {
                        const next = (selectedNode.data.choices ?? []).map((c, ci) =>
                          ci === idx ? { ...c, label: e.target.value } : c
                        )
                        updateSelectedNode({}, { choices: next })
                      }}
                      placeholder="Choice label"
                      className="h-7 flex-1 border border-line/50 tone-well-80 px-2 text-[11.5px] text-ink focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = (selectedNode.data.choices ?? []).filter((_, ci) => ci !== idx)
                        updateSelectedNode({}, { choices: next })
                      }}
                      className="text-dim hover:text-alert cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      value={choice.checkId ?? ''}
                      onChange={(e) => {
                        const next = (selectedNode.data.choices ?? []).map((c, ci) =>
                          ci === idx ? { ...c, checkId: e.target.value || undefined } : c
                        )
                        updateSelectedNode({}, { choices: next })
                      }}
                      placeholder="Check (e.g. athletics)"
                      className="h-7 border border-line/45 tone-well-80 px-2 text-[11px] text-ink"
                    />
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={choice.dc ?? ''}
                      onChange={(e) => {
                        const n = Number(e.target.value)
                        const next = (selectedNode.data.choices ?? []).map((c, ci) =>
                          ci === idx ? { ...c, dc: n > 0 ? Math.round(n) : undefined } : c
                        )
                        updateSelectedNode({}, { choices: next })
                      }}
                      placeholder="DC (spawns Pass/Fail)"
                      className="h-7 border border-line/45 tone-well-80 px-2 font-data text-[11px] text-ink"
                    />
                  </div>
                </div>
              ))}
              <label className="flex items-center gap-1.5 text-[11px] text-dim cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedNode.data.allowDmImprov !== false}
                  onChange={(e) => updateSelectedNode({}, { allowDmImprov: e.target.checked })}
                />
                Allow open DM improvisation option
              </label>
            </div>
          )}

          {/* Character Setup */}
          {selectedNode.kind === 'character_setup' && (
            <>
              <label className="flex items-center gap-2 text-[11.5px] text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedNode.data.allowPresets !== false}
                  onChange={(e) => updateSelectedNode({}, { allowPresets: e.target.checked })}
                />
                Allow picking existing sheet presets
              </label>
              <label className="flex items-center gap-2 text-[11.5px] text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedNode.data.allowAgentSynthesis !== false}
                  onChange={(e) => updateSelectedNode({}, { allowAgentSynthesis: e.target.checked })}
                />
                Allow DM Agent character synthesis prompt
              </label>
              <input
                value={selectedNode.data.promptPlaceholder ?? ''}
                onChange={(e) => updateSelectedNode({}, { promptPlaceholder: e.target.value })}
                placeholder="Prompt placeholder…"
                className="h-8 border border-line/60 tone-well-80 px-2.5 text-[11.5px] text-ink"
              />
            </>
          )}

          {/* Move Actor */}
          {selectedNode.kind === 'move_actor' && (
            <>
              <input
                value={selectedNode.data.actorRef ?? ''}
                onChange={(e) => updateSelectedNode({}, { actorRef: e.target.value })}
                placeholder="NPC ID (e.g. liara)"
                className="h-8 border border-line/60 tone-well-80 px-2.5 text-[11.5px] text-ink"
              />
              <input
                value={selectedNode.data.placeKey ?? ''}
                onChange={(e) => updateSelectedNode({}, { placeKey: e.target.value })}
                placeholder="Destination Place key"
                className="h-8 border border-line/60 tone-well-80 px-2.5 text-[11.5px] text-ink"
              />
            </>
          )}

          {/* Dialogue */}
          {selectedNode.kind === 'dialogue' && (
            <>
              <input
                value={selectedNode.data.speakerRef ?? ''}
                onChange={(e) => updateSelectedNode({}, { speakerRef: e.target.value })}
                placeholder="Speaker NPC ID or sheet"
                className="h-8 border border-line/60 tone-well-80 px-2.5 text-[11.5px] text-ink"
              />
              <textarea
                rows={3}
                value={selectedNode.data.openingLine ?? ''}
                onChange={(e) => updateSelectedNode({}, { openingLine: e.target.value })}
                placeholder="Opening scripted line or scene cue…"
                className="resize-y border border-line/60 tone-well-80 p-2 font-serif text-[12px] text-ink"
              />
            </>
          )}

          {/* Meta-Event */}
          {selectedNode.kind === 'meta_event' && (
            <input
              value={selectedNode.data.eventId ?? ''}
              onChange={(e) => updateSelectedNode({}, { eventId: e.target.value })}
              placeholder="World Event ID"
              className="h-8 border border-line/60 tone-well-80 px-2.5 text-[11.5px] text-ink"
            />
          )}

          {/* Atmosphere */}
          {selectedNode.kind === 'atmosphere' && (
            <>
              <BrowsePick
                value={selectedNode.data.weather ?? 'clear'}
                options={WEATHER_OPTIONS}
                placeholder="Weather"
                clearable={false}
                onChange={(val) => val && updateSelectedNode({}, { weather: val })}
              />
              <BrowsePick
                value={selectedNode.data.moodPreset ?? 'none'}
                options={MOOD_OPTIONS}
                placeholder="Mood light"
                clearable={false}
                onChange={(val) => val && updateSelectedNode({}, { moodPreset: val as ZoneMoodPreset })}
              />
              <input
                type="number"
                min={0}
                value={selectedNode.data.clockAdvanceMinutes ?? 0}
                onChange={(e) => updateSelectedNode({}, { clockAdvanceMinutes: Math.max(0, Number(e.target.value) || 0) })}
                placeholder="Advance clock (minutes)"
                className="h-8 border border-line/60 tone-well-80 px-2.5 font-data text-[11.5px] text-ink"
              />
            </>
          )}

          {/* Flag Branch */}
          {selectedNode.kind === 'branch' && (
            <>
              <input
                value={selectedNode.data.flag ?? ''}
                onChange={(e) => updateSelectedNode({}, { flag: e.target.value })}
                placeholder="Story flag key"
                className="h-8 border border-line/60 tone-well-80 px-2.5 text-[11.5px] text-ink"
              />
              <input
                value={selectedNode.data.expected ?? ''}
                onChange={(e) => updateSelectedNode({}, { expected: e.target.value })}
                placeholder="Expected value (leave blank for truthy)"
                className="h-8 border border-line/60 tone-well-80 px-2.5 text-[11.5px] text-ink"
              />
            </>
          )}

          {/* World Mutations */}
          {selectedNode.kind === 'world_mutation' && (
            <div className="flex flex-col gap-2 border-t border-line/35 pt-2">
              <div className="flex items-center gap-1.5">
                <div className="flex-1">
                  <BrowsePick
                    value={newMutKind}
                    options={MUTATION_KIND_OPTIONS}
                    placeholder="Mutation kind"
                    clearable={false}
                    onChange={(v) => v && setNewMutKind(v as WorldMutation['kind'])}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const prev = selectedNode.data.mutations ?? []
                    updateSelectedNode({}, { mutations: [...prev, defaultMutation(newMutKind)] })
                  }}
                  className="shell-slate flex h-8 items-center gap-1 px-2.5 text-[11px] font-semibold text-accent cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
              {(selectedNode.data.mutations ?? []).map((mut, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 border border-line/45 tone-well-60 px-2 py-1.5 text-[11px]">
                  <span className="truncate text-ink">{describeMutation(mut)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = (selectedNode.data.mutations ?? []).filter((_, mi) => mi !== idx)
                      updateSelectedNode({}, { mutations: next })
                    }}
                    className="text-dim hover:text-alert cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
      {/* Top Storyboard Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/50 tone-sidebar-80 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <div className="w-60">
            <BrowsePick
              value={activeBoard.id}
              options={boards.map((b) => ({ value: b.id, label: b.title, group: 'Storyboards' }))}
              placeholder="Select storyboard"
              clearable={false}
              onChange={(val) => {
                if (val) {
                  setSelectedBoardId(val)
                  setSelectedNodeId(null)
                }
              }}
            />
          </div>
          <Button size="sm" variant="ghost" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => void createNewBoard()}>
            New
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Trash2 className="h-3.5 w-3.5 text-alert" />}
            onClick={() =>
              confirmDelete(`Delete "${activeBoard.title}"?`, 'This storyboard graph will be removed.', async () => {
                await engine('storyboards.delete', { world: worldId, id: activeBoard.id })
                setSelectedBoardId(null)
                setSelectedNodeId(null)
              })
            }
          >
            Delete
          </Button>
        </div>

        <Button size="sm" variant="primary" icon={<Play className="h-3.5 w-3.5" />} onClick={testPlayBoard}>
          Test in Play View
        </Button>
      </div>

      {/* Reusable Visual Node Graph Editor */}
      <div className="min-h-0 flex-1">
        <NodeGraphEditor<StoryNode>
          editorId={`storyboard.${worldId}`}
          nodes={graphNodes}
          edges={graphEdges}
          entryNodeId={activeBoard.entryNodeId}
          templates={NODE_TEMPLATES}
          selectedNodeId={selectedNodeId}
          onSelectNode={setSelectedNodeId}
          onMoveNodes={(positions) => {
            const nextNodes = activeBoard.nodes.map((n) =>
              positions[n.id] ? { ...n, x: positions[n.id].x, y: positions[n.id].y } : n
            )
            persistBoard({ ...activeBoard, nodes: nextNodes })
          }}
          onConnect={(fromNodeId, fromPort, toNodeId) => {
            // Replace any previous wire leaving the same output port so each port stays crisp & deterministic
            const filtered = activeBoard.edges.filter((e) => !(e.fromNodeId === fromNodeId && e.fromPort === fromPort))
            const nextEdge = {
              id: `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              fromNodeId,
              fromPort,
              toNodeId
            }
            persistBoard({ ...activeBoard, edges: [...filtered, nextEdge] })
          }}
          onDisconnect={(edgeId) => {
            persistBoard({ ...activeBoard, edges: activeBoard.edges.filter((e) => e.id !== edgeId) })
          }}
          onAddNode={(kind, at) => {
            const k = kind as StoryNodeKind
            const id = `${k}_${Date.now().toString(36)}`
            const node: StoryNode = {
              id,
              kind: k,
              title: NODE_META[k]?.label ?? 'Beat',
              x: at.x,
              y: at.y,
              data:
                k === 'story_scroll'
                  ? { subtitle: 'Scene', text: '', allowDmImprov: true, choices: [{ id: 'c1', label: 'Continue' }] }
                  : k === 'curtain'
                    ? { curtainMode: 'fade_black', durationMs: 800 }
                    : {}
            }
            persistBoard({
              ...activeBoard,
              nodes: [...activeBoard.nodes, node],
              entryNodeId: activeBoard.entryNodeId || id
            })
            setSelectedNodeId(id)
          }}
          onDeleteNodes={(ids) => {
            const gone = new Set(ids)
            const nextNodes = activeBoard.nodes.filter((n) => !gone.has(n.id))
            const nextEdges = activeBoard.edges.filter((e) => !gone.has(e.fromNodeId) && !gone.has(e.toNodeId))
            persistBoard({
              ...activeBoard,
              nodes: nextNodes,
              edges: nextEdges,
              entryNodeId: gone.has(activeBoard.entryNodeId) ? (nextNodes[0]?.id ?? '') : activeBoard.entryNodeId
            })
            if (selectedNodeId && gone.has(selectedNodeId)) setSelectedNodeId(null)
          }}
          renderNodeBody={(item) => {
            const n = item.data
            if ((n.kind === 'narration' || n.kind === 'story_scroll') && n.data.image) {
              return (
                <div className="flex h-full items-center gap-2">
                  <div className="h-11 w-14 shrink-0 overflow-hidden border border-line/50">
                    <AssetMedia id={n.data.image} className="h-full w-full object-cover" />
                  </div>
                  <p className="line-clamp-3 text-[10.5px] leading-snug text-dim">{n.data.text || 'Illustrated beat'}</p>
                </div>
              )
            }
            if (n.kind === 'world_mutation') {
              const count = n.data.mutations?.length ?? 0
              return <div className="line-clamp-2 text-[10.5px] text-ok">{count ? `${count} world mutation(s)` : 'Add mutations in Inspector'}</div>
            }
            if (n.kind === 'atmosphere') {
              return <div className="text-[10.5px] text-tint-cyan">Weather: {n.data.weather || 'clear'} · Mood: {n.data.moodPreset || 'none'}</div>
            }
            if (n.kind === 'branch') {
              return <div className="text-[10.5px] text-ink">If flag: <span className="font-data text-accent">{n.data.flag || '(unset)'}</span></div>
            }
            return (
              <p className="line-clamp-3 text-[10.5px] leading-snug text-dim">
                {n.data.text || n.data.caption || n.data.openingLine || n.data.eventId || n.data.placeKey || NODE_META[n.kind].description}
              </p>
            )
          }}
          leftTitle="Beat Nodes"
          rightTitle="Node Inspector"
          rightPanel={inspectorPanel}
        />
      </div>
    </div>
  )
}
