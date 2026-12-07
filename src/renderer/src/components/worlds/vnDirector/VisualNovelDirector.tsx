import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Camera,
  ChevronRight,
  Clapperboard,
  MousePointerClick,
  Music,
  Play,
  Redo2,
  Sparkles,
  Square,
  Undo2,
  Users,
  Zap
} from 'lucide-react'
import { hasStageAudioPatch, resolveLegacyAudioPatch } from '@shared/audio'
import { showName } from '@shared/ids'
import {
  dynamicActorDef,
  groupLinesIntoBeats,
  moveBeatGroup,
  moveLineToBeatPosition,
  resolveSceneLines,
  resolveStageStateAtLine,
  type DynamicActorDef,
  type SceneCastMember,
  type StageProp,
  type StagePropCueAnim,
  type StageSlotSide,
  type Storyboard,
  type StoryDialogueLine,
  type StoryNode,
  type StoryNodeData
} from '@shared/game/storyboards'
import { isDefaultStageCamera, resolveStageCamera } from '@shared/stageCamera'
import { resolveActiveEffects } from '@shared/visualEffects'
import { cn } from '../../../lib/cn'
import { isEditableKeyboardTarget } from '../../../lib/commandHistory'
import { useEscapeLayer } from '../../../lib/escape'
import { useData } from '../../../store/data'
import { useKindEntries } from '../../../views/data/useKindEntries'
import type { CanvasHistory } from '../../canvasEditor'
import { openArtMenu } from '../../play/stageVisuals'
import { StoryLinkInput } from '../inspector/StoryLinkInput'
import { useStoryboardLiveOptions } from '../mutations/useStoryboardLiveOptions'
import { StoryVarProvider } from '../storyboardEditor/storyVarContext'
import {
  BeatOutlinerRail,
  extractLineConfigPatch,
  getCopiedBeatBuffer,
  getCopiedLineBuffer,
  setCopiedBeatBuffer,
  setCopiedLineBuffer
} from './BeatOutlinerRail'
import { InteractiveVnStage } from './InteractiveVnStage'
import { GraphCanvasSlate, GraphSlateStackProvider } from '../../nodeGraph'
import { VnDirectorDock, type DirectorCharacterChoice, type VnDirectorToolModal } from './VnDirectorDock'
import { toast } from '../../../store/toasts'

function deriveCast(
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

/**
 * Full-Viewport First-Class Visual Novel Scene Director.
 * Owns 100% of the Storyboard workspace when editing a `scene_line` node:
 * - Left: Beat Storyboard Outliner (`[Beat 1]`, `[Beat 2]`, `[Beat 3]` with smart stage reset & inline FX cues)
 * - Top-Right: Live 16:9 Interactive VN Stage (persistent Left/Center/Right standees, dimming, inline dialogue editing, live Play walkthrough)
 * - Bottom-Right: Visual Director Dock (1-click Cast & Portrait Grid, Expressions, Line FX/Camera, Scene Stage/FX, 3-Channel Audio)
 */
export function VisualNovelDirector({
  worldId,
  board,
  node,
  history,
  onPatchNode,
  onBack
}: {
  worldId: string
  board: Storyboard
  node: StoryNode
  history?: CanvasHistory
  onPatchNode: (
    patch: Partial<StoryNode>,
    dataPatch?: Partial<StoryNodeData>,
    meta?: { label?: string; mergeKey?: string }
  ) => void
  onBack: () => void
}) {
  const pages = useData((s) => s.pages)
  const kindSheets = useKindEntries('sheet') ?? []
  const opts = useStoryboardLiveOptions(worldId, board)
  const [focusIndex, setFocusIndex] = useState<number | null>(0)
  const [selectedBeatIndex, setSelectedBeatIndex] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [impactTick, setImpactTick] = useState(0)
  const [selectedPropId, setSelectedPropId] = useState<string | null>(null)
  const [openTools, setOpenTools] = useState<VnDirectorToolModal[]>([])
  const [clipboardTick, setClipboardTick] = useState(0)

  const toggleToolSlate = (tool: VnDirectorToolModal, _e?: React.MouseEvent<HTMLElement>) => {
    setOpenTools((prev) => (prev.includes(tool) ? prev.filter((t) => t !== tool) : [...prev, tool]))
  }

  const openOrFocusToolSlate = (tool: VnDirectorToolModal, _e?: React.MouseEvent<HTMLElement>) => {
    setOpenTools((prev) => (prev.includes(tool) ? [...prev.filter((t) => t !== tool), tool] : [...prev, tool]))
  }

  const closeToolSlate = (tool: VnDirectorToolModal) => {
    setOpenTools((prev) => prev.filter((t) => t !== tool))
  }

  const d = node.data
  const rawLines: StoryDialogueLine[] = useMemo(
    () =>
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
          ],
    [d.lines, d.speakerSheet, d.speakerName, d.speakerImage, d.standeeSide, d.text]
  )

  const characters = useMemo<DirectorCharacterChoice[]>(() => {
    const seen = new Set<string>()
    const out: DirectorCharacterChoice[] = []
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

  const nameBySheetId = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of characters) {
      map.set(c.id, c.name)
      const tail = c.id.split('/').pop()
      if (tail && !map.has(tail)) map.set(tail, c.name)
    }
    return map
  }, [characters])

  const cast = useMemo(() => deriveCast(d.cast, rawLines, nameBySheetId), [d.cast, rawLines, nameBySheetId])
  const castById = useMemo(() => new Map(cast.map((m) => [m.id, m])), [cast])
  const resolvedLines = useMemo(() => resolveSceneLines(d), [d])
  const beatGroups = useMemo(() => groupLinesIntoBeats(rawLines), [rawLines])
  const selectedBeat = useMemo(() => {
    if (selectedBeatIndex === null) return null
    const found = beatGroups.find((g) => g.beatIndex === selectedBeatIndex)
    return found
      ? { beatIndex: found.beatIndex, title: found.title, startIndex: found.startIndex, lineCount: found.lineIndices.length }
      : null
  }, [beatGroups, selectedBeatIndex])
  const handleSelectLine = (idx: number | null) => {
    setSelectedBeatIndex(null)
    setFocusIndex(idx)
  }
  const handleSelectBeat = (beatIdx: number | null) => {
    setSelectedBeatIndex(beatIdx)
    if (beatIdx !== null) setFocusIndex(null)
  }
  const safeFocus =
    focusIndex !== null
      ? Math.min(Math.max(0, focusIndex), Math.max(0, rawLines.length - 1))
      : selectedBeat !== null
        ? Math.min(Math.max(0, selectedBeat.startIndex), Math.max(0, rawLines.length - 1))
        : Math.max(0, rawLines.length - 1)
  const activeLine = rawLines[safeFocus] ?? rawLines[0]

  useEscapeLayer(true, () => {
    if (openTools.length > 0) setOpenTools((prev) => prev.slice(0, -1))
    else if (selectedPropId) setSelectedPropId(null)
    else if (playing) setPlaying(false)
    else if (focusIndex !== null || selectedBeatIndex !== null) {
      setFocusIndex(null)
      setSelectedBeatIndex(null)
    } else onBack()
  })

  // Guarded Undo/Redo keyboard shortcuts (Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y)
  useEffect(() => {
    if (!history) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableKeyboardTarget(e.target) || isEditableKeyboardTarget(document.activeElement)) return
      const keyLower = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && keyLower === 'z') {
        if (e.shiftKey) {
          if (history.canRedo) {
            e.preventDefault()
            history.redo()
          }
        } else if (history.canUndo) {
          e.preventDefault()
          history.undo()
        }
        return
      }
      if ((e.ctrlKey || e.metaKey) && keyLower === 'y' && history.canRedo) {
        e.preventDefault()
        history.redo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [history])

  // Keyboard navigation during live playback
  useEffect(() => {
    if (!playing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Enter' || e.key === 'ArrowRight') {
        e.preventDefault()
        if (safeFocus < rawLines.length - 1) setFocusIndex(safeFocus + 1)
        else setPlaying(false)
      } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
        e.preventDefault()
        if (safeFocus > 0) setFocusIndex(safeFocus - 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [playing, safeFocus, rawLines.length])

  const lineCastMember = (line: StoryDialogueLine): SceneCastMember | null => {
    if (line.castId && castById.has(line.castId)) return castById.get(line.castId)!
    if (line.speakerSheet?.trim()) return cast.find((c) => c.sheetId === line.speakerSheet?.trim()) ?? null
    if (line.speakerName?.trim()) {
      return cast.find((c) => c.name.toLowerCase() === line.speakerName?.trim().toLowerCase()) ?? null
    }
    return null
  }

  const activeMember = activeLine ? lineCastMember(activeLine) : null
  const hasPortraitOverride = Boolean(
    activeLine?.speakerImage?.trim() || (activeMember?.sheetId && activeMember.portrait?.trim())
  )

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

  const activeSpeakerKey = activeMember?.id || activeLine?.speakerSheet || activeLine?.speakerName || ''
  const savedPortraits = activeSpeakerKey ? (scenePortraitsBySpeaker.get(activeSpeakerKey) ?? []) : []

  const commit = (
    nextCast: SceneCastMember[],
    nextLines: StoryDialogueLine[],
    meta?: { label?: string; mergeKey?: string }
  ) => {
    const safeLines = nextLines.length ? nextLines : [{ id: `l_${Date.now().toString(36)}`, text: '' }]
    onPatchNode(
      {},
      {
        cast: nextCast.length ? nextCast : undefined,
        lines: safeLines,
        speakerSheet: undefined,
        speakerName: undefined,
        speakerImage: undefined,
        standeeSide: undefined,
        text: safeLines[0]?.text ?? ''
      },
      meta
    )
  }

  const updateLineAt = (idx: number, patch: Partial<StoryDialogueLine>) => {
    const keys = Object.keys(patch).join(',')
    commit(
      cast,
      rawLines.map((l, li) => (li === idx ? { ...l, ...patch } : l)),
      {
        label: `Edit line #${idx + 1}`,
        mergeKey: `vn:line:${node.id}:${idx}:${keys}`
      }
    )
  }

  const clearPortraitAt = (idx: number) => {
    const target = rawLines[idx]
    const m = target ? lineCastMember(target) : null
    const nextCast =
      m?.sheetId && m.portrait
        ? cast.map((c) => (c.id === m.id ? { ...c, portrait: undefined } : c))
        : cast
    commit(
      nextCast,
      rawLines.map((l, li) => (li === idx ? { ...l, speakerImage: undefined } : l)),
      { label: `Reset portrait on line #${idx + 1}` }
    )
  }

  const assignCastAt = (idx: number, member: SceneCastMember | null, side?: StageSlotSide) => {
    updateLineAt(idx, {
      castId: member?.id,
      speakerSheet: undefined,
      speakerName: undefined,
      speakerImage: undefined,
      standeeSide: side
    })
  }

  const assignCharacterAt = (idx: number, ch: DirectorCharacterChoice, side?: StageSlotSide) => {
    const existing = cast.find((c) => c.sheetId === ch.id)
    const member: SceneCastMember = existing ?? {
      id: `cast_${Date.now().toString(36)}`,
      sheetId: ch.id,
      name: ch.name,
      defaultSide: side ?? (cast.length % 2 === 0 ? 'left' : 'right')
    }
    const nextCast = existing ? cast : [...cast, member]
    commit(
      nextCast,
      rawLines.map((l, li) =>
        li === idx
          ? {
              ...l,
              castId: member.id,
              speakerSheet: undefined,
              speakerName: undefined,
              speakerImage: undefined,
              standeeSide: side
            }
          : l
      )
    )
  }

  const assignDynamicAt = (idx: number, actor: DynamicActorDef, side?: StageSlotSide) => {
    const existing = cast.find((c) => c.sheetId === actor.token)
    const member: SceneCastMember = existing ?? {
      id: `cast_${Date.now().toString(36)}`,
      sheetId: actor.token,
      name: actor.shortLabel,
      defaultSide: side ?? (actor.token === '@player' ? 'left' : 'right')
    }
    const nextCast = existing ? cast : [...cast, member]
    commit(
      nextCast,
      rawLines.map((l, li) =>
        li === idx
          ? {
              ...l,
              castId: member.id,
              speakerSheet: undefined,
              speakerName: undefined,
              speakerImage: undefined,
              standeeSide: side
            }
          : l
      )
    )
  }

  const createCustomAt = (
    idx: number,
    custom: { name: string; portrait?: string; defaultSide: StageSlotSide }
  ) => {
    const member: SceneCastMember = {
      id: `cast_${Date.now().toString(36)}`,
      name: custom.name,
      ...(custom.portrait ? { portrait: custom.portrait } : {}),
      defaultSide: custom.defaultSide
    }
    commit(
      [...cast, member],
      rawLines.map((l, li) =>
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
    )
  }

  const insertLineAt = (atIdx: number, member: SceneCastMember | null) => {
    const clamped = Math.max(0, Math.min(rawLines.length, atIdx))
    const copy = [...rawLines]
    copy.splice(clamped, 0, {
      id: `l_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      ...(member ? { castId: member.id } : {}),
      text: ''
    })
    commit(cast, copy, { label: 'Insert line' })
    setFocusIndex(clamped)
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
    commit(cast, copy, { label: 'Insert FX cue' })
    setFocusIndex(clamped)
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
    commit(cast, copy, { label: `Add Beat ${nextBeatNum}` })
    setFocusIndex(clamped)
  }

  const insertVisualBeatAt = (atIdx: number) => {
    const clamped = Math.max(0, Math.min(rawLines.length, atIdx))
    const nextBeatNum = groupLinesIntoBeats(rawLines).length + 1
    const copy = [...rawLines]
    copy.splice(clamped, 0, {
      id: `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      beatStart: true,
      beatTitle: `Visual Beat ${nextBeatNum}`,
      text: '',
      textLayout: { preset: 'hidden' }
    })
    commit(cast, copy, { label: `Add Visual Beat ${nextBeatNum}` })
    setFocusIndex(clamped)
  }

  const insertRawLinesAt = (atIdx: number, linesToInsert: StoryDialogueLine[], label = 'Paste lines') => {
    if (!linesToInsert.length) return
    const clamped = Math.max(0, Math.min(rawLines.length, atIdx))
    const copy = [...rawLines]
    const stamped = linesToInsert.map((l, i) => ({
      ...structuredClone(l),
      id: `l_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 5)}`
    }))
    copy.splice(clamped, 0, ...stamped)
    commit(cast, copy, { label })
    setFocusIndex(clamped)
  }

  const deleteBeatRange = (startIdx: number, endIdx: number) => {
    const nextLines = rawLines.filter((_, li) => li < startIdx || li > endIdx)
    commit(cast, nextLines, { label: 'Delete beat' })
    setFocusIndex(Math.min(startIdx, Math.max(0, nextLines.length - 1)))
  }

  // Director productivity keyboard shortcuts (when not typing in a field or playing)
  useEffect(() => {
    if (playing) return
    const onShortcut = (e: KeyboardEvent) => {
      if (isEditableKeyboardTarget(e.target) || isEditableKeyboardTarget(document.activeElement)) return
      const key = e.key.toLowerCase()
      if (e.altKey && !e.ctrlKey && !e.metaKey && key === 'n') {
        e.preventDefault()
        insertLineAt(safeFocus + 1, activeMember)
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && key === 'b') {
        e.preventDefault()
        insertNewBeatAt(safeFocus + 1)
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && key === 'v') {
        e.preventDefault()
        insertVisualBeatAt(safeFocus + 1)
        return
      }
      if (e.altKey && e.key === 'ArrowUp') {
        e.preventDefault()
        setFocusIndex((i) => Math.max(0, (i ?? 0) - 1))
        return
      }
      if (e.altKey && e.key === 'ArrowDown') {
        e.preventDefault()
        setFocusIndex((i) => Math.min(rawLines.length - 1, (i ?? -1) + 1))
      }
    }
    window.addEventListener('keydown', onShortcut)
    return () => window.removeEventListener('keydown', onShortcut)
  })

  const splitLineIntoBeat = (idx: number) => {
    if (idx <= 0) return
    const nextBeatNum = groupLinesIntoBeats(rawLines).length + 1
    updateLineAt(idx, {
      beatStart: true,
      beatTitle: rawLines[idx]?.beatTitle || `Beat ${nextBeatNum}`
    })
  }

  const handleDropLineToBeat = (fromIdx: number, targetBeatIdx: number, insertLocalPos: number) => {
    const res = moveLineToBeatPosition(rawLines, fromIdx, targetBeatIdx, insertLocalPos)
    commit(cast, res.lines, { label: 'Move line' })
    setFocusIndex(res.newIndex)
  }

  const handleDropBeat = (fromBeatIdx: number, insertBeatIdx: number) => {
    const res = moveBeatGroup(rawLines, fromBeatIdx, insertBeatIdx)
    commit(cast, res.lines, { label: 'Reorder beat' })
    setFocusIndex(res.newFocusIndex)
  }

  const deleteLine = (idx: number) => {
    const removing = rawLines[idx]
    const nextLines = rawLines.filter((_, li) => li !== idx)
    if (removing?.beatStart && nextLines[idx] && !nextLines[idx].beatStart) {
      nextLines[idx] = {
        ...nextLines[idx],
        beatStart: true,
        beatTitle: removing.beatTitle,
        beatKeepStage: removing.beatKeepStage,
        beatEffects: removing.beatEffects
      }
    }
    commit(cast, nextLines, { label: `Delete line #${idx + 1}` })
    if (focusIndex !== null && focusIndex >= nextLines.length) setFocusIndex(Math.max(0, nextLines.length - 1))
  }

  const toggleExitSlot = (idx: number, side: StageSlotSide) => {
    const cur = rawLines[idx]?.exitSlots ?? []
    const next = cur.includes(side) ? cur.filter((s) => s !== side) : [...cur, side]
    updateLineAt(idx, { exitSlots: next.length ? next : undefined })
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
  const stageState = useMemo(
    () =>
      resolveStageStateAtLine(resolvedLines, safeFocus, {
        camera: d.camera,
        effects: baseSceneEffects,
        props: d.props,
        textLayout: d.textLayout
      }),
    [resolvedLines, safeFocus, d.camera, baseSceneEffects, d.props, d.textLayout]
  )

  const handleMoveResizeProp = (propId: string, patch: Partial<StageProp>) => {
    const lineProps = activeLine?.props ?? []
    if (lineProps.some((p) => p.id === propId)) {
      updateLineAt(safeFocus, {
        props: lineProps.map((p) => (p.id === propId ? { ...p, ...patch } : p))
      })
      return
    }
    const sceneProps = d.props ?? []
    if (sceneProps.some((p) => p.id === propId)) {
      onPatchNode(
        {},
        { props: sceneProps.map((p) => (p.id === propId ? { ...p, ...patch } : p)) },
        { label: 'Move/edit stage prop', mergeKey: `vn:prop:${node.id}:${propId}` }
      )
      return
    }
    const inherited = stageState.props.find((p) => p.id === propId)
    if (inherited) {
      updateLineAt(safeFocus, {
        props: [...lineProps, { ...inherited, enterAnim: undefined, ...patch }]
      })
    }
  }

  const handleCuePropOnLine = (prop: StageProp, cueAnim?: StagePropCueAnim) => {
    const lineProps = activeLine?.props ?? []
    const existing = lineProps.find((p) => p.id === prop.id)
    const nextProp: StageProp = {
      ...(existing ?? prop),
      enterAnim: existing?.enterAnim,
      cueAnim: cueAnim && cueAnim !== 'none' ? cueAnim : undefined
    }
    const nextList = existing
      ? lineProps.map((p) => (p.id === prop.id ? nextProp : p))
      : [...lineProps, nextProp]
    updateLineAt(safeFocus, { props: nextList })
    setSelectedPropId(prop.id)
  }

  const handleDeleteProp = (propId: string) => {
    const lineProps = activeLine?.props ?? []
    if (lineProps.some((p) => p.id === propId)) {
      const next = lineProps.filter((p) => p.id !== propId)
      updateLineAt(safeFocus, { props: next.length ? next : undefined })
    } else if ((d.props ?? []).some((p) => p.id === propId)) {
      const next = (d.props ?? []).filter((p) => p.id !== propId)
      onPatchNode({}, { props: next.length ? next : undefined }, { label: 'Delete stage prop' })
    } else {
      const prevRemoved = activeLine?.removePropIds ?? []
      if (!prevRemoved.includes(propId)) {
        updateLineAt(safeFocus, { removePropIds: [...prevRemoved, propId] })
      }
    }
    if (selectedPropId === propId) setSelectedPropId(null)
  }

  const sceneAudio = useMemo(
    () => resolveLegacyAudioPatch(d.audio, d.ambientTrack, d.audioAction),
    [d.audio, d.ambientTrack, d.audioAction]
  )
  const sceneCameraResolved = useMemo(() => resolveStageCamera(d.camera, d.cameraMove), [d.camera, d.cameraMove])
  const lineFxBadge =
    (activeLine?.effects?.length ?? 0) +
    (activeLine?.sfx?.length ?? 0) +
    (activeLine?.removeEffects?.length ?? 0) +
    (activeLine?.clearEffects ? 1 : 0)
  const propsBadge = stageState.props.length
  const sceneFxBadge =
    baseSceneEffects.length +
    (d.overlayImage ? 1 : 0) +
    (d.frameImage ? 1 : 0) +
    (d.letterbox ? 1 : 0) +
    (d.enterFx ? 1 : 0) +
    (d.exitFx ? 1 : 0)
  const cameraActive = Boolean(
    activeLine?.cameraReset ||
      (stageState.camera && !isDefaultStageCamera(stageState.camera)) ||
      (sceneCameraResolved && !isDefaultStageCamera(sceneCameraResolved))
  )
  const audioActive = hasStageAudioPatch(sceneAudio)

  const TOOL_SLATE_META: Record<
    VnDirectorToolModal,
    { title: string; shortTitle: string; tag: string; width: number; height: number }
  > = {
    cast: { title: `Cast & Portraits — Line #${safeFocus + 1}`, shortTitle: 'Cast', tag: 'CAST', width: 620, height: 460 },
    props: { title: `Stage Props & Choices — Line #${safeFocus + 1}`, shortTitle: 'Props', tag: 'PROPS', width: 500, height: 500 },
    line_fx: { title: `Line FX & Cues — Line #${safeFocus + 1}`, shortTitle: 'Line FX', tag: 'LINE FX', width: 520, height: 460 },
    scene_fx: { title: `Scene Stage, Art & FX`, shortTitle: 'Scene FX', tag: 'SCENE FX', width: 540, height: 500 },
    camera: { title: `Camera & Shot Framing — Line #${safeFocus + 1}`, shortTitle: 'Camera', tag: 'CAMERA', width: 460, height: 440 },
    audio: { title: `Scene Audio & Music`, shortTitle: 'Audio', tag: 'AUDIO', width: 480, height: 420 }
  }

  const isToolOpen = (tool: VnDirectorToolModal) => openTools.includes(tool)

  const floatingToolsSlot = (
    <>
      <button
        type="button"
        title="Toggle Cast, Speakers & Portraits floating Slate"
        onClick={(e) => toggleToolSlate('cast', e)}
        className={cn(
          'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
          isToolOpen('cast')
            ? 'border-accent bg-accent text-on-accent'
            : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
        )}
      >
        <Users className={cn('h-3 w-3', !isToolOpen('cast') && 'text-accent')} />
        <span>Cast</span>
        {cast.length > 0 && <span className="font-data text-[9px]">{cast.length}</span>}
      </button>
      <button
        type="button"
        title="Toggle Stage Props & Clickable Image Choices floating Slate"
        onClick={(e) => toggleToolSlate('props', e)}
        className={cn(
          'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
          isToolOpen('props')
            ? 'border-accent bg-accent text-on-accent'
            : propsBadge > 0
              ? 'border-accent/60 tone-panel-90 text-accent hover:border-accent'
              : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
        )}
      >
        <MousePointerClick className={cn('h-3 w-3', !isToolOpen('props') && 'text-accent')} />
        <span>Props</span>
        {propsBadge > 0 && <span className="font-data text-[9px]">{propsBadge}</span>}
      </button>
      <button
        type="button"
        title="Toggle Per-Line Visual FX, SFX & Overrides floating Slate"
        onClick={(e) => toggleToolSlate('line_fx', e)}
        className={cn(
          'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
          isToolOpen('line_fx')
            ? 'border-accent bg-accent text-on-accent'
            : lineFxBadge > 0
              ? 'border-accent/60 tone-panel-90 text-accent hover:border-accent'
              : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
        )}
      >
        <Zap className={cn('h-3 w-3', !isToolOpen('line_fx') && 'text-accent')} />
        <span>Line FX</span>
        {lineFxBadge > 0 && <span className="font-data text-[9px]">{lineFxBadge}</span>}
      </button>
      <button
        type="button"
        title="Toggle Camera & Shot Framing floating Slate"
        onClick={(e) => toggleToolSlate('camera', e)}
        className={cn(
          'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
          isToolOpen('camera')
            ? 'border-tint-cyan bg-tint-cyan text-on-accent'
            : cameraActive
              ? 'border-tint-cyan/60 tone-panel-90 text-tint-cyan hover:border-tint-cyan'
              : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
        )}
      >
        <Camera className="h-3 w-3" />
        <span>Camera</span>
      </button>
      <button
        type="button"
        title="Toggle Scene-Wide Art, FX, Transitions & Custom Response floating Slate"
        onClick={(e) => toggleToolSlate('scene_fx', e)}
        className={cn(
          'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
          isToolOpen('scene_fx')
            ? 'border-accent bg-accent text-on-accent'
            : sceneFxBadge > 0
              ? 'border-accent/60 tone-panel-90 text-accent hover:border-accent'
              : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
        )}
      >
        <Sparkles className={cn('h-3 w-3', !isToolOpen('scene_fx') && 'text-accent')} />
        <span>Scene FX</span>
        {sceneFxBadge > 0 && <span className="font-data text-[9px]">{sceneFxBadge}</span>}
      </button>
      <button
        type="button"
        title="Toggle Scene Audio & Music floating Slate"
        onClick={(e) => toggleToolSlate('audio', e)}
        className={cn(
          'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
          isToolOpen('audio')
            ? 'border-accent bg-accent text-on-accent'
            : audioActive
              ? 'border-accent/60 tone-panel-90 text-accent hover:border-accent'
              : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
        )}
      >
        <Music className={cn('h-3 w-3', !isToolOpen('audio') && 'text-accent')} />
        <span>Audio</span>
        {audioActive && <span className={cn('h-1.5 w-1.5 rounded-full', isToolOpen('audio') ? 'bg-on-accent' : 'bg-accent')} />}
      </button>
    </>
  )

  return (
    <StoryVarProvider board={board} flagOptions={opts.flags}>
    <div className="flex h-full w-full flex-col overflow-hidden bg-bg">
      {/* Top First-Class Director Header Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/55 tone-panel-90 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            title="Return to Storyboard node graph (Esc)"
            onClick={onBack}
            className="inline-flex h-7 items-center gap-1.5 border border-line/55 tone-well-70 px-2.5 font-ui text-[11px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Graph</span>
          </button>

          {history && (
            <div className="inline-flex h-7 items-center divide-x divide-line/40 border border-line/55 tone-well-70">
              <button
                type="button"
                disabled={!history.canUndo}
                onClick={() => history.undo()}
                title={history.undoLabel ? `Undo: ${history.undoLabel} (Ctrl+Z)` : 'Undo (Ctrl+Z)'}
                className="flex h-7 w-7 items-center justify-center text-ink hover:text-accent disabled:opacity-35 disabled:cursor-default cursor-pointer"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!history.canRedo}
                onClick={() => history.redo()}
                title={history.redoLabel ? `Redo: ${history.redoLabel} (Ctrl+Y)` : 'Redo (Ctrl+Y)'}
                className="flex h-7 w-7 items-center justify-center text-ink hover:text-accent disabled:opacity-35 disabled:cursor-default cursor-pointer"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex min-w-0 items-center gap-1 text-[11px] text-dim">
            <span className="truncate max-w-[160px]">{board.title}</span>
            <ChevronRight className="h-3 w-3 shrink-0 text-faint" />
            <Clapperboard className="h-3.5 w-3.5 shrink-0 text-accent" />
            <div className="w-56">
              <StoryLinkInput
                value={node.title}
                onValue={(title) =>
                  onPatchNode({ title }, undefined, { label: 'Rename scene', mergeKey: `vn:title:${node.id}` })
                }
                placeholder="Visual Novel Scene"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            title={playing ? 'Return to Scene Director editing' : 'Walk through this scene from line 1'}
            onClick={() => {
              if (!playing) setFocusIndex(0)
              setPlaying((v) => !v)
            }}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 border px-3 font-display text-[11px] font-bold transition-colors cursor-pointer',
              playing
                ? 'border-alert bg-alert/15 text-alert hover:bg-alert hover:text-on-accent'
                : 'border-accent bg-accent/15 text-accent hover:bg-accent hover:text-on-accent'
            )}
          >
            {playing ? (
              <>
                <Square className="h-3 w-3 fill-current" />
                <span>Stop Walkthrough</span>
              </>
            ) : (
              <>
                <Play className="h-3 w-3 fill-current" />
                <span>Play Scene</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Split Workspace: Left Beat Outliner + Full-Height Interactive Canvas Stage */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {!playing && (
          <BeatOutlinerRail
            rawLines={rawLines}
            cast={cast}
            castById={castById}
            nameBySheetId={nameBySheetId}
            focusIndex={focusIndex}
            selectedBeatIndex={selectedBeatIndex}
            onFocusIndex={handleSelectLine}
            onSelectBeat={handleSelectBeat}
            onUpdateLine={updateLineAt}
            onInsertLineAt={insertLineAt}
            onInsertCueAt={insertCueAt}
            onInsertNewBeatAt={insertNewBeatAt}
            onInsertVisualBeatAt={insertVisualBeatAt}
            onInsertRawLinesAt={insertRawLinesAt}
            onSplitLineIntoBeat={splitLineIntoBeat}
            onDropLineToBeat={handleDropLineToBeat}
            onDropBeat={handleDropBeat}
            onDeleteLine={deleteLine}
            onDeleteBeat={deleteBeatRange}
          />
        )}

        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          <InteractiveVnStage
            nodeTitle={node.title}
            nodeData={d}
            rawLines={rawLines}
            resolvedLines={resolvedLines}
            focusIndex={focusIndex}
            selectedBeat={selectedBeat}
            hasPortraitOverride={hasPortraitOverride}
            playing={playing}
            impactTick={impactTick}
            onFocusIndex={handleSelectLine}
            onChangeText={(text) => updateLineAt(safeFocus, { text })}
            onChangeSide={(side) => updateLineAt(safeFocus, { standeeSide: side })}
            onPickPortrait={(assetId) => updateLineAt(safeFocus, { speakerImage: assetId })}
            onResetPortrait={() => clearPortraitAt(safeFocus)}
            onExitSlot={(side) => toggleExitSlot(safeFocus, side)}
            onToggleClearStage={() =>
              updateLineAt(safeFocus, { clearStage: !activeLine?.clearStage || undefined })
            }
            onPickBackdrop={(e) =>
              openArtMenu(e, {
                title: `Backdrop — Line #${safeFocus + 1}`,
                prompt: activeLine?.text || `${board.title} — ${node.title}`,
                currentImage: activeLine?.image || d.image || null,
                onPicked: (assetId) => {
                  if (d.image) updateLineAt(safeFocus, { image: assetId || undefined })
                  else onPatchNode({}, { image: assetId || undefined })
                }
              })
            }
            onClearBackdrop={() => {
              if (activeLine?.image) updateLineAt(safeFocus, { image: undefined })
              else onPatchNode({}, { image: undefined })
            }}
            onCtrlEnterNextLine={() => insertLineAt(safeFocus + 1, activeMember)}
            onReplayImpact={() => setImpactTick((t) => t + 1)}
            selectedPropId={selectedPropId}
            onSelectProp={setSelectedPropId}
            onMoveResizeProp={handleMoveResizeProp}
            onCueProp={handleCuePropOnLine}
            onDeleteProp={handleDeleteProp}
            onChangeTextLayout={(textLayout) => updateLineAt(safeFocus, { textLayout })}
            cast={cast}
            characters={characters}
            onAssignCastAtSlot={(member, side) => assignCastAt(safeFocus, member, side)}
            onAssignDynamicAtSlot={(actor, side) => assignDynamicAt(safeFocus, actor, side)}
            onAssignCharacterAtSlot={(ch, side) => assignCharacterAt(safeFocus, ch, side)}
            onPickNarrator={() => assignCastAt(safeFocus, null)}
            onToggleSpeakerFlipX={(cur) =>
              updateLineAt(safeFocus, { speakerFlipX: !(cur ?? activeLine?.speakerFlipX) })
            }
            onToggleSpeakerFlipY={(cur) =>
              updateLineAt(safeFocus, { speakerFlipY: !(cur ?? activeLine?.speakerFlipY) })
            }
            onApplyLineCamera={(camera) =>
              updateLineAt(safeFocus, { camera, cameraReset: undefined })
            }
            onApplySceneCamera={(camera) =>
              onPatchNode({}, { camera, cameraMove: undefined }, { label: 'Set scene camera' })
            }
            onResetLineCamera={() =>
              updateLineAt(safeFocus, { camera: undefined, cameraReset: true })
            }
            onOpenCastSlate={(e) => openOrFocusToolSlate('cast', e)}
            onCopyLineConfig={() => {
              if (!activeLine) return
              setCopiedLineBuffer(activeLine)
              setClipboardTick((t) => t + 1)
              toast.info('Line Config Copied', `Copied Line #${safeFocus + 1} settings.`)
            }}
            onPasteLineConfig={() => {
              const buf = getCopiedLineBuffer()
              if (!buf) return
              updateLineAt(safeFocus, extractLineConfigPatch(buf))
              toast.success('Line Config Pasted', `Applied settings to Line #${safeFocus + 1}.`)
            }}
            hasCopiedLineConfig={clipboardTick >= 0 && Boolean(getCopiedLineBuffer())}
            onCopyCurrentBeat={() => {
              const groups = groupLinesIntoBeats(rawLines)
              const beat = groups.find((g) => g.lineIndices.includes(safeFocus))
              if (!beat) return
              setCopiedBeatBuffer(beat.lineIndices.map((li) => rawLines[li]))
              setClipboardTick((t) => t + 1)
              toast.info('Beat Copied', `Copied "${beat.title}" (${beat.lineIndices.length} lines).`)
            }}
            onPasteCurrentBeat={() => {
              const buf = getCopiedBeatBuffer()
              if (!buf?.length) return
              const groups = groupLinesIntoBeats(rawLines)
              const beat = groups.find((g) => g.lineIndices.includes(safeFocus))
              const insertAt = beat ? (beat.lineIndices[beat.lineIndices.length - 1] ?? safeFocus) + 1 : rawLines.length
              insertRawLinesAt(insertAt, buf, 'Paste beat')
              toast.success('Beat Pasted', `Inserted ${buf.length} lines.`)
            }}
            hasCopiedBeat={clipboardTick >= 0 && Boolean(getCopiedBeatBuffer()?.length)}
            floatingToolsSlot={floatingToolsSlot}
          />

          {/* Tabletop-Parity Dockable, Edge-Snapping, Stackable, Collapsible & Fullscreenable Slates */}
          {!playing && activeLine && openTools.length > 0 && (
            <GraphSlateStackProvider>
              {openTools.map((tool, idx) => {
                const meta = TOOL_SLATE_META[tool]
                return (
                  <GraphCanvasSlate
                    key={tool}
                    open
                    storageKey={`seven.vnDirector.slate.${tool}.v1`}
                    defaultDock="float"
                    title={meta.title}
                    shortTitle={meta.shortTitle}
                    tag={meta.tag}
                    defaultWidth={meta.width}
                    defaultHeight={meta.height}
                    minWidth={320}
                    anchor={idx % 2 === 0 ? 'right' : 'left'}
                    zIndex={45 + idx}
                    onClose={() => closeToolSlate(tool)}
                  >
                    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
                      <VnDirectorDock
                        modalSection={tool}
                        node={node}
                        boardTitle={board.title}
                        line={activeLine}
                        lineIndex={safeFocus}
                        activeMember={activeMember}
                        cast={cast}
                        characters={characters}
                        savedPortraits={savedPortraits}
                        hasPortraitOverride={hasPortraitOverride}
                        inheritedContinuousEffects={stageState.inheritedContinuousEffects}
                        inheritedProps={stageState.props}
                        selectedPropId={selectedPropId}
                        onSelectProp={setSelectedPropId}
                        onCueInheritedProp={handleCuePropOnLine}
                        cameraInherited={stageState.cameraInherited}
                        effectiveCamera={stageState.camera}
                        stageSlots={stageState.slots}
                        onPatchNodeData={(patch) =>
                          onPatchNode({}, patch, {
                            label: 'Edit scene stage & FX',
                            mergeKey: `vn:stage:${node.id}:${Object.keys(patch).join(',')}`
                          })
                        }
                        onUpdateLine={(patch) => updateLineAt(safeFocus, patch)}
                        onPickNarrator={() => assignCastAt(safeFocus, null)}
                        onPickDynamicActor={(actor) => assignDynamicAt(safeFocus, actor)}
                        onPickCastMember={(m) => assignCastAt(safeFocus, m)}
                        onPickCharacter={(ch) => assignCharacterAt(safeFocus, ch)}
                        onCreateCustomSpeaker={(custom) => createCustomAt(safeFocus, custom)}
                        onClearPortrait={() => clearPortraitAt(safeFocus)}
                        onToggleExitSlot={(side) => toggleExitSlot(safeFocus, side)}
                        onTriggerImpactReplay={() => setImpactTick((t) => t + 1)}
                      />
                    </div>
                  </GraphCanvasSlate>
                )
              })}
            </GraphSlateStackProvider>
          )}
        </div>
      </div>
    </div>
    </StoryVarProvider>
  )
}
