import { useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Eraser,
  GripVertical,
  ImagePlus,
  Images,
  Plus,
  RotateCcw,
  Scissors,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  UserRound,
  Users,
  Volume2,
  X,
  Zap
} from 'lucide-react'
import { showName } from '@shared/ids'
import {
  DYNAMIC_ACTOR_DEFS,
  dynamicActorDef,
  groupLinesIntoBeats,
  isDynamicActorRef,
  moveBeatGroup,
  moveLineToBeatPosition,
  resolveSceneLines,
  resolveStageStateAtLine,
  type DynamicActorDef,
  type SceneCastMember,
  type StageSlotSide,
  type StoryDialogueLine
} from '@shared/game/storyboards'
import { isDefaultStageCamera, type StageCamera } from '@shared/stageCamera'
import { resolveActiveEffects, visualEffectDef } from '@shared/visualEffects'
import { cn } from '../../../../../lib/cn'
import { useData } from '../../../../../store/data'
import { useKindEntries } from '../../../../../views/data/useKindEntries'
import { CameraDirectorPanel } from '../../../../backdrop/CameraDirectorPanel'
import { VisualEffectsPicker } from '../../../../backdrop/VisualEffectsPicker'
import { CharacterAvatar } from '../../../../chat/CharacterAvatar'
import { MarkdownEditor } from '../../../../data/MarkdownEditor'
import { AssetMedia } from '../../../../pictures/AssetMedia'
import { openArtMenu } from '../../../../play/stageVisuals'
import { SfxStrip } from '../../../../shell/SfxStrip'
import { DraftInput, Popover } from '../../../../ui'
import { VarKeyPicker } from '../../pickers'
import { registerNodeCard, type NodeCardFooterProps } from '../../cardRegistry'
import { registerNodeInspector } from '../../registry'
import { PickedVarField } from '../../OutputDataFields'
import { Field, INP, TXT } from '../../shared'
import { StoryLinkInput } from '../../StoryLinkInput'
import { useBeatPointerDrag } from '../../../vnDirector/useBeatPointerDrag'
import { VisualNovelDirector } from '../../../vnDirector/VisualNovelDirector'
import { SceneStageDiorama } from './SceneStageDiorama'

const SIDES: readonly ('left' | 'center' | 'right')[] = ['left', 'center', 'right']

function CastAvatar({
  member,
  size = 24
}: {
  member: Pick<SceneCastMember, 'sheetId' | 'portrait' | 'name'>
  size?: number
}) {
  if (member.portrait) {
    return (
      <div
        style={{ width: size, height: size }}
        className="shrink-0 overflow-hidden border border-line/55 bg-bg"
      >
        <AssetMedia id={member.portrait} className="h-full w-full object-cover object-top" />
      </div>
    )
  }
  if (member.sheetId && isDynamicActorRef(member.sheetId)) {
    const isPlayer = member.sheetId === '@player'
    return (
      <div
        style={{ width: size, height: size }}
        className={cn(
          'flex shrink-0 items-center justify-center border',
          isPlayer
            ? 'border-accent/60 bg-accent/15 text-accent'
            : 'border-tint-cyan/60 bg-tint-cyan/15 text-tint-cyan'
        )}
      >
        {isPlayer ? <UserCheck className="h-3.5 w-3.5" /> : <Users className="h-3.5 w-3.5" />}
      </div>
    )
  }
  if (member.sheetId) {
    return <CharacterAvatar sheetId={member.sheetId} size={size} />
  }
  return (
    <div
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center border border-line/55 tone-well-80 text-accent"
    >
      <UserRound className="h-3.5 w-3.5" />
    </div>
  )
}

/** Synthesizes Scene Cast from legacy lines if a pre-cast scene is opened, resolving real sheet display names. */
function deriveInitialCast(
  explicitCast: readonly SceneCastMember[] | undefined,
  lines: readonly StoryDialogueLine[],
  nameBySheetId: Map<string, string>
): SceneCastMember[] {
  if (explicitCast && explicitCast.length > 0) return [...explicitCast]
  const out: SceneCastMember[] = []
  const seen = new Set<string>()
  for (const line of lines) {
    const sheet = line.speakerSheet?.trim() || ''
    const key = sheet
      ? `sheet:${sheet}`
      : line.speakerName?.trim()
        ? `name:${line.speakerName.trim().toLowerCase()}`
        : ''
    if (!key || seen.has(key)) continue
    seen.add(key)
    const resolvedName =
      line.speakerName?.trim() ||
      (sheet ? dynamicActorDef(sheet)?.shortLabel || nameBySheetId.get(sheet) || showName(sheet) : '') ||
      `Speaker ${out.length + 1}`
    out.push({
      id: `cast_${out.length + 1}`,
      ...(sheet ? { sheetId: sheet } : {}),
      name: resolvedName,
      ...(!sheet && line.speakerImage?.trim() ? { portrait: line.speakerImage.trim() } : {}),
      defaultSide: line.standeeSide ?? 'left'
    })
  }
  return out
}

interface CharacterChoice {
  id: string
  name: string
  image?: string
}

/**
 * Direct 1-click visual Speaker Picker opened right on any dialogue line:
 * - Narrator (No Speaker / No Portrait)
 * - Quick "In This Scene" speakers already active in this node
 * - Full searchable visual portrait grid of ALL Characters & NPCs (no pre-registering cast required!)
 * - Inline Custom Speaker tab for any non-character voice (with or without a portrait)
 */
const SPEAKABLE_DYNAMIC_ACTORS = DYNAMIC_ACTOR_DEFS.filter((d) => d.canSpeak)

function LineSpeakerPicker({
  lineNumber,
  activeMember,
  hasAnySpeaker,
  sceneCast,
  characters,
  onPickNarrator,
  onPickDynamicActor,
  onPickCastMember,
  onPickCharacter,
  onCreateCustom,
  trigger
}: {
  lineNumber: number
  activeMember: SceneCastMember | null
  hasAnySpeaker: boolean
  sceneCast: readonly SceneCastMember[]
  characters: readonly CharacterChoice[]
  onPickNarrator: () => void
  onPickDynamicActor: (actor: DynamicActorDef) => void
  onPickCastMember: (member: SceneCastMember) => void
  onPickCharacter: (ch: CharacterChoice) => void
  onCreateCustom: (custom: { name: string; portrait?: string; defaultSide: 'left' | 'center' | 'right' }) => void
  trigger: React.ReactNode
}) {
  const [tab, setTab] = useState<'pick' | 'custom'>('pick')
  const [query, setQuery] = useState('')
  const [customName, setCustomName] = useState('')
  const [customPortrait, setCustomPortrait] = useState<string | undefined>(undefined)
  const [customSide, setCustomSide] = useState<'left' | 'center' | 'right'>('left')

  const filteredChars = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return characters
    return characters.filter(
      (c) => c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q)
    )
  }, [characters, query])

  return (
    <Popover side="bottom" align="start" className="w-[360px] p-2.5" trigger={trigger}>
      {(close) => (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[9.5px] font-bold caps-8 text-accent">
              Speaker · Line #{lineNumber}
            </span>
            <div className="inline-flex border border-line/55">
              <button
                type="button"
                onClick={() => setTab('pick')}
                className={cn(
                  'px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                  tab === 'pick' ? 'bg-accent text-on-accent' : 'tone-panel-80 text-dim hover:text-ink'
                )}
              >
                Characters
              </button>
              <button
                type="button"
                onClick={() => setTab('custom')}
                className={cn(
                  'px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                  tab === 'custom' ? 'bg-accent text-on-accent' : 'tone-panel-80 text-dim hover:text-ink'
                )}
              >
                Custom Voice
              </button>
            </div>
          </div>

          {tab === 'pick' ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1.5 border border-line/55 tone-well-80 px-2 py-1">
                <Search className="h-3.5 w-3.5 shrink-0 text-dim" />
                <input
                  autoFocus
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search characters or NPCs…"
                  className="w-full bg-transparent font-ui text-[11.5px] text-ink placeholder:text-faint focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="text-dim hover:text-ink cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {/* Dynamic Player & Party (Live — resolves at runtime regardless of who is playing!) */}
              {!query.trim() && (
                <div className="flex flex-col gap-1">
                  <span className="font-label text-[9px] font-bold caps-10 text-tint-cyan">
                    Player &amp; Party (Live)
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {SPEAKABLE_DYNAMIC_ACTORS.map((actor) => {
                      const isCurrent = activeMember?.sheetId === actor.token
                      const isPlayer = actor.token === '@player'
                      return (
                        <button
                          key={actor.token}
                          type="button"
                          title={actor.hint}
                          onClick={() => {
                            onPickDynamicActor(actor)
                            close()
                          }}
                          className={cn(
                            'inline-flex h-7 items-center gap-1.5 border px-2 font-ui text-[11px] font-semibold cursor-pointer',
                            isCurrent
                              ? isPlayer
                                ? 'border-accent bg-accent/15 text-ink'
                                : 'border-tint-cyan bg-tint-cyan/15 text-ink'
                              : 'border-line/45 tone-well-60 text-ink hover:border-accent'
                          )}
                        >
                          {isPlayer ? (
                            <UserCheck className="h-3 w-3 text-accent" />
                          ) : (
                            <Users className="h-3 w-3 text-tint-cyan" />
                          )}
                          <span>{actor.shortLabel}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Quick Row: Narrator + Any Speakers Already In This Scene */}
              {!query.trim() && (
                <div className="flex flex-col gap-1">
                  <span className="font-label text-[9px] font-bold caps-10 text-faint">In This Scene</span>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onPickNarrator()
                        close()
                      }}
                      className={cn(
                        'inline-flex h-7 items-center gap-1.5 border px-2 font-ui text-[11px] font-semibold cursor-pointer',
                        !hasAnySpeaker
                          ? 'border-accent bg-accent/15 text-ink'
                          : 'border-line/45 tone-well-60 text-dim hover:border-accent hover:text-ink'
                      )}
                    >
                      <BookOpen className="h-3 w-3" />
                      <span>Narrator</span>
                    </button>
                    {sceneCast.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onPickCastMember(m)
                          close()
                        }}
                        className={cn(
                          'inline-flex h-7 items-center gap-1.5 border pl-1 pr-2 font-ui text-[11px] font-semibold cursor-pointer',
                          activeMember?.id === m.id
                            ? 'border-accent bg-accent/15 text-ink'
                            : 'border-line/45 tone-well-60 text-ink hover:border-accent'
                        )}
                      >
                        <CastAvatar member={m} size={18} />
                        <span className="max-w-[110px] truncate">{m.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Direct Portrait Grid of All Characters & NPCs */}
              <div className="flex flex-col gap-1">
                <span className="font-label text-[9px] font-bold caps-10 text-faint">
                  Characters &amp; NPCs ({filteredChars.length})
                </span>
                {filteredChars.length === 0 ? (
                  <div className="py-3 text-center font-ui text-[11px] text-faint">
                    No matching characters. Switch to <strong className="text-ink">Custom Voice</strong> for any non-character speaker.
                  </div>
                ) : (
                  <div className="grid max-h-60 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5">
                    {filteredChars.map((ch) => {
                      const isCurrent = activeMember?.sheetId === ch.id
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => {
                            onPickCharacter(ch)
                            close()
                          }}
                          className={cn(
                            'flex flex-col items-center gap-1 border p-1.5 text-center transition-colors cursor-pointer',
                            isCurrent
                              ? 'border-accent bg-accent/15'
                              : 'border-line/45 tone-well-60 hover:border-accent'
                          )}
                        >
                          <div className="h-14 w-14 overflow-hidden border border-line/40 bg-bg">
                            {ch.image ? (
                              <AssetMedia id={ch.image} className="h-full w-full object-cover object-top" />
                            ) : (
                              <CharacterAvatar sheetId={ch.id} size={56} />
                            )}
                          </div>
                          <span className="line-clamp-1 w-full font-display text-[10.5px] font-bold text-ink">
                            {ch.name}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <form
              className="flex flex-col gap-2.5"
              onSubmit={(e) => {
                e.preventDefault()
                const trimmed = customName.trim()
                if (!trimmed) return
                onCreateCustom({
                  name: trimmed,
                  ...(customPortrait ? { portrait: customPortrait } : {}),
                  defaultSide: customSide
                })
                setCustomName('')
                setCustomPortrait(undefined)
                close()
              }}
            >
              <div className="flex items-start gap-2.5">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden border border-line/55 tone-well-80">
                  <button
                    type="button"
                    title="Optional portrait (or leave blank for portraitless voice)"
                    onClick={(e) =>
                      openArtMenu(e, {
                        title: `Portrait — ${customName || 'Speaker'}`,
                        prompt: customName || 'RPG character portrait',
                        currentImage: customPortrait ?? null,
                        onPicked: (assetId) => setCustomPortrait(assetId || undefined)
                      })
                    }
                    className="flex h-full w-full items-center justify-center cursor-pointer hover:brightness-110"
                  >
                    {customPortrait ? (
                      <AssetMedia id={customPortrait} className="h-full w-full object-cover object-top" />
                    ) : (
                      <ImagePlus className="h-5 w-5 text-faint" />
                    )}
                  </button>
                  {customPortrait && (
                    <button
                      type="button"
                      title="Remove portrait (portraitless voice)"
                      onClick={() => setCustomPortrait(undefined)}
                      className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center bg-bg/90 text-dim hover:text-alert cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>

                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <input
                    autoFocus
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="e.g. Guard, Whisper, God…"
                    className={INP}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-ui text-[10px] text-dim">Side</span>
                    <div className="inline-flex border border-line/50">
                      {SIDES.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setCustomSide(s)}
                          className={cn(
                            'px-2 py-0.5 font-label text-[9.5px] font-bold uppercase cursor-pointer',
                            customSide === s ? 'bg-accent text-on-accent' : 'tone-panel-80 text-dim hover:text-ink'
                          )}
                        >
                          {s[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <span className="font-ui text-[10px] text-faint">
                No character sheet required. Leave portrait blank for a disembodied or off-screen voice.
              </span>
              <button
                type="submit"
                disabled={!customName.trim()}
                className="h-7 border border-accent bg-accent/15 font-ui text-[11px] font-semibold text-accent hover:bg-accent hover:text-on-accent disabled:opacity-40 cursor-pointer"
              >
                Use Speaker on Line #{lineNumber}
              </button>
            </form>
          )}
        </div>
      )}
    </Popover>
  )
}

const CUE_HOLD_PRESETS: readonly { label: string; title: string; ms: number }[] = [
  { label: 'Click', title: 'No timer — wait for click / Space', ms: -1 },
  { label: 'Instant', title: 'Apply camera/FX/SFX immediately and flow straight to next line', ms: 0 },
  { label: '0.5s', title: 'Auto-advance after 0.5s', ms: 500 },
  { label: '1.0s', title: 'Auto-advance after 1.0s', ms: 1000 },
  { label: '2.0s', title: 'Auto-advance after 2.0s', ms: 2000 }
]

const QUICK_CAMERA_SHOTS: readonly { id: string; label: string; camera: StageCamera }[] = [
  { id: 'face_left', label: 'Face L', camera: { focusX: 19, focusY: 27, zoom: 1.9, tiltDeg: 0, motion: 'none', easeMs: 550, parallax: true } },
  { id: 'face_center', label: 'Face C', camera: { focusX: 50, focusY: 26, zoom: 1.9, tiltDeg: 0, motion: 'none', easeMs: 550, parallax: true } },
  { id: 'face_right', label: 'Face R', camera: { focusX: 81, focusY: 27, zoom: 1.9, tiltDeg: 0, motion: 'none', easeMs: 550, parallax: true } }
]

/** Hoverable hairline insert bar between any two lines: insert Narrator, Player, cast, FX Cue, or a New Beat! */
function InsertLineDivider({
  atIndex,
  cast,
  showNewBeat = true,
  onInsertNarrator,
  onInsertPlayer,
  onInsertCast,
  onInsertCue,
  onInsertBeat
}: {
  atIndex: number
  cast: readonly SceneCastMember[]
  showNewBeat?: boolean
  onInsertNarrator: () => void
  onInsertPlayer: () => void
  onInsertCast: (member: SceneCastMember) => void
  onInsertCue: () => void
  onInsertBeat: () => void
}) {
  return (
    <div className="group/ins relative flex h-4 items-center justify-center">
      <div className="pointer-events-none absolute inset-x-2 h-px bg-line/20 transition-colors group-hover/ins:bg-accent/55" />
      <div className="relative z-10 flex flex-wrap items-center justify-center gap-1 opacity-0 transition-opacity group-hover/ins:opacity-100 focus-within:opacity-100">
        <button
          type="button"
          title={`Insert line at #${atIndex + 1}`}
          onClick={onInsertNarrator}
          className="inline-flex h-5 items-center gap-0.5 border border-accent/60 tone-panel-95 px-1.5 font-ui text-[9.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
        >
          <Plus className="h-2.5 w-2.5" />
          <span>Line</span>
        </button>
        <button
          type="button"
          title="Insert inline VFX / SFX Stage Cue here"
          onClick={onInsertCue}
          className="inline-flex h-5 items-center gap-0.5 border border-accent/55 bg-accent/12 tone-panel-95 px-1.5 font-ui text-[9.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
        >
          <Zap className="h-2.5 w-2.5" />
          <span>FX Cue</span>
        </button>
        {showNewBeat && atIndex > 0 && (
          <button
            type="button"
            title="Start a new Beat here (resets stage from prior beat)"
            onClick={onInsertBeat}
            className="inline-flex h-5 items-center gap-0.5 border border-tint-cyan/60 tone-panel-95 px-1.5 font-ui text-[9.5px] font-semibold text-tint-cyan hover:bg-tint-cyan/20 cursor-pointer"
          >
            <Clapperboard className="h-2.5 w-2.5" />
            <span>New Beat</span>
          </button>
        )}
        {!cast.some((c) => c.sheetId === '@player') && (
          <button
            type="button"
            title={`Insert Player line at #${atIndex + 1}`}
            onClick={onInsertPlayer}
            className="inline-flex h-5 items-center gap-0.5 border border-tint-cyan/55 tone-panel-95 px-1.5 font-ui text-[9.5px] font-semibold text-tint-cyan hover:bg-tint-cyan/20 cursor-pointer"
          >
            <UserCheck className="h-2.5 w-2.5" />
            <span>Player</span>
          </button>
        )}
        {cast.slice(0, 3).map((m) => (
          <button
            key={m.id}
            type="button"
            title={`Insert ${m.name} line at #${atIndex + 1}`}
            onClick={() => onInsertCast(m)}
            className="inline-flex h-5 items-center gap-1 border border-line/60 tone-panel-95 pl-0.5 pr-1.5 font-ui text-[9.5px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
          >
            <CastAvatar member={m} size={14} />
            <span className="max-w-[70px] truncate">{m.name}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function SceneLineCardFooter({ node: n, openSceneDirector }: NodeCardFooterProps) {
  if (!openSceneDirector) return null
  return (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => openSceneDirector(n.id)}
      className="flex w-full items-center justify-center gap-1 font-ui text-[10.5px] font-semibold text-accent hover:text-ink cursor-pointer"
    >
      <Clapperboard className="h-3 w-3" />
      Open Scene Director ↗
    </button>
  )
}

registerNodeCard('scene_line', {
  Footer: SceneLineCardFooter,
  bodyHeight: 112,
  footerHeight: 30,
  Director: VisualNovelDirector,
  onOpen: ({ node, openSceneDirector }) => openSceneDirector?.(node.id),
  menuItemsTop: ({ node, openSceneDirector }) => [
    {
      label: 'Open Scene Director ↗',
      icon: <Clapperboard className="h-3.5 w-3.5 text-accent" />,
      onSelect: () => openSceneDirector?.(node.id)
    }
  ]
})

registerNodeInspector('scene_line', function SceneLineEditor({
  node,
  boardTitle,
  opts,
  onPatchData,
  focusIndex = 0,
  onFocusIndex,
  onPreviewImpact
}) {
  const [stageCollapsed, setStageCollapsed] = useState(false)
  const [collapsedBeats, setCollapsedBeats] = useState<Record<string, boolean>>({})
  const beatsListRef = useRef<HTMLDivElement>(null)
  const d = node.data
  const pages = useData((s) => s.pages)
  const kindSheets = useKindEntries('sheet') ?? []
  const audioAssets = useData((s) => s.assets)

  const characters = useMemo<CharacterChoice[]>(() => {
    const seen = new Set<string>()
    const out: CharacterChoice[] = []
    for (const o of opts.npcs) {
      if (seen.has(o.value)) continue
      seen.add(o.value)
      out.push({ id: o.value, name: showName(o.label) })
    }
    for (const s of kindSheets) {
      if (seen.has(s.id)) continue
      seen.add(s.id)
      out.push({ id: s.id, name: showName(s.title) })
    }
    for (const p of pages) {
      if (p.type !== 'sheet' || seen.has(p.id)) continue
      seen.add(p.id)
      out.push({ id: p.id, name: showName(p.title), image: p.image ?? undefined })
    }
    return out
  }, [opts.npcs, kindSheets, pages])

  const rawLines: StoryDialogueLine[] =
    d.lines && d.lines.length > 0
      ? d.lines
      : [
          {
            id: 'line_1',
            speakerSheet: d.speakerSheet,
            speakerName: d.speakerName,
            speakerImage: d.speakerImage,
            standeeSide: d.standeeSide ?? 'left',
            text: d.text ?? ''
          }
        ]

  const nameBySheetId = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of characters) {
      map.set(c.id, c.name)
      const tail = c.id.split('/').pop()
      if (tail && !map.has(tail)) map.set(tail, c.name)
    }
    return map
  }, [characters])

  const cast = useMemo(
    () => deriveInitialCast(d.cast, rawLines, nameBySheetId),
    [d.cast, rawLines, nameBySheetId]
  )
  const castById = useMemo(() => new Map(cast.map((m) => [m.id, m])), [cast])

  const commit = (nextCast: SceneCastMember[], nextLines: StoryDialogueLine[]) => {
    const safeLines = nextLines.length ? nextLines : [{ id: `l_${Date.now().toString(36)}`, text: '' }]
    onPatchData({
      cast: nextCast.length ? nextCast : undefined,
      lines: safeLines,
      speakerSheet: undefined,
      speakerName: undefined,
      speakerImage: undefined,
      standeeSide: undefined,
      text: safeLines[0]?.text ?? ''
    })
  }

  const lineCastMember = (line: StoryDialogueLine): SceneCastMember | null => {
    if (line.castId && castById.has(line.castId)) return castById.get(line.castId)!
    if (line.speakerSheet?.trim()) {
      return cast.find((c) => c.sheetId === line.speakerSheet?.trim()) ?? null
    }
    if (line.speakerName?.trim()) {
      return cast.find((c) => c.name.toLowerCase() === line.speakerName?.trim().toLowerCase()) ?? null
    }
    return null
  }

  const updateLine = (idx: number, patch: Partial<StoryDialogueLine>) => {
    commit(
      cast,
      rawLines.map((l, li) => (li === idx ? { ...l, ...patch } : l))
    )
  }

  /** Clears a line's portrait override (and any stale portrait baked onto a sheet-backed cast entry). */
  const clearLinePortrait = (idx: number) => {
    const line = rawLines[idx]
    const member = line ? lineCastMember(line) : null
    const nextCast =
      member?.sheetId && member.portrait
        ? cast.map((c) => (c.id === member.id ? { ...c, portrait: undefined } : c))
        : cast
    const nextLines = rawLines.map((l, li) => (li === idx ? { ...l, speakerImage: undefined } : l))
    commit(nextCast, nextLines)
  }

  /** Assign a line directly to any Character Sheet / NPC — auto-reuses or adds a cast entry behind the scenes! */
  const assignCharacterToLine = (idx: number, ch: CharacterChoice) => {
    const existing = cast.find((c) => c.sheetId === ch.id)
    const member: SceneCastMember = existing ?? {
      id: `cast_${Date.now().toString(36)}`,
      sheetId: ch.id,
      name: ch.name,
      defaultSide: cast.length % 2 === 0 ? 'left' : 'right'
    }
    const nextCast = existing ? cast : [...cast, member]
    const nextLines = rawLines.map((l, li) =>
      li === idx
        ? {
            ...l,
            castId: member.id,
            speakerSheet: undefined,
            speakerName: undefined,
            speakerImage: undefined,
            standeeSide: undefined
          }
        : l
    )
    commit(nextCast, nextLines)
  }

  const assignDynamicActorToLine = (idx: number, actor: DynamicActorDef) => {
    const existing = cast.find((c) => c.sheetId === actor.token)
    const member: SceneCastMember = existing ?? {
      id: `cast_${Date.now().toString(36)}`,
      sheetId: actor.token,
      name: actor.shortLabel,
      defaultSide: actor.token === '@player' ? 'left' : 'right'
    }
    const nextCast = existing ? cast : [...cast, member]
    const nextLines = rawLines.map((l, li) =>
      li === idx
        ? {
            ...l,
            castId: member.id,
            speakerSheet: undefined,
            speakerName: undefined,
            speakerImage: undefined,
            standeeSide: undefined
          }
        : l
    )
    commit(nextCast, nextLines)
  }

  const assignCustomToLine = (
    idx: number,
    custom: { name: string; portrait?: string; defaultSide: 'left' | 'center' | 'right' }
  ) => {
    const member: SceneCastMember = {
      id: `cast_${Date.now().toString(36)}`,
      name: custom.name,
      ...(custom.portrait ? { portrait: custom.portrait } : {}),
      defaultSide: custom.defaultSide
    }
    const nextLines = rawLines.map((l, li) =>
      li === idx
        ? {
            ...l,
            castId: member.id,
            speakerSheet: undefined,
            speakerName: undefined,
            speakerImage: undefined,
            standeeSide: undefined
          }
        : l
    )
    commit([...cast, member], nextLines)
  }

  const assignLineCast = (idx: number, member: SceneCastMember | null) => {
    updateLine(idx, {
      castId: member?.id,
      speakerSheet: undefined,
      speakerName: undefined,
      speakerImage: undefined,
      standeeSide: undefined
    })
  }

  const resolvedLines = useMemo(() => resolveSceneLines(d), [d])

  // Track all portrait assets previously used per speaker in this scene for 1-click expression reuse!
  const scenePortraitsBySpeaker = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const l of rawLines) {
      const key = l.castId || l.speakerSheet || l.speakerName || ''
      const img = l.speakerImage?.trim()
      if (!key || !img) continue
      const list = map.get(key) ?? []
      if (!list.includes(img)) list.push(img)
      map.set(key, list)
    }
    for (const c of cast) {
      if (c.portrait?.trim()) {
        const list = map.get(c.id) ?? []
        if (!list.includes(c.portrait.trim())) list.unshift(c.portrait.trim())
        map.set(c.id, list)
      }
    }
    return map
  }, [rawLines, cast])

  const insertLineAt = (atIdx: number, member: SceneCastMember | null) => {
    const clamped = Math.max(0, Math.min(rawLines.length, atIdx))
    const next: StoryDialogueLine = {
      id: `l_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      ...(member ? { castId: member.id } : {}),
      text: ''
    }
    const copy = [...rawLines]
    copy.splice(clamped, 0, next)
    commit(cast, copy)
    onFocusIndex?.(clamped)
  }

  const insertPlayerLineAt = (atIdx: number) => {
    const playerDef = SPEAKABLE_DYNAMIC_ACTORS[0]
    const existing = cast.find((c) => c.sheetId === playerDef.token)
    const member: SceneCastMember = existing ?? {
      id: `cast_${Date.now().toString(36)}`,
      sheetId: playerDef.token,
      name: playerDef.shortLabel,
      defaultSide: 'left'
    }
    const nextCast = existing ? cast : [...cast, member]
    const clamped = Math.max(0, Math.min(rawLines.length, atIdx))
    const copy = [...rawLines]
    copy.splice(clamped, 0, {
      id: `l_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      castId: member.id,
      text: ''
    })
    commit(nextCast, copy)
    onFocusIndex?.(clamped)
  }

  const insertCueAt = (atIdx: number) => {
    const clamped = Math.max(0, Math.min(rawLines.length, atIdx))
    const copy = [...rawLines]
    copy.splice(clamped, 0, {
      id: `cue_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      cueOnly: true,
      cueHoldMs: -1,
      text: ''
    })
    commit(cast, copy)
    onFocusIndex?.(clamped)
  }

  const insertNewBeatAt = (atIdx: number) => {
    const clamped = Math.max(0, Math.min(rawLines.length, atIdx))
    const nextBeatNum = groupLinesIntoBeats(rawLines).length + 1
    const copy = [...rawLines]
    copy.splice(clamped, 0, {
      id: `l_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      beatStart: true,
      beatTitle: `Beat ${nextBeatNum}`,
      text: ''
    })
    commit(cast, copy)
    onFocusIndex?.(clamped)
  }

  const splitLineIntoBeat = (idx: number) => {
    if (idx <= 0) return
    const nextBeatNum = groupLinesIntoBeats(rawLines).length + 1
    updateLine(idx, {
      beatStart: true,
      beatTitle: rawLines[idx]?.beatTitle || `Beat ${nextBeatNum}`
    })
  }

  const appendPlayerLine = () => insertPlayerLineAt(rawLines.length)

  const appendLineFor = (member: SceneCastMember | null) => insertLineAt(rawLines.length, member)

  const toggleLineExitSlot = (idx: number, side: StageSlotSide) => {
    const cur = rawLines[idx]?.exitSlots ?? []
    const next = cur.includes(side) ? cur.filter((s) => s !== side) : [...cur, side]
    updateLine(idx, { exitSlots: next.length ? next : undefined })
  }

  const handleDropLineToBeat = (fromIdx: number, targetBeatIdx: number, insertLocalPos: number) => {
    const moved = moveLineToBeatPosition(rawLines, fromIdx, targetBeatIdx, insertLocalPos)
    commit(cast, moved.lines)
    onFocusIndex?.(moved.newIndex)
  }

  const handleDropBeat = (fromBeatIdx: number, insertBeatIdx: number) => {
    const moved = moveBeatGroup(rawLines, fromBeatIdx, insertBeatIdx)
    commit(cast, moved.lines)
    onFocusIndex?.(moved.newFocusIndex)
  }

  const { activeDrag, lineDrop, beatDropIdx, beginLineDrag, beginBeatDrag } = useBeatPointerDrag({
    containerRef: beatsListRef,
    onDropLineToBeat: handleDropLineToBeat,
    onDropBeat: handleDropBeat
  })

  const deleteLine = (idx: number) => {
    const removing = rawLines[idx]
    const nextLines = rawLines.filter((_, li) => li !== idx)
    // If deleting the first line of a Beat, preserve the Beat boundary on the next line inside that Beat
    if (removing?.beatStart && nextLines[idx] && !nextLines[idx].beatStart) {
      nextLines[idx] = {
        ...nextLines[idx],
        beatStart: true,
        beatTitle: removing.beatTitle,
        beatKeepStage: removing.beatKeepStage,
        beatEffects: removing.beatEffects
      }
    }
    commit(cast, nextLines)
    if (focusIndex >= nextLines.length) onFocusIndex?.(Math.max(0, nextLines.length - 1))
  }

  const baseSceneEffects = useMemo(
    () =>
      resolveActiveEffects({
        weather: d.weather,
        moodPreset: d.moodPreset,
        moodStrength: d.moodStrength,
        effects: d.effects
      }),
    [d.weather, d.moodPreset, d.moodStrength, d.effects]
  )
  const safeFocus = Math.min(Math.max(0, focusIndex), Math.max(0, rawLines.length - 1))
  const beatGroups = useMemo(() => groupLinesIntoBeats(rawLines), [rawLines])

  return (
    <div className="flex flex-col gap-2.5">
      {/* Live Interactive Visual Novel Mini-Stage Diorama (Multi-Character Left / Center / Right + Beat Filmstrip) */}
      <SceneStageDiorama
        nodeData={d}
        nodeTitle={node.title}
        resolvedLines={resolvedLines}
        focusIndex={safeFocus}
        collapsed={stageCollapsed}
        onToggleCollapse={() => setStageCollapsed((v) => !v)}
        onFocusIndex={(i) => onFocusIndex?.(i)}
        onMoveSpeakerToSlot={(side) => updateLine(safeFocus, { standeeSide: side })}
        onExitSlot={(side) => toggleLineExitSlot(safeFocus, side)}
        onToggleClearStage={() =>
          updateLine(safeFocus, { clearStage: !rawLines[safeFocus]?.clearStage || undefined })
        }
        onPickActivePortrait={(assetId) => updateLine(safeFocus, { speakerImage: assetId })}
      />

      {/* Clickable-prop choices: each prop's own "Sends → variable" is set on the prop; this stores whichever was clicked. */}
      <PickedVarField
        label="Clicked choice →"
        value={d.choiceVar}
        opts={opts}
        onChange={(choiceVar) => onPatchData({ choiceVar })}
      />

      {/* Freeform Player Response ("Write your own") — sends player input to {{var}} / Custom Response port / Agent DM */}
      <div className="flex flex-col gap-2 border border-line/45 tone-panel-50 p-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onPatchData({ allowDmImprov: !d.allowDmImprov })}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 border px-2.5 font-ui text-[10.5px] font-semibold cursor-pointer',
              d.allowDmImprov
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-line/45 tone-well-60 text-dim hover:text-ink'
            )}
          >
            {d.allowDmImprov ? <Check className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
            Allow custom response (Write your own)
          </button>
          {d.allowDmImprov && (
            <span className="font-ui text-[10px] text-dim">
              Exposes <strong className="text-accent">Custom Response</strong> output &amp; writes{' '}
              <code className="font-data text-tint-cyan">{`{{${d.varName?.trim() || 'own_words'}}}`}</code>
            </span>
          )}
        </div>
        {d.allowDmImprov && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[170px_1fr]">
            <Field label="Save to {{var}}">
              <VarKeyPicker
                value={d.varName || 'own_words'}
                options={opts.flags}
                placeholder="own_words"
                onChange={(v) => onPatchData({ varName: v || undefined })}
              />
            </Field>
            <Field label="Input Placeholder">
              <StoryLinkInput
                value={d.promptPlaceholder ?? ''}
                onValue={(promptPlaceholder) =>
                  onPatchData({ promptPlaceholder: promptPlaceholder.trim() ? promptPlaceholder : undefined })
                }
                placeholder="Say or do anything — sent to the agent / DM…"
              />
            </Field>
          </div>
        )}
      </div>

      {/* Visual Theatrical Beat Sections ([Beat 1], [Beat 2], [Beat 3] — collapsible & drag-reorderable!) */}
      <div ref={beatsListRef} className="flex flex-col gap-3">
        {beatGroups.map((beat) => {
          const beatHeadLine = rawLines[beat.startIndex]
          const beatKey = beatHeadLine?.id ?? `b-${beat.beatIndex}`
          const isCollapsed = Boolean(collapsedBeats[beatKey])
          const beatEndIdx = beat.lineIndices[beat.lineIndices.length - 1] ?? beat.startIndex
          const beatHasFocus = beat.lineIndices.includes(safeFocus)
          const isDraggingThisBeat =
            activeDrag?.payload.kind === 'beat' && activeDrag.payload.fromBeatIdx === beat.beatIndex
          const showBeatDropBefore =
            activeDrag?.payload.kind === 'beat' && beatDropIdx === beat.beatIndex
          const showBeatDropAfter =
            activeDrag?.payload.kind === 'beat' &&
            beat.beatIndex === beatGroups.length - 1 &&
            beatDropIdx === beatGroups.length

          return (
            <div key={beatKey} data-drop-beat={beat.beatIndex} className="flex flex-col">
              {showBeatDropBefore && <div className="mb-1.5 h-1 w-full bg-tint-cyan shadow-sm" />}
              <section
                className={cn(
                  'flex flex-col border transition-colors',
                  isDraggingThisBeat && 'opacity-40',
                  beatHasFocus ? 'border-tint-cyan/55 tone-well-40' : 'border-line/45 tone-well-30',
                  activeDrag?.payload.kind === 'line' &&
                    lineDrop?.beatIdx === beat.beatIndex &&
                    'border-accent/80'
                )}
              >
                {/* Beat Section Header */}
                <div
                  data-drop-beat-header={beat.beatIndex}
                  className={cn(
                    'flex flex-wrap items-center justify-between gap-2 tone-panel-70 px-2.5 py-1.5',
                    !isCollapsed && 'border-b border-line/40',
                    activeDrag?.payload.kind === 'line' &&
                      lineDrop?.beatIdx === beat.beatIndex &&
                      lineDrop.localPos === 0 &&
                      isCollapsed &&
                      'bg-accent/15'
                  )}
                >
                  <div className="flex min-w-0 items-center gap-1">
                    <span
                      title="Drag to reorder Beat"
                      onPointerDown={(e) => {
                        e.stopPropagation()
                        beginBeatDrag(e, beat.beatIndex, beat.title)
                      }}
                      className="inline-flex items-center gap-1 cursor-grab active:cursor-grabbing text-faint hover:text-tint-cyan"
                    >
                      <GripVertical className="h-3.5 w-3.5 shrink-0" />
                    </span>
                    <button
                      type="button"
                      title={isCollapsed ? 'Expand Beat' : 'Collapse Beat'}
                      onClick={() => setCollapsedBeats((prev) => ({ ...prev, [beatKey]: !prev[beatKey] }))}
                      className="flex h-5 w-4 shrink-0 items-center justify-center text-dim hover:text-ink cursor-pointer"
                    >
                      {isCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                    <Clapperboard className="h-3.5 w-3.5 shrink-0 text-tint-cyan" />
                    <DraftInput
                      value={beatHeadLine?.beatTitle ?? `Beat ${beat.beatIndex + 1}`}
                      onValue={(next) => updateLine(beat.startIndex, { beatTitle: next.trim() || undefined })}
                      placeholder={`Beat ${beat.beatIndex + 1}`}
                      className="h-6 w-40 border border-transparent bg-transparent px-1 font-display text-[11.5px] font-bold text-ink hover:border-line/50 focus:border-accent focus:tone-well-80 focus:outline-none"
                    />
                    <span className="font-data text-[9.5px] text-faint">
                      {beat.lineIndices.length} {beat.lineIndices.length === 1 ? 'line' : 'lines'}
                    </span>
                  </div>

                <div className="flex items-center gap-1.5">
                  <Popover
                    side="bottom"
                    align="end"
                    className="w-[340px] max-h-[65vh] overflow-y-auto p-2.5"
                    trigger={
                      <span
                        title="Persistent visual effects for this entire Beat (e.g. Vignette, Rain, Noir)"
                        className={cn(
                          'inline-flex h-5 items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                          beatHeadLine?.beatEffects?.length
                            ? 'border-accent bg-accent/15 text-accent'
                            : 'border-line/55 tone-panel-80 text-dim hover:border-accent hover:text-ink'
                        )}
                      >
                        <Sparkles className="h-2.5 w-2.5" />
                        <span>{beatHeadLine?.beatEffects?.length ? `Beat FX (${beatHeadLine.beatEffects.length})` : 'Beat FX'}</span>
                      </span>
                    }
                  >
                    <div className="flex flex-col gap-2">
                      <span className="font-label text-[9.5px] font-bold caps-8 text-accent">
                        {beat.title} — Persistent Beat FX
                      </span>
                      <span className="text-[10px] text-dim">
                        Stays on across every line in this Beat and resets cleanly at the next Beat.
                      </span>
                      <VisualEffectsPicker
                        effects={beatHeadLine?.beatEffects ?? []}
                        compact
                        onChange={(beatEffects) =>
                          updateLine(beat.startIndex, { beatEffects: beatEffects.length ? beatEffects : undefined })
                        }
                      />
                    </div>
                  </Popover>
                  {beat.beatIndex > 0 && (
                    <>
                      <button
                        type="button"
                        title={
                          beat.keepStage
                            ? 'Stage characters, camera & FX carry over from previous Beat — click to reset instead'
                            : 'Stage, camera & Beat FX reset cleanly at start of this Beat — click to keep all'
                        }
                        onClick={() =>
                          updateLine(beat.startIndex, { beatKeepStage: !beat.keepStage || undefined })
                        }
                        className={cn(
                          'inline-flex h-5 items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                          beat.keepStage
                            ? 'border-line/55 tone-panel-80 text-dim hover:text-ink'
                            : 'border-tint-cyan/55 bg-tint-cyan/12 text-tint-cyan'
                        )}
                      >
                        <Eraser className="h-2.5 w-2.5" />
                        <span>{beat.keepStage ? 'Keeps Stage' : 'Resets Stage'}</span>
                      </button>
                      <button
                        type="button"
                        title="Merge this Beat back into the previous Beat"
                        onClick={() =>
                          updateLine(beat.startIndex, {
                            beatStart: undefined,
                            beatTitle: undefined,
                            beatKeepStage: undefined,
                            beatEffects: undefined
                          })
                        }
                        className="font-ui text-[9.5px] font-semibold text-dim hover:text-alert cursor-pointer"
                      >
                        Merge ↑
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Collapsible Lines & Inline Cues Inside This Beat */}
              {!isCollapsed && (
              <div className="flex flex-col px-2 py-1">
                {beat.beatIndex === 0 && (
                  <InsertLineDivider
                    atIndex={0}
                    cast={cast}
                    showNewBeat={false}
                    onInsertNarrator={() => insertLineAt(0, null)}
                    onInsertPlayer={() => insertPlayerLineAt(0)}
                    onInsertCast={(m) => insertLineAt(0, m)}
                    onInsertCue={() => insertCueAt(0)}
                    onInsertBeat={() => insertNewBeatAt(0)}
                  />
                )}

                {beat.lineIndices.map((idx, localIdx) => {
                  const line = rawLines[idx]
                  const isFocused = idx === safeFocus
                  const lineEffects = line.effects ?? []
                  const lineSfx = line.sfx ?? []
                  const isDraggingThisLine =
                    activeDrag?.payload.kind === 'line' && activeDrag.payload.fromIdx === idx
                  const showDropBefore =
                    activeDrag?.payload.kind === 'line' &&
                    lineDrop?.beatIdx === beat.beatIndex &&
                    lineDrop.localPos === localIdx
                  const showDropAfter =
                    activeDrag?.payload.kind === 'line' &&
                    localIdx === beat.lineIndices.length - 1 &&
                    lineDrop?.beatIdx === beat.beatIndex &&
                    lineDrop.localPos === beat.lineIndices.length

                  // Inline VFX / SFX Stage Cue Card (no dialogue box — plays FX/SFX/backdrop cut seamlessly!)
                  if (line.cueOnly) {
                    return (
                      <div key={line.id} className="flex flex-col">
                        {showDropBefore && <div className="my-1 h-0.5 w-full bg-accent shadow-sm" />}
                        <div
                          data-drop-line
                          data-beat-idx={beat.beatIndex}
                          data-local-idx={localIdx}
                          onClick={() => onFocusIndex?.(idx)}
                          className={cn(
                            'flex flex-col gap-2 border border-dashed p-2 transition-colors',
                            isDraggingThisLine && 'opacity-40',
                            isFocused
                              ? 'border-accent bg-accent/10'
                              : 'border-accent/45 tone-panel-60 hover:border-accent/75'
                          )}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5">
                              <span
                                title="Drag to reorder cue or move Beat"
                                onPointerDown={(e) => {
                                  e.stopPropagation()
                                  beginLineDrag(e, idx, `Stage Cue #${idx + 1}`)
                                }}
                                className="inline-flex items-center gap-1 bg-accent/20 px-1.5 py-0.5 font-label text-[9.5px] font-bold caps-8 text-accent cursor-grab active:cursor-grabbing"
                              >
                                <GripVertical className="h-3 w-3" />
                                <Zap className="h-3 w-3" />
                                Stage Cue #{idx + 1}
                              </span>
                              <div className="inline-flex items-center gap-0.5">
                                {CUE_HOLD_PRESETS.map((p) => (
                                  <button
                                    key={p.ms}
                                    type="button"
                                    title={p.title}
                                    onClick={() => updateLine(idx, { cueHoldMs: p.ms })}
                                    className={cn(
                                      'border px-1.5 py-0.5 font-data text-[9.5px] font-semibold cursor-pointer',
                                      (line.cueHoldMs ?? -1) === p.ms
                                        ? 'border-accent bg-accent/20 text-accent'
                                        : 'border-line/45 tone-panel-80 text-dim hover:text-ink'
                                    )}
                                  >
                                    {p.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="flex items-center gap-1">
                              <Popover
                                side="bottom"
                                align="end"
                                className="w-[360px] max-h-[65vh] overflow-y-auto p-2.5"
                                trigger={
                                  <span
                                    title="Cue Camera Shot (Zoom in on character face or Reset to Wide)"
                                    className={cn(
                                      'inline-flex h-5 items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                                      line.cameraReset || (line.camera && !isDefaultStageCamera(line.camera))
                                        ? 'border-tint-cyan bg-tint-cyan/15 text-tint-cyan'
                                        : 'border-line/50 tone-panel-80 text-dim hover:border-tint-cyan hover:text-ink'
                                    )}
                                  >
                                    <Camera className="h-2.5 w-2.5" />
                                    <span>
                                      {line.cameraReset
                                        ? 'Reset Cam'
                                        : line.camera && !isDefaultStageCamera(line.camera)
                                          ? `${(line.camera.zoom ?? 1).toFixed(1)}×`
                                          : 'Cam'}
                                    </span>
                                  </span>
                                }
                              >
                                <div className="flex flex-col gap-2">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => updateLine(idx, { camera: undefined, cameraReset: !line.cameraReset || undefined })}
                                      className={cn(
                                        'inline-flex h-5 items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                                        line.cameraReset
                                          ? 'border-tint-cyan bg-tint-cyan/20 text-tint-cyan'
                                          : 'border-line/50 tone-well-60 text-dim hover:text-ink'
                                      )}
                                    >
                                      <RotateCcw className="h-2.5 w-2.5" />
                                      Wide / Reset
                                    </button>
                                    {QUICK_CAMERA_SHOTS.map((shot) => (
                                      <button
                                        key={shot.id}
                                        type="button"
                                        onClick={() => updateLine(idx, { camera: shot.camera, cameraReset: undefined })}
                                        className="h-5 border border-line/50 tone-well-60 px-1.5 font-ui text-[9.5px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
                                      >
                                        {shot.label}
                                      </button>
                                    ))}
                                  </div>
                                  <CameraDirectorPanel
                                    value={line.camera}
                                    backdropImage={line.image ?? d.image}
                                    compact
                                    onChange={(camera) => updateLine(idx, { camera, cameraReset: undefined })}
                                  />
                                </div>
                              </Popover>
                              <button
                                type="button"
                                title="Optional backdrop cut on this cue"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openArtMenu(e, {
                                    title: `Cue Backdrop — #${idx + 1}`,
                                    prompt: line.text || node.title,
                                    currentImage: line.image ?? null,
                                    onPicked: (assetId) => updateLine(idx, { image: assetId || undefined })
                                  })
                                }}
                                className={cn(
                                  'inline-flex h-5 items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                                  line.image
                                    ? 'border-accent bg-accent/15 text-accent'
                                    : 'border-line/50 tone-panel-80 text-dim hover:text-ink'
                                )}
                              >
                                <Images className="h-2.5 w-2.5" />
                                <span>{line.image ? 'Backdrop' : '+ Art'}</span>
                              </button>
                              {line.image && (
                                <button
                                  type="button"
                                  title="Clear cue backdrop"
                                  onClick={() => updateLine(idx, { image: undefined })}
                                  className="text-dim hover:text-alert cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              )}
                              {idx > beat.startIndex && (
                                <button
                                  type="button"
                                  title="Split into a new Beat starting here"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    splitLineIntoBeat(idx)
                                  }}
                                  className="text-dim hover:text-tint-cyan cursor-pointer"
                                >
                                  <Scissors className="h-3 w-3" />
                                </button>
                              )}
                              {rawLines.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => deleteLine(idx)}
                                  className="text-dim hover:text-alert cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <VisualEffectsPicker
                            effects={lineEffects}
                            compact
                            onChange={(effects) => updateLine(idx, { effects: effects.length ? effects : undefined })}
                            onPreviewImpact={onPreviewImpact}
                          />

                          <div className="flex flex-wrap items-center gap-2">
                            <SfxStrip sfx={lineSfx} onChange={(sfx) => updateLine(idx, { sfx })} />
                            <DraftInput
                              value={line.text}
                              onValue={(text) => updateLine(idx, { text })}
                              placeholder="Optional brief banner text (blank = VFX/SFX only)…"
                              className={`${INP} min-w-[160px] flex-1`}
                            />
                          </div>
                        </div>
                        {showDropAfter && <div className="my-1 h-0.5 w-full bg-accent shadow-sm" />}

                        <InsertLineDivider
                          atIndex={idx + 1}
                          cast={cast}
                          onInsertNarrator={() => insertLineAt(idx + 1, null)}
                          onInsertPlayer={() => insertPlayerLineAt(idx + 1)}
                          onInsertCast={(m) => insertLineAt(idx + 1, m)}
                          onInsertCue={() => insertCueAt(idx + 1)}
                          onInsertBeat={() => insertNewBeatAt(idx + 1)}
                        />
                      </div>
                    )
                  }

                  const member = lineCastMember(line)
                  const effectiveSide = line.standeeSide ?? member?.defaultSide ?? 'left'
                  const effectiveSheet = member?.sheetId ?? line.speakerSheet?.trim()
                  const hasAnySpeaker = Boolean(member || line.speakerName?.trim() || effectiveSheet || line.speakerImage?.trim())
                  const isRightAligned = hasAnySpeaker && effectiveSide === 'right'
                  const hasPortraitOverride = Boolean(
                    line.speakerImage?.trim() || (member?.sheetId && member.portrait?.trim())
                  )
                  const resolvedSpeakerLabel =
                    line.speakerName?.trim() ||
                    member?.name ||
                    (effectiveSheet
                      ? dynamicActorDef(effectiveSheet)?.shortLabel || nameBySheetId.get(effectiveSheet) || showName(effectiveSheet)
                      : '')
                  const hasNameOverride = Boolean(line.speakerName && line.speakerName !== member?.name)
                  const hasBackdropOverride = Boolean(line.image)
                  const hasCameraOverride = Boolean(line.camera && !isDefaultStageCamera(line.camera))
                  const lineExits = line.exitSlots ?? []
                  const speakerKey = member?.id || line.speakerSheet || line.speakerName || ''
                  const savedPortraits = speakerKey ? (scenePortraitsBySpeaker.get(speakerKey) ?? []) : []
                  const hasAnyOverride =
                    hasPortraitOverride ||
                    hasNameOverride ||
                    hasBackdropOverride ||
                    hasCameraOverride ||
                    Boolean(line.cameraReset) ||
                    Boolean(line.clearStage) ||
                    Boolean(line.clearEffects) ||
                    Boolean(line.removeEffects?.length) ||
                    lineExits.length > 0 ||
                    lineEffects.length > 0 ||
                    lineSfx.length > 0

          const portraitThumb = hasAnySpeaker ? (
            savedPortraits.length > 1 ? (
              <Popover
                side="bottom"
                align={isRightAligned ? 'end' : 'start'}
                className="w-[240px] p-2"
                trigger={
                  <span
                    title={`Switch ${line.speakerName || member?.name || 'speaker'}'s portrait / expression`}
                    className={cn(
                      'group/pic relative block shrink-0 overflow-hidden border transition-colors cursor-pointer',
                      hasPortraitOverride
                        ? 'border-accent ring-1 ring-accent/50'
                        : 'border-line/55 hover:border-accent'
                    )}
                  >
                    <CastAvatar
                      member={{
                        sheetId: member?.sheetId ?? line.speakerSheet,
                        portrait: line.speakerImage || member?.portrait,
                        name: line.speakerName || member?.name || ''
                      }}
                      size={44}
                    />
                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-bg/65 opacity-0 transition-opacity group-hover/pic:opacity-100">
                      <ImagePlus className="h-3.5 w-3.5 text-accent" />
                    </span>
                  </span>
                }
              >
                {(close) => (
                  <div className="flex flex-col gap-2">
                    <span className="font-label text-[9px] font-bold caps-10 text-accent">
                      Expressions in Scene
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {savedPortraits.map((pid) => (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => {
                            updateLine(idx, { speakerImage: pid })
                            close()
                          }}
                          className={cn(
                            'h-12 w-12 overflow-hidden border cursor-pointer',
                            line.speakerImage === pid ? 'border-accent ring-1 ring-accent' : 'border-line/50 hover:border-accent'
                          )}
                        >
                          <AssetMedia id={pid} className="h-full w-full object-cover object-top" />
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-1.5 border-t border-line/35 pt-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          close()
                          openArtMenu(e, {
                            title: `Portrait — ${line.speakerName || member?.name || `Line #${idx + 1}`}`,
                            prompt: `${line.speakerName || member?.name || node.title} ${line.text?.slice(0, 80) || ''}`.trim(),
                            currentImage: line.speakerImage || member?.portrait || null,
                            onPicked: (assetId) => updateLine(idx, { speakerImage: assetId || undefined })
                          })
                        }}
                        className="inline-flex items-center gap-1 font-ui text-[10.5px] font-semibold text-accent hover:underline cursor-pointer"
                      >
                        <ImagePlus className="h-3 w-3" />
                        Pick / Generate…
                      </button>
                      {hasPortraitOverride && (
                        <button
                          type="button"
                          onClick={() => {
                            clearLinePortrait(idx)
                            close()
                          }}
                          className="font-ui text-[10px] text-alert hover:underline cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </Popover>
            ) : (
              <button
                type="button"
                title={
                  hasPortraitOverride
                    ? `Custom portrait set for Line #${idx + 1} — click to change`
                    : `Click to override ${line.speakerName || member?.name || 'speaker'}'s portrait for Line #${idx + 1}`
                }
                onClick={(e) => {
                  e.stopPropagation()
                  openArtMenu(e, {
                    title: `Portrait — ${line.speakerName || member?.name || `Line #${idx + 1}`}`,
                    prompt: `${line.speakerName || member?.name || node.title} ${line.text ? `— ${line.text.slice(0, 80)}` : ''}`.trim(),
                    currentImage: line.speakerImage || member?.portrait || null,
                    onPicked: (assetId) => updateLine(idx, { speakerImage: assetId || undefined })
                  })
                }}
                className={cn(
                  'group/pic relative shrink-0 overflow-hidden border transition-colors cursor-pointer',
                  hasPortraitOverride
                    ? 'border-accent ring-1 ring-accent/50'
                    : 'border-line/55 hover:border-accent'
                )}
              >
                <CastAvatar
                  member={{
                    sheetId: member?.sheetId ?? line.speakerSheet,
                    portrait: line.speakerImage || member?.portrait,
                    name: line.speakerName || member?.name || ''
                  }}
                  size={44}
                />
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-bg/65 opacity-0 transition-opacity group-hover/pic:opacity-100">
                  <ImagePlus className="h-3.5 w-3.5 text-accent" />
                </span>
              </button>
            )
          ) : null

          return (
            <div key={line.id} className="flex flex-col">
              {showDropBefore && <div className="my-1 h-0.5 w-full bg-accent shadow-sm" />}
              <div
                data-drop-line
                data-beat-idx={beat.beatIndex}
                data-local-idx={localIdx}
                onClick={() => onFocusIndex?.(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault()
                    insertLineAt(idx + 1, member)
                  }
                }}
                className={cn(
                  'flex gap-2.5 border p-2 transition-colors',
                  isDraggingThisLine && 'opacity-40',
                  isRightAligned && 'flex-row-reverse',
                  !hasAnySpeaker && 'mx-2 border-dashed',
                  isFocused
                    ? isRightAligned
                      ? 'border-accent/70 border-r-2 border-r-accent tone-panel-70'
                      : 'border-accent/70 border-l-2 border-l-accent tone-panel-70'
                    : isRightAligned
                      ? 'border-line/45 border-r-2 border-r-line tone-well-50 hover:border-line'
                      : 'border-line/45 border-l-2 border-l-line tone-well-50 hover:border-line'
                )}
              >
                {/* Visual 44×44 Character Portrait Column with direct 1-click × unset when overridden */}
                {portraitThumb && (
                  <div className="relative shrink-0 pt-0.5">
                    {portraitThumb}
                    {hasPortraitOverride && (
                      <button
                        type="button"
                        title="Unset portrait override (revert to default)"
                        onClick={(e) => {
                          e.stopPropagation()
                          clearLinePortrait(idx)
                        }}
                        className="absolute -right-1 -top-0.5 z-10 flex h-4 w-4 items-center justify-center border border-accent bg-bg text-accent hover:border-alert hover:text-alert cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </div>
                )}

                {/* Speech Bubble Body */}
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className={cn('flex items-center justify-between gap-1.5', isRightAligned && 'flex-row-reverse')}>
                    <div className={cn('flex min-w-0 items-center gap-1.5', isRightAligned && 'flex-row-reverse')}>
                      <span
                        title="Drag to reorder line or move Beat"
                        onPointerDown={(e) => {
                          e.stopPropagation()
                          beginLineDrag(e, idx, `#${idx + 1} ${resolvedSpeakerLabel || 'Narrator'}`)
                        }}
                        className="inline-flex items-center gap-0.5 text-faint hover:text-accent cursor-grab active:cursor-grabbing"
                      >
                        <GripVertical className="h-3.5 w-3.5" />
                        <span className="font-data text-[10px] font-bold">#{idx + 1}</span>
                      </span>

                      <LineSpeakerPicker
                        lineNumber={idx + 1}
                        activeMember={member}
                        hasAnySpeaker={hasAnySpeaker}
                        sceneCast={cast}
                        characters={characters}
                        onPickNarrator={() => assignLineCast(idx, null)}
                        onPickDynamicActor={(actor) => assignDynamicActorToLine(idx, actor)}
                        onPickCastMember={(m) => assignLineCast(idx, m)}
                        onPickCharacter={(ch) => assignCharacterToLine(idx, ch)}
                        onCreateCustom={(custom) => assignCustomToLine(idx, custom)}
                        trigger={
                          <span
                            title="Change speaker (Player, Party, character, custom voice, or Narrator)"
                            className="inline-flex h-6 items-center gap-1.5 border border-line/55 tone-panel-80 px-2 hover:border-accent cursor-pointer"
                          >
                            {resolvedSpeakerLabel ? (
                              <>
                                <span className="max-w-[160px] truncate font-display text-[11.5px] font-bold text-ink">
                                  {resolvedSpeakerLabel}
                                </span>
                                {effectiveSheet && isDynamicActorRef(effectiveSheet) && (
                                  <span className="font-label text-[8.5px] font-bold uppercase text-tint-cyan">
                                    Live
                                  </span>
                                )}
                              </>
                            ) : (
                              <>
                                <BookOpen className="h-3 w-3 text-dim" />
                                <span className="font-ui text-[11px] font-semibold text-dim">Narrator</span>
                              </>
                            )}
                          </span>
                        }
                      />

                      {hasAnySpeaker && (
                        <button
                          type="button"
                          title="Clear speaker back to Narrator"
                          onClick={(e) => {
                            e.stopPropagation()
                            assignLineCast(idx, null)
                          }}
                          className="text-faint hover:text-alert cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    {/* Compact Per-Line Action Rail */}
                    <div className="flex shrink-0 items-center gap-1">
                      {hasAnySpeaker && (
                        <div className="flex items-center border border-line/45">
                          {SIDES.map((side) => (
                            <button
                              key={side}
                              type="button"
                              title={`Place speaker on ${side}`}
                              onClick={() => updateLine(idx, { standeeSide: side })}
                              className={cn(
                                'h-5 w-5 font-label text-[9px] font-bold uppercase cursor-pointer',
                                effectiveSide === side ? 'bg-accent/20 text-accent' : 'text-dim hover:text-ink'
                              )}
                            >
                              {side[0]}
                            </button>
                          ))}
                        </div>
                      )}

                  {/* Line Director Popover: Per-Line Portrait/Name/Backdrop Overrides + Beat Camera/FX/SFX */}
                  <Popover
                    side="bottom"
                    align="end"
                    className="w-[380px] max-h-[70vh] overflow-y-auto p-3"
                    trigger={
                      <span
                        title="Direct this line (Portrait / Name / Backdrop / Camera / FX / SFX)"
                        className={cn(
                          'inline-flex h-6 items-center gap-1 border px-1.5 font-ui text-[10px] font-semibold cursor-pointer',
                          hasAnyOverride
                            ? 'border-accent/60 bg-accent/12 text-accent'
                            : 'border-line/45 tone-panel-70 text-dim hover:border-accent hover:text-ink'
                        )}
                      >
                        <SlidersHorizontal className="h-3 w-3" />
                        <span>Direct</span>
                      </span>
                    }
                  >
                    <div className="flex flex-col gap-3">
                      <span className="font-label text-[10px] font-bold caps-8 text-accent">
                        Direct Line #{idx + 1} (Applies Only to This Line)
                      </span>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="flex items-center gap-1.5 border border-line/45 tone-well-60 p-1.5">
                          <button
                            type="button"
                            onClick={(e) =>
                              openArtMenu(e, {
                                title: `Portrait Override — Line #${idx + 1}`,
                                prompt: line.speakerName || member?.name || line.text || node.title,
                                currentImage: line.speakerImage ?? null,
                                onPicked: (assetId) => updateLine(idx, { speakerImage: assetId || undefined })
                              })
                            }
                            className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden border border-line/50 bg-bg cursor-pointer hover:border-accent"
                          >
                            {line.speakerImage ? (
                              <AssetMedia id={line.speakerImage} className="h-full w-full object-cover object-top" />
                            ) : hasAnySpeaker ? (
                              <CastAvatar
                                member={{
                                  sheetId: member?.sheetId ?? line.speakerSheet,
                                  portrait: member?.portrait,
                                  name: line.speakerName || member?.name || ''
                                }}
                                size={36}
                              />
                            ) : (
                              <ImagePlus className="h-3.5 w-3.5 text-faint" />
                            )}
                          </button>
                          <div className="flex min-w-0 flex-1 flex-col">
                            <span className="font-ui text-[10.5px] font-semibold text-ink">Portrait</span>
                            {hasPortraitOverride ? (
                              <button
                                type="button"
                                onClick={() => clearLinePortrait(idx)}
                                className="self-start font-ui text-[10px] text-alert hover:underline cursor-pointer"
                              >
                                Reset to default
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) =>
                                  openArtMenu(e, {
                                    title: `Portrait Override — Line #${idx + 1}`,
                                    prompt: line.speakerName || member?.name || line.text || node.title,
                                    currentImage: member?.portrait ?? null,
                                    onPicked: (assetId) => updateLine(idx, { speakerImage: assetId || undefined })
                                  })
                                }
                                className="self-start font-ui text-[10px] text-accent hover:underline cursor-pointer"
                              >
                                Override…
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 border border-line/45 tone-well-60 p-1.5">
                          <button
                            type="button"
                            onClick={(e) =>
                              openArtMenu(e, {
                                title: `Backdrop Override — Line #${idx + 1}`,
                                prompt: line.text || `${boardTitle} — ${node.title}`,
                                currentImage: line.image ?? null,
                                onPicked: (assetId) => updateLine(idx, { image: assetId || undefined })
                              })
                            }
                            className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden border border-line/50 bg-bg cursor-pointer"
                          >
                            {line.image ? (
                              <AssetMedia id={line.image} className="h-full w-full object-cover" />
                            ) : (
                              <Images className="h-3.5 w-3.5 text-faint" />
                            )}
                          </button>
                          <div className="flex min-w-0 flex-1 flex-col">
                            <span className="font-ui text-[10.5px] font-semibold text-ink">Backdrop</span>
                            {line.image ? (
                              <button
                                type="button"
                                onClick={() => updateLine(idx, { image: undefined })}
                                className="self-start font-ui text-[10px] text-alert hover:underline cursor-pointer"
                              >
                                Clear
                              </button>
                            ) : (
                              <span className="font-ui text-[9.5px] text-faint">Scene default</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <DraftInput
                          value={line.speakerName ?? ''}
                          onValue={(v) => updateLine(idx, { speakerName: v.trim() || undefined })}
                          placeholder={member ? `Override name (default: ${member.name})…` : 'One-off speaker name (optional)…'}
                          className={`${INP} flex-1`}
                        />
                        {line.speakerName && (
                          <button
                            type="button"
                            title="Clear name override"
                            onClick={() => updateLine(idx, { speakerName: undefined })}
                            className="flex h-7 w-7 items-center justify-center border border-line/55 text-dim hover:text-alert cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-col gap-1 border-t border-line/35 pt-2">
                        <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Line One-Shot SFX</span>
                        <SfxStrip sfx={line.sfx} onChange={(sfx) => updateLine(idx, { sfx })} />
                      </div>

                      <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Line Visual &amp; Impact FX</span>
                          <button
                            type="button"
                            onClick={() => updateLine(idx, { clearEffects: !line.clearEffects || undefined })}
                            className={cn(
                              'border px-1.5 py-0.5 font-ui text-[9px] font-semibold cursor-pointer',
                              line.clearEffects
                                ? 'border-alert bg-alert/15 text-alert'
                                : 'border-line/45 text-dim hover:border-alert hover:text-alert'
                            )}
                          >
                            {line.clearEffects ? 'Clearing Beat FX' : 'Clear Beat FX'}
                          </button>
                        </div>
                        {(() => {
                          const st = resolveStageStateAtLine(resolvedLines, idx, {
                            camera: d.camera,
                            effects: baseSceneEffects
                          })
                          if (!st.inheritedContinuousEffects.length) return null
                          return (
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="font-label text-[8.5px] font-bold caps-8 text-tint-cyan">Holding:</span>
                              {st.inheritedContinuousEffects.map((ef) => (
                                <span
                                  key={ef.id}
                                  className="inline-flex items-center gap-1 border border-tint-cyan/45 tone-panel-80 px-1.5 py-0.5 font-ui text-[9.5px] text-ink"
                                >
                                  {visualEffectDef(ef.id)?.label ?? ef.id}
                                  <button
                                    type="button"
                                    title={`Turn off ${visualEffectDef(ef.id)?.label ?? ef.id} from here`}
                                    onClick={() => {
                                      const cur = line.removeEffects ?? []
                                      if (!cur.includes(ef.id)) updateLine(idx, { removeEffects: [...cur, ef.id] })
                                    }}
                                    className="text-dim hover:text-alert cursor-pointer"
                                  >
                                    <X className="h-2.5 w-2.5" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )
                        })()}
                        <VisualEffectsPicker
                          effects={lineEffects}
                          compact
                          onChange={(effects) =>
                            updateLine(idx, { effects: effects.length ? effects : undefined })
                          }
                          onPreviewImpact={onPreviewImpact}
                        />
                      </div>

                      <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Line Camera Shot</span>
                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              onClick={() => updateLine(idx, { camera: undefined, cameraReset: !line.cameraReset || undefined })}
                              className={cn(
                                'inline-flex h-5 items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                                line.cameraReset
                                  ? 'border-tint-cyan bg-tint-cyan/20 text-tint-cyan'
                                  : 'border-line/50 tone-well-60 text-dim hover:text-ink'
                              )}
                            >
                              <RotateCcw className="h-2.5 w-2.5" />
                              Wide / Reset
                            </button>
                            {QUICK_CAMERA_SHOTS.map((shot) => (
                              <button
                                key={shot.id}
                                type="button"
                                onClick={() => updateLine(idx, { camera: shot.camera, cameraReset: undefined })}
                                className="h-5 border border-line/50 tone-well-60 px-1.5 font-ui text-[9.5px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
                              >
                                {shot.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <CameraDirectorPanel
                          value={line.camera}
                          backdropImage={line.image ?? d.image}
                          compact
                          onChange={(camera) => updateLine(idx, { camera, cameraReset: undefined })}
                        />
                      </div>
                    </div>
                  </Popover>

                  {idx > beat.startIndex && (
                    <button
                      type="button"
                      title="Split into a new Beat starting on this line (resets stage here)"
                      onClick={(e) => {
                        e.stopPropagation()
                        splitLineIntoBeat(idx)
                      }}
                      className="text-dim hover:text-tint-cyan cursor-pointer"
                    >
                      <Scissors className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    title="Insert new line directly below (Ctrl+Enter)"
                    onClick={(e) => {
                      e.stopPropagation()
                      insertLineAt(idx + 1, null)
                    }}
                    className="text-dim hover:text-accent cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  {rawLines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteLine(idx)}
                      className="text-dim hover:text-alert cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Generous Prose Editor */}
              <MarkdownEditor
                compact
                value={line.text}
                onValue={(text) => updateLine(idx, { text })}
                placeholder={
                  member
                    ? `${member.name} says… (Ctrl+Enter to insert next line)`
                    : 'Narration or stage direction… (Ctrl+Enter to insert next line)'
                }
                className={cn(`${TXT} font-serif`, !hasAnySpeaker && 'italic')}
              />

              {/* Active Override & Stage-Exit Chips — EVERY chip has a direct 1-click `×` Clear/Reset! */}
              {hasAnyOverride && (
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  {line.clearStage && (
                    <span className="inline-flex items-center gap-1 border border-alert/45 tone-panel-80 px-1.5 py-0.5 font-ui text-[10px] text-alert">
                      <Eraser className="h-2.5 w-2.5" />
                      Clear stage
                      <button
                        type="button"
                        onClick={() => updateLine(idx, { clearStage: undefined })}
                        className="text-dim hover:text-alert cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  )}
                  {lineExits.map((ex) => (
                    <span
                      key={ex}
                      className="inline-flex items-center gap-1 border border-line/60 tone-panel-80 px-1.5 py-0.5 font-ui text-[10px] text-dim"
                    >
                      Exit {ex}
                      <button
                        type="button"
                        onClick={() => toggleLineExitSlot(idx, ex)}
                        className="text-dim hover:text-alert cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                  {hasPortraitOverride && (
                    <span className="inline-flex items-center gap-1 border border-accent/45 tone-panel-80 px-1.5 py-0.5 font-ui text-[10px] text-ink">
                      <ImagePlus className="h-2.5 w-2.5 text-accent" />
                      Portrait override
                      <button
                        type="button"
                        title="Reset portrait override"
                        onClick={() => clearLinePortrait(idx)}
                        className="text-dim hover:text-alert cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  )}
                  {hasNameOverride && (
                    <span className="inline-flex items-center gap-1 border border-accent/45 tone-panel-80 px-1.5 py-0.5 font-ui text-[10px] text-ink">
                      Name: &ldquo;{line.speakerName}&rdquo;
                      <button
                        type="button"
                        title="Reset name override"
                        onClick={() => updateLine(idx, { speakerName: undefined })}
                        className="text-dim hover:text-alert cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  )}
                  {hasBackdropOverride && (
                    <span className="inline-flex items-center gap-1 border border-accent/45 tone-panel-80 px-1.5 py-0.5 font-ui text-[10px] text-ink">
                      <Images className="h-2.5 w-2.5 text-accent" />
                      Backdrop override
                      <button
                        type="button"
                        title="Clear backdrop override"
                        onClick={() => updateLine(idx, { image: undefined })}
                        className="text-dim hover:text-alert cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  )}
                  {hasCameraOverride && (
                    <span className="inline-flex items-center gap-1 border border-accent/45 tone-panel-80 px-1.5 py-0.5 font-ui text-[10px] text-ink">
                      <Camera className="h-2.5 w-2.5 text-accent" />
                      {(line.camera?.zoom ?? 1).toFixed(2)}×
                      {line.camera?.motion && line.camera.motion !== 'none' ? ` · ${line.camera.motion}` : ''}
                      <button
                        type="button"
                        title="Reset line camera"
                        onClick={() => updateLine(idx, { camera: undefined })}
                        className="text-dim hover:text-alert cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  )}
                  {line.cameraReset && (
                    <span className="inline-flex items-center gap-1 border border-tint-cyan/45 tone-panel-80 px-1.5 py-0.5 font-ui text-[10px] text-tint-cyan">
                      <RotateCcw className="h-2.5 w-2.5" />
                      Reset Camera
                      <button
                        type="button"
                        onClick={() => updateLine(idx, { cameraReset: undefined })}
                        className="text-dim hover:text-alert cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  )}
                  {line.clearEffects && (
                    <span className="inline-flex items-center gap-1 border border-alert/45 tone-panel-80 px-1.5 py-0.5 font-ui text-[10px] text-alert">
                      Clear Beat FX
                      <button
                        type="button"
                        onClick={() => updateLine(idx, { clearEffects: undefined })}
                        className="text-dim hover:text-alert cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  )}
                  {(line.removeEffects ?? []).map((offId) => (
                    <span
                      key={`off-${offId}`}
                      className="inline-flex items-center gap-1 border border-alert/45 tone-panel-80 px-1.5 py-0.5 font-ui text-[10px] text-alert"
                    >
                      Off: {visualEffectDef(offId)?.label ?? offId}
                      <button
                        type="button"
                        onClick={() => {
                          const next = (line.removeEffects ?? []).filter((x) => x !== offId)
                          updateLine(idx, { removeEffects: next.length ? next : undefined })
                        }}
                        className="text-dim hover:text-ink cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                  {lineEffects.map((ef) => (
                    <span
                      key={ef.id}
                      className="inline-flex items-center gap-1 border border-accent/45 tone-panel-80 px-1.5 py-0.5 font-ui text-[10px] text-ink"
                    >
                      <Sparkles className="h-2.5 w-2.5 text-accent" />
                      {visualEffectDef(ef.id)?.label ?? ef.id}
                      <button
                        type="button"
                        title="Remove line effect"
                        onClick={() => {
                          const next = lineEffects.filter((x) => x.id !== ef.id)
                          updateLine(idx, { effects: next.length ? next : undefined })
                        }}
                        className="text-dim hover:text-alert cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                  {lineSfx.map((cue, si) => {
                    const asset = audioAssets.find((a) => a.id === cue.trackId)
                    return (
                      <span
                        key={`${cue.trackId}-${si}`}
                        className="inline-flex items-center gap-1 border border-accent/45 tone-panel-80 px-1.5 py-0.5 font-ui text-[10px] text-ink"
                      >
                        <Volume2 className="h-2.5 w-2.5 text-accent" />
                        {asset?.name ?? cue.trackId}
                        <button
                          type="button"
                          title="Remove line SFX"
                          onClick={() => {
                            const next = lineSfx.filter((_, i) => i !== si)
                            updateLine(idx, { sfx: next.length ? next : undefined })
                          }}
                          className="text-dim hover:text-alert cursor-pointer"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </span>
                    )
                  })}
                </div>
              )}
                </div>
              </div>
              {showDropAfter && <div className="my-1 h-0.5 w-full bg-accent shadow-sm" />}

              {/* 1-Click Insert Between Lines Divider */}
              <InsertLineDivider
                atIndex={idx + 1}
                cast={cast}
                onInsertNarrator={() => insertLineAt(idx + 1, null)}
                onInsertPlayer={() => insertPlayerLineAt(idx + 1)}
                onInsertCast={(m) => insertLineAt(idx + 1, m)}
                onInsertCue={() => insertCueAt(idx + 1)}
                onInsertBeat={() => insertNewBeatAt(idx + 1)}
              />
            </div>
          )
                })}

                {/* Compact Per-Beat Footer Quick-Add (also acts as drop zone for end of this Beat) */}
                <div
                  data-drop-beat-footer={beat.beatIndex}
                  data-beat-count={beat.lineIndices.length}
                  className={cn(
                    'flex flex-wrap items-center gap-1 pt-1 pb-0.5 transition-colors',
                    activeDrag?.payload.kind === 'line' &&
                      lineDrop?.beatIdx === beat.beatIndex &&
                      lineDrop.localPos === beat.lineIndices.length &&
                      'bg-accent/10'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => insertLineAt(beatEndIdx + 1, null)}
                    className="inline-flex h-6 items-center gap-1 border border-line/50 tone-panel-80 px-2 font-ui text-[10px] font-semibold text-dim hover:border-accent hover:text-accent cursor-pointer"
                  >
                    <Plus className="h-2.5 w-2.5" />
                    Line
                  </button>
                  <button
                    type="button"
                    onClick={() => insertCueAt(beatEndIdx + 1)}
                    className="inline-flex h-6 items-center gap-1 border border-accent/45 bg-accent/10 px-2 font-ui text-[10px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
                  >
                    <Zap className="h-2.5 w-2.5" />
                    FX Cue
                  </button>
                </div>
              </div>
              )}
              </section>
              {showBeatDropAfter && <div className="mt-1.5 h-1 w-full bg-tint-cyan shadow-sm" />}
            </div>
          )
        })}
      </div>

      {activeDrag && (
        <div
          style={{ left: activeDrag.x + 14, top: activeDrag.y - 12 }}
          className={cn(
            'shell-slate pointer-events-none fixed z-[999] flex max-w-[240px] items-center gap-1.5 border px-2.5 py-1 font-display text-[11px] font-bold shadow-2xl',
            activeDrag.payload.kind === 'beat'
              ? 'border-tint-cyan text-tint-cyan'
              : 'border-accent text-accent'
          )}
        >
          <GripVertical className="h-3 w-3 shrink-0" />
          <span className="truncate">{activeDrag.payload.label}</span>
        </div>
      )}

      {/* Bottom Quick-Add Strip: + New Beat (Resets Stage), + Line, + FX Cue, + Player, or cast speaker */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-line/35 pt-2">
        <button
          type="button"
          title="Start a new theatrical Beat section (resets previous Beat's characters off stage unless unchanged)"
          onClick={() => insertNewBeatAt(rawLines.length)}
          className="inline-flex items-center gap-1 border border-tint-cyan/60 bg-tint-cyan/12 px-2.5 py-1 font-ui text-[11px] font-semibold text-tint-cyan hover:bg-tint-cyan/25 cursor-pointer"
        >
          <Clapperboard className="h-3 w-3" />
          New Beat
        </button>
        <button
          type="button"
          onClick={() => appendLineFor(null)}
          className="inline-flex items-center gap-1 border border-accent/55 bg-accent/12 px-2.5 py-1 font-ui text-[11px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
        >
          <Plus className="h-3 w-3" />
          Add Line
        </button>
        <button
          type="button"
          onClick={() => insertCueAt(rawLines.length)}
          className="inline-flex items-center gap-1 border border-accent/45 tone-panel-80 px-2 py-1 font-ui text-[11px] font-semibold text-accent hover:border-accent cursor-pointer"
        >
          <Zap className="h-3 w-3" />
          FX Cue
        </button>
        {!cast.some((c) => c.sheetId === '@player') && (
          <button
            type="button"
            title="Add a line spoken by whoever the player is playing at runtime"
            onClick={appendPlayerLine}
            className="inline-flex items-center gap-1 border border-tint-cyan/50 bg-tint-cyan/10 px-2 py-1 font-ui text-[11px] font-semibold text-tint-cyan hover:bg-tint-cyan/20 cursor-pointer"
          >
            <UserCheck className="h-3 w-3" />
            <span>+ Player</span>
          </button>
        )}
        {cast.map((member) => (
          <button
            key={member.id}
            type="button"
            onClick={() => appendLineFor(member)}
            className="inline-flex items-center gap-1.5 border border-line/55 tone-panel-80 pl-1 pr-2 py-0.5 font-ui text-[11px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
          >
            <CastAvatar member={member} size={18} />
            <Plus className="h-2.5 w-2.5 text-accent" />
            <span>{member.name}</span>
          </button>
        ))}
      </div>
    </div>
  )
})
