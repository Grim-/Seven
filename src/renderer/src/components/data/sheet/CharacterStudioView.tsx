import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import {
  Activity as ActivityIcon,
  ArrowLeft,
  Bot,
  Camera,
  ClipboardPaste,
  Copy,
  Crop,
  Download,
  Eye,
  EyeOff,
  FileText,
  FlipHorizontal2,
  FlipVertical2,
  Grid,
  HelpCircle,
  ImagePlus,
  Images,
  Layers,
  MessageSquare,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserPlus,
  Wand2,
  X,
  Zap
} from 'lucide-react'
import { avatarRendererInfo, PICTURE_RENDERER, type TreatmentEntry } from '@shared/avatars'
import { showName } from '@shared/ids'
import { ACTIVITIES, MOODS, POSE_OPTIONS, REACTION_POSES, type Activity } from '@shared/moods'
import type { SettingValue, SettingValues } from '@shared/settingSpec'
import type {
  CharacterAvatarLook,
  CharacterExpressionMedia,
  CharacterPortraitCrop,
  CharacterSheet,
  ImagePromptContext
} from '@shared/types'
import type { VisualEffectInstance } from '@shared/visualEffects'
import { SHEET_DEFAULT_FIELDS } from '@shared/worldNpcs'
import { cn } from '../../../lib/cn'
import { isEditableKeyboardTarget } from '../../../lib/commandHistory'
import { sheetImageContext } from '../../../lib/imagePromptContext'
import { addPaths, choosePictures, onlyKinds } from '../../../lib/importFiles'
import { engine, on } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useFileDrop } from '../../../lib/useFileDrop'
import { toast } from '../../../store/toasts'
import { LiveAvatar } from '../../avatars/LiveAvatar'
import { MoodPad } from '../../avatars/studio/MoodPad'
import { TreatmentStackEditor } from '../../avatars/studio/treatments/TreatmentStackEditor'
import { useStagePreview } from '../../avatars/studio/useStagePreview'
import { VisualEffectsLayer } from '../../backdrop/VisualEffectsLayer'
import { TilePicker, type TilePickResult } from '../../game/TilePicker'
import { GraphCanvasSlate, GraphSlateStackProvider } from '../../nodeGraph'
import { AssetMedia } from '../../pictures/AssetMedia'
import { generateImage } from '../../pictures/GenerateImageModal'
import { StageBackdrop } from '../../play/stageVisuals'
import { openPortableExport } from '../../portability/portabilityStore'
import { SettingControls } from '../../settingSpec/SettingControls'
import { Button, DropOverlay, FieldGrid, Input, openMenu, Popover, SearchBox, Segmented, ShellTabs } from '../../ui'
import { vfxPresets } from '../../vfx'
import { VfxPicker } from '../../vfx/VfxPicker'
import { pickPicture } from '../PicturePicker'
import { CharacterStudioAgentSlate } from './CharacterStudioAgentSlate'
import {
  portraitCropInnerStyle,
  portraitCropToStageCamera,
  sheetToAvatar,
  stageCameraToPortraitCrop
} from './sheetAvatar'
import { SheetSelect } from './SheetSelect'

type PreviewSlot = 'left' | 'center' | 'right'
type MediaInspectorTab = 'media' | 'motion' | 'signal' | 'stage'
type StagePreviewMode = 'live_avatar' | 'crop_stage'

const EMPTY_EFFECTS: VisualEffectInstance[] = []
const ACTIVITY_OPTIONS = ACTIVITIES.map((a) => ({ value: a.name as Activity, label: a.label }))
const PICTURE_INFO = avatarRendererInfo(PICTURE_RENDERER)
const PICTURE_LOOK_SPECS = (PICTURE_INFO?.settings ?? []).filter((s) => s.name !== 'picture')
const PICTURE_POSE_SPECS = PICTURE_LOOK_SPECS.filter((s) => PICTURE_INFO?.poseSettings.includes(s.name))

const CROP_PRESETS: readonly { label: string; crop: CharacterPortraitCrop | null }[] = [
  { label: 'Full', crop: null },
  { label: 'Upper Body', crop: { focusX: 50, focusY: 32, zoom: 1.65 } },
  { label: 'Head Close-Up', crop: { focusX: 50, focusY: 18, zoom: 2.5 } }
]

let copiedStateMedia: CharacterExpressionMedia | null = null

const KEYBIND_HINTS: readonly { keys: string; label: string }[] = [
  { keys: 'Wheel', label: 'Zoom stage toward cursor' },
  { keys: 'Drag / Mid-Drag / Space+Drag', label: 'Pan stage camera' },
  { keys: 'Double-Click / 0 / R', label: 'Reset zoom & pan (100%)' },
  { keys: 'Right-Click Stage', label: 'State art, copy/paste & actions menu' },
  { keys: 'Drop File on Stage', label: 'Import image/GIF/SVG/video to state' },
  { keys: '← / → or [ / ]', label: 'Cycle previous / next state' },
  { keys: 'H / V', label: 'Mirror X / Flip Y active state' },
  { keys: '+ / −', label: 'Zoom in / out' },
  { keys: 'G', label: 'AI Generate active state art' },
  { keys: 'D', label: 'Toggle live VN Dialogue preview' },
  { keys: '1 / 2 / 3 / 4', label: 'Toggle States / Media / Sheet / Agent Slates' },
  { keys: 'Drag Slate Header → Header', label: 'Stack Slates into tabbed group' }
]

/**
 * First-Class Full-Workspace Character Studio built on Seven's `GraphCanvasSlate` +
 * `GraphSlateStackProvider` + VN `StageBackdrop` + `VisualEffectsLayer` architecture:
 * - Zero fixed sidepanels: all 4 workspaces (States, Media & Stage, Sheet & Bio, Agent Co-Pilot)
 *   are dockable, floatable, stackable, resizable, header-collapsible, fullscreenable Slates.
 * - Complete mouse gestures (zoom-to-cursor, pan, double-click reset, right-click menu, file drop)
 *   and guarded keyboard shortcuts.
 * - Spins up an isolated per-character Agent Co-Pilot session able to generate & bind states live.
 */
export function CharacterStudioView({
  initialSheetId,
  externalSheet,
  onExternalUpdate,
  renderSheetPanel,
  onClose
}: {
  initialSheetId?: string | null
  externalSheet?: CharacterSheet | null
  onExternalUpdate?: (patch: {
    image?: string | null
    portraitFlipX?: boolean
    portraitFlipY?: boolean
    portraitCrop?: CharacterPortraitCrop | null
    expressions?: Record<string, CharacterExpressionMedia>
    avatarLook?: CharacterAvatarLook | null
  }) => void
  renderSheetPanel?: (sheet: CharacterSheet) => ReactNode
  onClose?: () => void
}) {
  const [sheetList, setSheetList] = useState<CharacterSheet[]>([])
  const [activeSheetId, setActiveSheetId] = useState<string | null>(initialSheetId ?? externalSheet?.id ?? null)
  const [loadedSheet, setLoadedSheet] = useState<CharacterSheet | null>(externalSheet ?? null)
  const [loading, setLoading] = useState(!externalSheet)

  const [selectedKey, setSelectedKey] = useState<string>('neutral')
  const [stateSearch, setStateSearch] = useState('')
  const [onlyConfigured, setOnlyConfigured] = useState(false)
  const [customKey, setCustomKey] = useState('')
  const [tileOpen, setTileOpen] = useState(false)

  // 4 Independent Stackable/Dockable/Collapsible Slates (ZERO fixed sidepanels!)
  const [statesSlateOpen, setStatesSlateOpen] = useState(true)
  const [mediaSlateOpen, setMediaSlateOpen] = useState(true)
  const [sheetSlateOpen, setSheetSlateOpen] = useState(false)
  const [agentSlateOpen, setAgentSlateOpen] = useState(false)
  const [mediaTab, setMediaTab] = useState<MediaInspectorTab>('media')

  // Live VN Stage Preview + Real Camera Pan/Zoom & Crop Framing state
  const [stageMode, setStageMode] = useState<StagePreviewMode>('live_avatar')
  const [stageSlot, setStageSlot] = useState<PreviewSlot>('center')
  const [showDialogue, setShowDialogue] = useState(true)
  const [sampleLine, setSampleLine] = useState('')
  const [testBackdrop, setTestBackdrop] = useState<string | null>(null)
  const [testVfxId, setTestVfxId] = useState<string>('')
  const [vfxReplayTick, setVfxReplayTick] = useState(0)
  const [camZoom, setCamZoom] = useState(1)
  const [camPan, setCamPan] = useState({ x: 0, y: 0 })
  const [draggingCam, setDraggingCam] = useState(false)
  const [spacePanning, setSpacePanning] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const cropFrameRef = useRef<HTMLDivElement>(null)

  const refreshSheetList = useCallback(async () => {
    try {
      const list = await engine('sheets.list')
      setSheetList(list)
      if (!activeSheetId && list.length > 0) {
        setActiveSheetId(list[0].id)
      }
    } catch (err) {
      failed('Could not load characters')(err)
    }
  }, [activeSheetId])

  const loadActiveSheet = useCallback(async (id: string) => {
    setLoading(true)
    try {
      const fresh = await engine('sheets.get', { id })
      setLoadedSheet(fresh)
    } catch (err) {
      failed('Could not open character')(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshSheetList()
  }, [refreshSheetList])

  useEffect(() => {
    if (externalSheet && (!activeSheetId || activeSheetId === externalSheet.id)) {
      setLoadedSheet(externalSheet)
      setLoading(false)
      return
    }
    if (activeSheetId) {
      void loadActiveSheet(activeSheetId)
    }
  }, [activeSheetId, externalSheet, loadActiveSheet])

  // Live reactive sync when Agent Co-Pilot or Sheet Slate modifies this character!
  useEffect(() => {
    if (!activeSheetId) return
    return on('page.changed', ({ id }) => {
      if (id === activeSheetId || id.endsWith(`/${activeSheetId}`)) {
        void engine('sheets.get', { id: activeSheetId })
          .then((fresh) => {
            setLoadedSheet(fresh)
            setSheetList((prev) => prev.map((s) => (s.id === fresh.id ? fresh : s)))
          })
          .catch(() => undefined)
      }
    })
  }, [activeSheetId])

  const sheet = externalSheet && externalSheet.id === activeSheetId ? externalSheet : loadedSheet
  const title = sheet ? showName(sheet.title) : 'Character Studio'
  const baseImage = sheet?.image ?? null
  const portraitFlipX = Boolean(sheet?.portraitFlipX)
  const portraitFlipY = Boolean(sheet?.portraitFlipY)
  const expressions = useMemo(() => sheet?.expressions ?? {}, [sheet?.expressions])
  const context: ImagePromptContext | null = useMemo(() => (sheet ? sheetImageContext(sheet) : null), [sheet])

  const persistSheetVisualPatch = useCallback(
    async (patch: {
      image?: string | null
      portraitFlipX?: boolean
      portraitFlipY?: boolean
      portraitCrop?: CharacterPortraitCrop | null
      expressions?: Record<string, CharacterExpressionMedia>
      avatarLook?: CharacterAvatarLook | null
    }) => {
      if (!sheet) return
      const isExternal = Boolean(externalSheet && externalSheet.id === sheet.id && onExternalUpdate)
      if (isExternal) {
        onExternalUpdate?.(patch)
        if (patch.image !== undefined) {
          await engine('sheets.setImage', { id: sheet.id, image: patch.image }).catch(failed('Could not update portrait'))
        }
        if (patch.portraitCrop !== undefined || patch.avatarLook !== undefined) {
          const saved = await engine('sheets.save', {
            id: sheet.id,
            title: sheet.title,
            fields: sheet.fields,
            values: sheet.values,
            dnd: sheet.dnd,
            story: sheet.story,
            mind: sheet.mind ?? null,
            relationships: sheet.relationships ?? [],
            portraitFlipX: patch.portraitFlipX ?? Boolean(sheet.portraitFlipX),
            portraitFlipY: patch.portraitFlipY ?? Boolean(sheet.portraitFlipY),
            portraitCrop: patch.portraitCrop === undefined ? (sheet.portraitCrop ?? null) : patch.portraitCrop,
            expressions: patch.expressions ?? sheet.expressions ?? {},
            avatarLook: patch.avatarLook === undefined ? (sheet.avatarLook ?? null) : patch.avatarLook
          })
          setLoadedSheet(saved)
        }
        return
      }
      if (patch.image !== undefined) {
        const updated = await engine('sheets.setImage', { id: sheet.id, image: patch.image })
        setLoadedSheet(updated)
      }
      if (
        patch.portraitFlipX !== undefined ||
        patch.portraitFlipY !== undefined ||
        patch.portraitCrop !== undefined ||
        patch.expressions !== undefined ||
        patch.avatarLook !== undefined
      ) {
        const saved = await engine('sheets.save', {
          id: sheet.id,
          title: sheet.title,
          fields: sheet.fields,
          values: sheet.values,
          dnd: sheet.dnd,
          story: sheet.story,
          mind: sheet.mind ?? null,
          relationships: sheet.relationships ?? [],
          portraitFlipX: patch.portraitFlipX ?? Boolean(sheet.portraitFlipX),
          portraitFlipY: patch.portraitFlipY ?? Boolean(sheet.portraitFlipY),
          portraitCrop: patch.portraitCrop === undefined ? (sheet.portraitCrop ?? null) : patch.portraitCrop,
          expressions: patch.expressions ?? sheet.expressions ?? {},
          avatarLook: patch.avatarLook === undefined ? (sheet.avatarLook ?? null) : patch.avatarLook
        })
        setLoadedSheet(saved)
      }
    },
    [sheet, externalSheet, onExternalUpdate]
  )

  const createNewCharacter = async () => {
    try {
      const created = await engine('sheets.save', {
        id: null,
        title: `New Character ${sheetList.length + 1}`,
        fields: [...SHEET_DEFAULT_FIELDS],
        values: {}
      })
      setSheetList((prev) => [created, ...prev])
      setActiveSheetId(created.id)
      setLoadedSheet(created)
      setSelectedKey('__base__')
      setSheetSlateOpen(true)
      toast.success('Character Created', `Opened "${showName(created.title)}" in Character Studio.`)
    } catch (err) {
      failed('Could not create character')(err)
    }
  }

  const stateList = useMemo(() => {
    const out: { key: string; label: string; custom?: boolean }[] = [
      { key: '__base__', label: 'Base Default' },
      ...POSE_OPTIONS.map((p) => ({ key: p.value, label: p.label }))
    ]
    const seen = new Set(out.map((o) => o.key))
    for (const k of Object.keys(expressions)) {
      if (!seen.has(k)) {
        seen.add(k)
        out.push({ key: k, label: k.replace(/[_-]+/g, ' '), custom: true })
      }
    }
    return out
  }, [expressions])

  const filteredStates = useMemo(() => {
    const q = stateSearch.trim().toLowerCase()
    return stateList.filter((st) => {
      const expr = expressions[st.key]
      const hasAnyOverride = Boolean(
        expr?.assetId || expr?.crop || expr?.flipX || expr?.flipY || sheet?.avatarLook?.poses?.[st.key]
      )
      if (onlyConfigured && st.key !== '__base__' && !hasAnyOverride) return false
      if (!q) return true
      return st.label.toLowerCase().includes(q) || st.key.toLowerCase().includes(q)
    })
  }, [stateList, stateSearch, onlyConfigured, expressions, sheet?.avatarLook?.poses])

  const activeState = stateList.find((s) => s.key === selectedKey) ?? stateList[0]
  const isBase = activeState.key === '__base__'
  const activeEntry = !isBase ? expressions[activeState.key] : undefined
  const activeMediaId = activeEntry?.assetId || baseImage
  const effectiveFlipX = isBase ? portraitFlipX : (activeEntry?.flipX ?? portraitFlipX)
  const effectiveFlipY = isBase ? portraitFlipY : (activeEntry?.flipY ?? portraitFlipY)
  const effectiveCrop: CharacterPortraitCrop | undefined = isBase
    ? sheet?.portraitCrop
    : (activeEntry?.crop ?? sheet?.portraitCrop)
  const configuredCount = Object.keys(expressions).length

  // Real Seven Avatar projection + live Avatar Studio preview engine (motion, mood, reactions, treatments!)
  const editingPoseKey = isBase ? '' : activeState.key
  const avatarTarget = sheet ? `char-studio-avatar:${sheet.id}` : null
  const stagePreview = useStagePreview(avatarTarget, editingPoseKey)
  const previewAvatar = useMemo(
    () => (sheet ? sheetToAvatar(sheet, isBase ? null : activeState.key) : null),
    [sheet, isBase, activeState.key]
  )

  // Avatar Look / Motion / Frames / Treatments mutators (exact parity with Avatar Studio's usePoseLook!)
  const avatarLook = sheet?.avatarLook
  const baseLookValues: SettingValues = useMemo(
    () => ({ motion: 1, lean: 2, tint: 0.4, scan: 0, ...(avatarLook?.settings ?? {}) }),
    [avatarLook?.settings]
  )
  const ownPoseLookValues: SettingValues = useMemo(
    () => (!isBase && avatarLook?.poses?.[activeState.key] ? avatarLook.poses[activeState.key] : {}),
    [isBase, avatarLook?.poses, activeState.key]
  )
  const activeLookValues: SettingValues = useMemo(
    () => ({ ...baseLookValues, ...ownPoseLookValues }),
    [baseLookValues, ownPoseLookValues]
  )
  const activeLookSpecs = isBase ? PICTURE_LOOK_SPECS : PICTURE_POSE_SPECS
  const changedPoseKeys = useMemo(() => Object.keys(ownPoseLookValues), [ownPoseLookValues])

  const changeLookSetting = useCallback(
    (name: string, value: SettingValue) => {
      if (!sheet) return
      const cur = sheet.avatarLook ?? {}
      if (isBase) {
        void persistSheetVisualPatch({
          avatarLook: { ...cur, settings: { ...(cur.settings ?? {}), [name]: value } }
        })
      } else {
        const curPoses = cur.poses ?? {}
        void persistSheetVisualPatch({
          avatarLook: {
            ...cur,
            poses: { ...curPoses, [activeState.key]: { ...(curPoses[activeState.key] ?? {}), [name]: value } }
          }
        })
      }
    },
    [sheet, isBase, activeState.key, persistSheetVisualPatch]
  )

  const resetLookSetting = useCallback(
    (name: string) => {
      if (!sheet || isBase) return
      const cur = sheet.avatarLook ?? {}
      const curPose = { ...(cur.poses?.[activeState.key] ?? {}) }
      delete curPose[name]
      const nextPoses = { ...(cur.poses ?? {}) }
      if (Object.keys(curPose).length) nextPoses[activeState.key] = curPose
      else delete nextPoses[activeState.key]
      void persistSheetVisualPatch({
        avatarLook: { ...cur, poses: Object.keys(nextPoses).length ? nextPoses : undefined }
      })
    },
    [sheet, isBase, activeState.key, persistSheetVisualPatch]
  )

  const setTreatments = useCallback(
    (treatments: TreatmentEntry[]) => {
      if (!sheet) return
      const cur = sheet.avatarLook ?? {}
      void persistSheetVisualPatch({
        avatarLook: { ...cur, treatments }
      })
    },
    [sheet, persistSheetVisualPatch]
  )

  const setEntry = useCallback(
    (key: string, next: CharacterExpressionMedia | null) => {
      if (key === '__base__') {
        void persistSheetVisualPatch({
          image: next?.assetId ?? null,
          ...(next?.flipX !== undefined ? { portraitFlipX: next.flipX } : {}),
          ...(next?.flipY !== undefined ? { portraitFlipY: next.flipY } : {}),
          ...(next?.crop !== undefined ? { portraitCrop: next.crop } : {})
        })
        return
      }
      const copy = { ...expressions }
      if (!next || (!next.assetId && !next.crop && !next.flipX && !next.flipY)) delete copy[key]
      else copy[key] = next
      void persistSheetVisualPatch({ expressions: copy })
    },
    [expressions, persistSheetVisualPatch]
  )

  const applyCropToActiveState = useCallback(
    (crop: CharacterPortraitCrop | null) => {
      if (!sheet) return
      if (isBase) {
        void persistSheetVisualPatch({ portraitCrop: crop })
      } else {
        const prev = expressions[activeState.key]
        const nextEntry: CharacterExpressionMedia = {
          assetId: prev?.assetId ?? '',
          ...(prev?.flipX ? { flipX: true } : {}),
          ...(prev?.flipY ? { flipY: true } : {}),
          ...(crop ? { crop } : {})
        }
        setEntry(activeState.key, nextEntry)
      }
    },
    [sheet, isBase, expressions, activeState.key, persistSheetVisualPatch, setEntry]
  )

  const applyCameraAsCrop = useCallback(() => {
    const box = cropFrameRef.current?.getBoundingClientRect()
    const w = box?.width || 320
    const h = box?.height || 380
    const nextCrop = stageCameraToPortraitCrop(camPan.x, camPan.y, camZoom, w, h)
    applyCropToActiveState(nextCrop)
    setCamZoom(1)
    setCamPan({ x: 0, y: 0 })
    toast.success(
      'Crop Applied',
      `Framed "${activeState.label}" at ${nextCrop.zoom.toFixed(2)}× (${Math.round(nextCrop.focusX)}%, ${Math.round(nextCrop.focusY)}%) — no second image needed.`
    )
  }, [camPan.x, camPan.y, camZoom, applyCropToActiveState, activeState.label])

  const loadCropIntoCamera = useCallback(() => {
    setStageMode('crop_stage')
    const box = cropFrameRef.current?.getBoundingClientRect()
    const w = box?.width || 320
    const h = box?.height || 380
    const { panX, panY, zoom } = portraitCropToStageCamera(effectiveCrop, w, h)
    setCamZoom(zoom)
    setCamPan({ x: Math.round(panX), y: Math.round(panY) })
  }, [effectiveCrop])

  const assignAssetToState = useCallback(
    (key: string, assetId: string) => {
      if (key === '__base__') {
        void persistSheetVisualPatch({ image: assetId })
        return
      }
      const prev = expressions[key]
      setEntry(key, {
        assetId,
        ...(prev?.flipX ? { flipX: true } : {}),
        ...(prev?.flipY ? { flipY: true } : {}),
        ...(prev?.crop ? { crop: prev.crop } : {})
      })
    },
    [expressions, persistSheetVisualPatch, setEntry]
  )

  const toggleActiveFlipX = useCallback(() => {
    if (isBase) {
      void persistSheetVisualPatch({ portraitFlipX: !portraitFlipX })
    } else {
      const prev = activeEntry
      setEntry(activeState.key, {
        assetId: prev?.assetId ?? '',
        flipX: !(prev?.flipX ?? portraitFlipX) || undefined,
        ...(prev?.flipY ? { flipY: true } : {}),
        ...(prev?.crop ? { crop: prev.crop } : {})
      })
    }
  }, [isBase, portraitFlipX, activeEntry, activeState.key, persistSheetVisualPatch, setEntry])

  const toggleActiveFlipY = useCallback(() => {
    if (isBase) {
      void persistSheetVisualPatch({ portraitFlipY: !portraitFlipY })
    } else {
      const prev = activeEntry
      setEntry(activeState.key, {
        assetId: prev?.assetId ?? '',
        ...(prev?.flipX ? { flipX: true } : {}),
        flipY: !(prev?.flipY ?? portraitFlipY) || undefined,
        ...(prev?.crop ? { crop: prev.crop } : {})
      })
    }
  }, [isBase, portraitFlipY, activeEntry, activeState.key, persistSheetVisualPatch, setEntry])

  const pickMediaFor = useCallback(
    async (key: string, label: string) => {
      const current = key === '__base__' ? baseImage : (expressions[key]?.assetId ?? baseImage ?? null)
      const picked = await pickPicture(current, {
        kinds: ['image', 'video'],
        what: `${title} — ${label} state (image, GIF, SVG, or video)`,
        context
      })
      if (!picked) return
      if (!picked.id) {
        setEntry(key, null)
        return
      }
      assignAssetToState(key, picked.id)
    },
    [baseImage, expressions, title, context, setEntry, assignAssetToState]
  )

  const importDiskFor = useCallback(
    async (key: string, label: string) => {
      const [added] = await choosePictures(['image', 'video'], false, `${title} — ${label}`)
      if (added?.id) assignAssetToState(key, added.id)
    },
    [title, assignAssetToState]
  )

  const generateFor = useCallback(
    async (key: string, label: string) => {
      const res = await generateImage({
        title: `${title} — ${label}`,
        sourceAssetId: (key === '__base__' ? baseImage : expressions[key]?.assetId ?? baseImage) ?? undefined,
        context
      })
      if (res?.id) assignAssetToState(key, res.id)
    },
    [title, baseImage, expressions, context, assignAssetToState]
  )

  const handleTilePicked = (res: TilePickResult) => {
    if (res.assetId) assignAssetToState(activeState.key, res.assetId)
  }

  const addCustomState = () => {
    const clean = customKey
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
    if (!clean) return
    setCustomKey('')
    setSelectedKey(clean)
    void pickMediaFor(clean, clean.replace(/[_-]+/g, ' '))
  }

  const resetCamera = useCallback(() => {
    setCamZoom(1)
    setCamPan({ x: 0, y: 0 })
  }, [])

  // Drag-and-drop image/GIF/SVG/video straight onto the Character Stage!
  const stageFileDrop = useFileDrop((paths) => {
    if (!sheet || !paths.length) return
    void addPaths(paths.slice(0, 1)).then((added) => {
      const fit = onlyKinds(added, ['image', 'video'], `a character portrait/state`)
      if (fit[0]?.id) {
        assignAssetToState(activeState.key, fit[0].id)
        toast.success('State Media Updated', `Assigned "${fit[0].name}" to ${activeState.label}.`)
      }
    })
  })

  // Keyboard shortcuts (fully guarded against inputs/textareas/chat!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isEditableKeyboardTarget(e.target) && !isEditableKeyboardTarget(document.activeElement)) {
        if (!e.repeat) setSpacePanning(true)
        return
      }
      if (isEditableKeyboardTarget(e.target) || isEditableKeyboardTarget(document.activeElement)) return
      if (e.ctrlKey || e.metaKey || e.altKey) return

      const k = e.key.toLowerCase()
      if (e.key === 'ArrowLeft' || e.key === '[') {
        e.preventDefault()
        const idx = stateList.findIndex((s) => s.key === activeState.key)
        const prev = stateList[(idx - 1 + stateList.length) % stateList.length]
        if (prev) setSelectedKey(prev.key)
      } else if (e.key === 'ArrowRight' || e.key === ']') {
        e.preventDefault()
        const idx = stateList.findIndex((s) => s.key === activeState.key)
        const next = stateList[(idx + 1) % stateList.length]
        if (next) setSelectedKey(next.key)
      } else if (k === 'h') {
        e.preventDefault()
        toggleActiveFlipX()
      } else if (k === 'v') {
        e.preventDefault()
        toggleActiveFlipY()
      } else if (k === '0' || k === 'r') {
        e.preventDefault()
        resetCamera()
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        setCamZoom((z) => Math.min(3, Math.round((z + 0.15) * 100) / 100))
      } else if (e.key === '-') {
        e.preventDefault()
        setCamZoom((z) => Math.max(0.4, Math.round((z - 0.15) * 100) / 100))
      } else if (k === 'd') {
        e.preventDefault()
        setShowDialogue((v) => !v)
      } else if (k === 'g') {
        e.preventDefault()
        void generateFor(activeState.key, activeState.label)
      } else if (e.key === '1') {
        e.preventDefault()
        setStatesSlateOpen((v) => !v)
      } else if (e.key === '2') {
        e.preventDefault()
        setMediaSlateOpen((v) => !v)
      } else if (e.key === '3') {
        e.preventDefault()
        setSheetSlateOpen((v) => !v)
      } else if (e.key === '4') {
        e.preventDefault()
        setAgentSlateOpen((v) => !v)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePanning(false)
    }
    const onBlur = () => setSpacePanning(false)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [stateList, activeState.key, activeState.label, toggleActiveFlipX, toggleActiveFlipY, resetCamera, generateFor])

  // Natural Zoom-to-Cursor Wheel handler (up to 6x for head/face close-up crops!)
  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement | null)?.closest('[data-canvas-ui], input, textarea')) return
    e.preventDefault()
    const rect = stageRef.current?.getBoundingClientRect()
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12
    setCamZoom((prevZoom) => {
      const nextZoom = Math.max(0.5, Math.min(6, Math.round(prevZoom * factor * 100) / 100))
      if (rect && nextZoom !== prevZoom) {
        const cx = e.clientX - (rect.left + rect.width / 2)
        const cy = e.clientY - (rect.top + rect.height / 2)
        const ratio = nextZoom / prevZoom
        setCamPan((p) => ({
          x: Math.round(cx - (cx - p.x) * ratio),
          y: Math.round(cy - (cy - p.y) * ratio)
        }))
      }
      return nextZoom
    })
  }

  // Smooth Stage Pan (Left-drag backdrop, Middle-drag anywhere, or Space+Left-drag anywhere)
  const handleStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null
    if (target?.closest('[data-canvas-ui], button, input, textarea')) return
    const allowed = e.button === 1 || (e.button === 0 && (spacePanning || true))
    if (!allowed) return
    e.preventDefault()
    const sx = e.clientX
    const sy = e.clientY
    const ox = camPan.x
    const oy = camPan.y
    setDraggingCam(true)
    const onMove = (ev: PointerEvent) => {
      setCamPan({ x: Math.round(ox + (ev.clientX - sx)), y: Math.round(oy + (ev.clientY - sy)) })
    }
    const onUp = () => {
      setDraggingCam(false)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  // Native Right-Click Context Menu on the Stage & Standee
  const handleStageContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement | null)?.closest('[data-canvas-ui], input, textarea')) return
    openMenu(e, `${title} · ${activeState.label}`, [
      {
        label: 'Pick Vault Media (Img / GIF / SVG / Video)…',
        icon: <Images className="h-3.5 w-3.5 text-accent" />,
        onSelect: () => void pickMediaFor(activeState.key, activeState.label)
      },
      {
        label: 'Import Media from Disk…',
        icon: <ImagePlus className="h-3.5 w-3.5" />,
        onSelect: () => void importDiskFor(activeState.key, activeState.label)
      },
      {
        label: 'Slice Sprite from Tilesheet…',
        icon: <Grid className="h-3.5 w-3.5 text-accent" />,
        onSelect: () => setTileOpen(true)
      },
      {
        label: 'AI Generate State Artwork… (G)',
        icon: <Sparkles className="h-3.5 w-3.5 text-accent" />,
        onSelect: () => void generateFor(activeState.key, activeState.label)
      },
      {
        label: 'Mirror Horizontally (H)',
        icon: <FlipHorizontal2 className="h-3.5 w-3.5" />,
        onSelect: toggleActiveFlipX
      },
      {
        label: 'Flip Vertically (V)',
        icon: <FlipVertical2 className="h-3.5 w-3.5" />,
        onSelect: toggleActiveFlipY
      },
      ...(activeMediaId
        ? [
            {
              label: 'Copy State Media',
              icon: <Copy className="h-3.5 w-3.5 text-tint-cyan" />,
              onSelect: () => {
                copiedStateMedia = {
                  assetId: activeMediaId,
                  ...(effectiveFlipX ? { flipX: true } : {}),
                  ...(effectiveFlipY ? { flipY: true } : {})
                }
                toast.info('State Media Copied', `Copied "${activeState.label}" artwork.`)
              }
            }
          ]
        : []),
      ...(copiedStateMedia
        ? [
            {
              label: `Paste Media onto "${activeState.label}"`,
              icon: <ClipboardPaste className="h-3.5 w-3.5 text-accent" />,
              onSelect: () => {
                if (!copiedStateMedia) return
                setEntry(activeState.key, { ...copiedStateMedia })
              }
            }
          ]
        : []),
      ...(!isBase && activeEntry?.assetId
        ? [
            {
              label: `Clear "${activeState.label}" Override`,
              icon: <Trash2 className="h-3.5 w-3.5" />,
              danger: true,
              onSelect: () => setEntry(activeState.key, null)
            }
          ]
        : []),
      {
        label: testBackdrop ? 'Change Test Backdrop…' : 'Set Test Stage Backdrop…',
        icon: <ImagePlus className="h-3.5 w-3.5 text-dim" />,
        onSelect: () =>
          void pickPicture(testBackdrop, { kinds: ['image'], what: 'a test stage backdrop' }).then(
            (r) => r && setTestBackdrop(r.id)
          )
      },
      {
        label: 'Apply Current Camera as State Crop',
        icon: <Crop className="h-3.5 w-3.5 text-accent" />,
        onSelect: applyCameraAsCrop
      },
      ...(effectiveCrop
        ? [
            {
              label: 'Reset State Crop Framing',
              icon: <RotateCcw className="h-3.5 w-3.5" />,
              onSelect: () => applyCropToActiveState(null)
            }
          ]
        : []),
      {
        label: 'Reset Stage Camera (0)',
        icon: <RotateCcw className="h-3.5 w-3.5" />,
        onSelect: resetCamera
      }
    ])
  }

  const previewEffects = useMemo<VisualEffectInstance[]>(
    () => (testVfxId ? [{ id: `vfx:${testVfxId}`, intensity: 0.9 }] : EMPTY_EFFECTS),
    [testVfxId]
  )
  const slotAlignCls =
    stageSlot === 'left'
      ? 'justify-start pl-[14%]'
      : stageSlot === 'right'
        ? 'justify-end pr-[14%]'
        : 'justify-center'

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-bg">
      {/* Top Studio Header Bar (NEVER replaces main navbar — lives strictly inside main workspace!) */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/55 tone-panel-90 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          {onClose && (
            <Button size="sm" variant="ghost" icon={<ArrowLeft />} onClick={onClose}>
              Back
            </Button>
          )}
          <Sparkles className="h-4 w-4 shrink-0 text-accent" />
          <span className="font-display text-[13px] font-bold text-ink">Character Studio</span>
          {!externalSheet && sheetList.length > 0 && (
            <div className="w-52">
              <SheetSelect
                value={activeSheetId}
                noneLabel="Select character…"
                onChange={(id) => {
                  if (!id) return
                  setActiveSheetId(id)
                  resetCamera()
                }}
              />
            </div>
          )}
          {externalSheet && (
            <span className="truncate font-ui text-[11.5px] font-semibold text-accent">— {title}</span>
          )}
          {!externalSheet && (
            <Button
              size="sm"
              variant="secondary"
              icon={<UserPlus />}
              title="Create a new character sheet and open it live in Character Studio"
              onClick={() => void createNewCharacter()}
            >
              New
            </Button>
          )}
        </div>

        {/* Slate Toggles (1/2/3/4) + Dialogue + Controls Help + Export */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            title="Toggle States Slate [1]"
            onClick={() => setStatesSlateOpen((v) => !v)}
            className={cn(
              'shell-slate flex h-7 items-center gap-1.5 border-l-2 px-2 font-ui text-[10.5px] font-semibold cursor-pointer',
              statesSlateOpen ? 'border-l-accent text-accent' : 'border-l-line text-dim hover:text-ink'
            )}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>States</span>
            <span className="font-data text-[9px] text-faint">1</span>
          </button>
          <button
            type="button"
            title="Toggle Media & Stage Slate [2]"
            onClick={() => setMediaSlateOpen((v) => !v)}
            className={cn(
              'shell-slate flex h-7 items-center gap-1.5 border-l-2 px-2 font-ui text-[10.5px] font-semibold cursor-pointer',
              mediaSlateOpen ? 'border-l-accent text-accent' : 'border-l-line text-dim hover:text-ink'
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Media</span>
            <span className="font-data text-[9px] text-faint">2</span>
          </button>
          {renderSheetPanel && sheet && (
            <button
              type="button"
              title="Toggle full Character Sheet, Bio, Stats, Equipment & Spells Slate [3]"
              onClick={() => setSheetSlateOpen((v) => !v)}
              className={cn(
                'shell-slate flex h-7 items-center gap-1.5 border-l-2 px-2 font-ui text-[10.5px] font-semibold cursor-pointer',
                sheetSlateOpen ? 'border-l-accent text-accent' : 'border-l-line text-dim hover:text-ink'
              )}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Sheet</span>
              <span className="font-data text-[9px] text-faint">3</span>
            </button>
          )}
          {sheet && (
            <button
              type="button"
              title="Toggle Agent Co-Pilot Slate — chat with an agent to create states & edit this character [4]"
              onClick={() => setAgentSlateOpen((v) => !v)}
              className={cn(
                'shell-slate flex h-7 items-center gap-1.5 border-l-2 px-2 font-ui text-[10.5px] font-semibold cursor-pointer',
                agentSlateOpen ? 'border-l-tint-cyan text-tint-cyan' : 'border-l-line text-dim hover:text-ink'
              )}
            >
              <Bot className="h-3.5 w-3.5" />
              <span>Agent</span>
              <span className="font-data text-[9px] text-faint">4</span>
            </button>
          )}
          <button
            type="button"
            title="Toggle live VN Dialogue preview [D]"
            onClick={() => setShowDialogue((v) => !v)}
            className={cn(
              'shell-slate flex h-7 items-center gap-1 border-l-2 px-2 font-ui text-[10.5px] font-semibold cursor-pointer',
              showDialogue ? 'border-l-tint-cyan text-tint-cyan' : 'border-l-line text-dim hover:text-ink'
            )}
          >
            <MessageSquare className="h-3.5 w-3.5" />
          </button>
          <Popover
            side="bottom"
            align="end"
            className="w-80 p-2.5"
            trigger={
              <span
                title="Mouse gestures & keyboard shortcuts"
                className="shell-slate flex h-7 w-7 items-center justify-center border-l-2 border-l-line text-dim hover:text-accent cursor-pointer"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </span>
            }
          >
            <div className="flex flex-col gap-1.5 font-ui text-[10.5px]">
              <span className="border-b border-line/40 pb-1 font-label text-[9.5px] font-bold caps-10 text-accent">
                Character Studio Controls
              </span>
              {KEYBIND_HINTS.map((h) => (
                <div key={h.keys} className="flex items-center justify-between gap-2">
                  <span className="font-data text-[9.5px] text-tint-cyan">{h.keys}</span>
                  <span className="text-right text-dim">{h.label}</span>
                </div>
              ))}
            </div>
          </Popover>
          {sheet && (
            <Button
              size="sm"
              variant="secondary"
              icon={<Download />}
              title="Export full Character (expressions, items, spells, classes, storyboards & VFX) as PNG Card or .sevenpack Bundle"
              onClick={() => openPortableExport({ items: [{ kind: 'sheet', id: sheet.id, title }] })}
            >
              Export
            </Button>
          )}
        </div>
      </header>

      {/* Main Interactive Stage + Stackable/Dockable GraphCanvasSlates */}
      {!sheet ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <span className="font-display text-[15px] font-bold text-ink">
            {loading ? 'Loading characters…' : 'No Characters Yet'}
          </span>
          {!loading && (
            <Button variant="primary" icon={<UserPlus />} onClick={() => void createNewCharacter()}>
              Create First Character
            </Button>
          )}
        </div>
      ) : (
        <div
          ref={stageRef}
          {...stageFileDrop.props}
          onWheel={handleStageWheel}
          onPointerDown={handleStagePointerDown}
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement | null)?.closest('[data-canvas-ui], button, input, textarea')) return
            resetCamera()
          }}
          onContextMenu={handleStageContextMenu}
          className={cn(
            'relative flex min-h-0 flex-1 overflow-hidden bg-well select-none',
            draggingCam ? 'cursor-grabbing' : spacePanning ? 'cursor-grab' : 'cursor-grab'
          )}
        >
          <DropOverlay show={stageFileDrop.over} label={`Drop media to assign to "${activeState.label}"`} className="z-[90]" />

          <StageBackdrop backdropImage={testBackdrop ?? undefined} darken="medium">
            <div className={cn('pointer-events-none absolute inset-0 z-[4] flex items-center pb-14', slotAlignCls)}>
              {activeMediaId ? (
                stageMode === 'live_avatar' && previewAvatar ? (
                  <div
                    ref={cropFrameRef}
                    className="relative h-[min(64vh,420px)] w-[min(64vh,420px)] overflow-visible"
                    style={{
                      transform: `translate3d(${camPan.x}px, ${camPan.y}px, 0) scale(${camZoom})`,
                      transformOrigin: 'center center'
                    }}
                  >
                    <LiveAvatar
                      avatar={previewAvatar}
                      pose={stagePreview.pose}
                      target={avatarTarget}
                      className="h-full w-full shadow-[0_14px_36px_color-mix(in_srgb,var(--color-shade)_85%,transparent)]"
                    />
                  </div>
                ) : (
                  <div
                    ref={cropFrameRef}
                    className="relative h-[min(70vh,460px)] w-[min(56vh,368px)] overflow-hidden border border-accent/65 bg-bg/25 shadow-[0_14px_36px_color-mix(in_srgb,var(--color-shade)_85%,transparent)]"
                  >
                    <div
                      className="flex h-full w-full items-center justify-center"
                      style={{
                        transform: `translate3d(${camPan.x}px, ${camPan.y}px, 0) scale(${camZoom})`,
                        transformOrigin: 'center center'
                      }}
                    >
                      <div
                        className="h-full w-full"
                        style={{ transform: `scale(${effectiveFlipX ? -1 : 1}, ${effectiveFlipY ? -1 : 1})` }}
                      >
                        <div className="h-full w-full" style={camZoom === 1 && camPan.x === 0 && camPan.y === 0 ? portraitCropInnerStyle(effectiveCrop) : undefined}>
                          <AssetMedia
                            id={activeMediaId}
                            autoPlay
                            className="h-full w-full object-cover"
                          />
                        </div>
                      </div>
                    </div>
                    <span className="pointer-events-none absolute left-2 top-2 border border-accent/60 tone-panel-90 px-1.5 py-0.5 font-label text-[8.5px] caps-10 text-accent">
                      Crop Frame · Pan &amp; Zoom to Focus
                    </span>
                  </div>
                )
              ) : (
                <div className="pointer-events-auto flex flex-col items-center gap-2 border border-dashed border-line/60 tone-panel-85 px-6 py-5 text-center">
                  <span className="font-display text-[13px] font-bold text-ink">No Portrait Set</span>
                  <span className="font-ui text-[11px] text-dim">
                    Drop an image/GIF/SVG/video here, right-click stage, or ask the Agent Co-Pilot [4].
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="primary" icon={<ImagePlus />} onClick={() => void pickMediaFor(activeState.key, activeState.label)}>
                      Choose Media…
                    </Button>
                    <Button size="sm" variant="secondary" icon={<Bot />} onClick={() => setAgentSlateOpen(true)}>
                      Ask Agent
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </StageBackdrop>

          {previewEffects.length > 0 && (
            <VisualEffectsLayer
              effects={previewEffects}
              lightingZ="z-[2]"
              atmosphereZ="z-[8]"
              impactZ="z-[18]"
              targetRef={stageRef}
              triggerKey={`${activeState.key}:${vfxReplayTick}`}
              listenBus={false}
            />
          )}

          {/* Top-Center Live State Readout, Mode Switch & Camera-to-Crop Controls */}
          <div
            data-canvas-ui
            className="pointer-events-auto absolute top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 border border-line/55 tone-panel-90 px-2.5 py-1 font-ui text-[10.5px] shadow-lg"
          >
            <span className="font-display font-bold text-accent capitalize">{activeState.label}</span>
            <span className="font-data text-[9.5px] text-dim">
              {isBase
                ? effectiveCrop
                  ? `Cropped ${effectiveCrop.zoom.toFixed(1)}×`
                  : 'Base'
                : activeEntry?.assetId
                  ? 'Custom Art'
                  : activeEntry?.crop
                    ? `Cropped Base ${activeEntry.crop.zoom.toFixed(1)}×`
                    : 'Base'}
            </span>
            <div className="border-l border-line/45 pl-2">
              <Segmented
                value={stageMode}
                options={[
                  { value: 'live_avatar', label: 'Live Avatar' },
                  { value: 'crop_stage', label: 'Frame / Crop' }
                ]}
                onChange={(m) => {
                  const nextMode = m as StagePreviewMode
                  setStageMode(nextMode)
                  if (nextMode === 'crop_stage' && effectiveCrop && camZoom === 1 && camPan.x === 0 && camPan.y === 0) {
                    const box = cropFrameRef.current?.getBoundingClientRect()
                    const { panX, panY, zoom } = portraitCropToStageCamera(
                      effectiveCrop,
                      box?.width || 368,
                      box?.height || 460
                    )
                    setCamZoom(zoom)
                    setCamPan({ x: Math.round(panX), y: Math.round(panY) })
                  } else if (nextMode === 'live_avatar') {
                    resetCamera()
                  }
                }}
              />
            </div>
            {(camZoom !== 1 || camPan.x !== 0 || camPan.y !== 0) && (
              <>
                <button
                  type="button"
                  title="Save the current camera pan & zoom as this state's crop framing (no second image needed!)"
                  onClick={applyCameraAsCrop}
                  className="inline-flex items-center gap-1 border border-accent/70 bg-accent/18 px-2 py-0.5 font-ui text-[10px] font-semibold text-accent hover:bg-accent/28 cursor-pointer"
                >
                  <Camera className="h-3 w-3" />
                  <span>Apply Camera as Crop</span>
                </button>
                <button
                  type="button"
                  title="Reset camera (0 or Double-Click)"
                  onClick={resetCamera}
                  className="inline-flex items-center gap-1 border-l border-line/45 pl-2 font-data text-[9.5px] text-tint-cyan hover:text-ink cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{Math.round(camZoom * 100)}%</span>
                </button>
              </>
            )}
          </div>

          {/* Live VN Dialogue Nameplate Preview */}
          {showDialogue && (
            <div
              data-canvas-ui
              className="pointer-events-auto absolute bottom-5 left-1/2 z-20 w-[min(640px,82%)] -translate-x-1/2"
            >
              <div className="inline-flex items-center gap-2 border border-b-0 border-t-2 border-line/60 border-t-accent tone-panel-95 px-3.5 py-1 shadow-lg">
                <span className="font-display text-[13.5px] font-bold text-accent">{title}</span>
                <span className="font-label text-[9px] caps-10 text-dim capitalize">[{activeState.label}]</span>
              </div>
              <div className="shell-slate border border-line/60 px-4 py-2.5 shadow-2xl">
                <input
                  type="text"
                  value={sampleLine}
                  onChange={(e) => setSampleLine(e.target.value)}
                  placeholder={`Live stage preview for "${activeState.label}" — ←/→ cycles states · Right-click for actions…`}
                  className="w-full bg-transparent font-serif text-[14.5px] text-ink placeholder:text-faint focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Stackable, Dockable, Floatable, Collapsible, Fullscreenable Slates! */}
          <GraphSlateStackProvider>
            {/* [1] States Slate */}
            <GraphCanvasSlate
              open={statesSlateOpen}
              storageKey="seven.charStudio.states.v1"
              defaultDock="left"
              title={`States (${configuredCount}/${stateList.length - 1})`}
              shortTitle="States"
              tag="STATES"
              defaultWidth={300}
              defaultHeight={540}
              minWidth={250}
              anchor="left"
              zIndex={35}
              onClose={() => setStatesSlateOpen(false)}
            >
              <div className="flex min-h-0 flex-1 flex-col gap-2 p-2 font-ui text-[11px]">
                <div className="flex items-center gap-1.5">
                  <div className="min-w-0 flex-1">
                    <SearchBox value={stateSearch} onChange={setStateSearch} placeholder="Filter moods / states…" />
                  </div>
                  <button
                    type="button"
                    title={onlyConfigured ? 'Showing configured overrides only' : 'Show configured overrides only'}
                    onClick={() => setOnlyConfigured((v) => !v)}
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center border cursor-pointer',
                      onlyConfigured
                        ? 'border-accent bg-accent/18 text-accent'
                        : 'border-line/50 tone-well-70 text-dim hover:text-ink'
                    )}
                  >
                    {onlyConfigured ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                </div>

                <form
                  className="flex items-center gap-1"
                  onSubmit={(e) => {
                    e.preventDefault()
                    addCustomState()
                  }}
                >
                  <Input
                    value={customKey}
                    onChange={(e) => setCustomKey(e.target.value)}
                    placeholder="New state (smirk, hooded…)"
                    className="h-7 min-w-0 flex-1 px-2 text-[11px]"
                  />
                  <Button size="sm" variant="primary" icon={<Plus />} type="submit" disabled={!customKey.trim()}>
                    Add
                  </Button>
                </form>

                <div className="grid min-h-0 flex-1 grid-cols-2 content-start gap-1.5 overflow-y-auto pr-0.5">
                  {filteredStates.map((st) => {
                    const entry = st.key === '__base__' ? undefined : expressions[st.key]
                    const thumbId = entry?.assetId || baseImage
                    const isSelected = activeState.key === st.key
                    const hasOwnArt = Boolean(entry?.assetId)
                    const hasOwnCrop = Boolean(entry?.crop)
                    const hasOwnPose = Boolean(st.key !== '__base__' && sheet.avatarLook?.poses?.[st.key])
                    const hasOwn = hasOwnArt || hasOwnCrop || hasOwnPose
                    const fx = st.key === '__base__' ? portraitFlipX : (entry?.flipX ?? portraitFlipX)
                    const fy = st.key === '__base__' ? portraitFlipY : (entry?.flipY ?? portraitFlipY)
                    const stCrop = st.key === '__base__' ? sheet.portraitCrop : (entry?.crop ?? sheet.portraitCrop)

                    return (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => {
                          setSelectedKey(st.key)
                          stagePreview.show(st.key === '__base__' ? '' : st.key)
                        }}
                        className={cn(
                          'flex flex-col overflow-hidden border text-left transition-colors cursor-pointer',
                          isSelected
                            ? 'border-accent bg-accent/15 ring-1 ring-accent/45'
                            : hasOwn
                              ? 'border-tint-cyan/55 tone-panel-75 hover:border-accent'
                              : 'border-line/45 tone-well-50 hover:border-line'
                        )}
                      >
                        <div className="relative h-20 w-full overflow-hidden bg-bg">
                          {thumbId ? (
                            <div className="h-full w-full" style={{ transform: `scale(${fx ? -1 : 1}, ${fy ? -1 : 1})` }}>
                              <div className="h-full w-full" style={portraitCropInnerStyle(stCrop)}>
                                <AssetMedia
                                  id={thumbId}
                                  className={cn('h-full w-full object-cover object-top', !hasOwn && st.key !== '__base__' && 'opacity-45')}
                                />
                              </div>
                            </div>
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[9.5px] text-faint">Empty</div>
                          )}
                          {hasOwn && (
                            <span className="absolute right-1 top-1 border border-accent/60 tone-panel-90 px-1 font-data text-[8px] font-bold text-accent">
                              {hasOwnArt ? 'SET' : hasOwnCrop ? 'CROP' : 'LOOK'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-1 px-1.5 py-1">
                          <span className={cn('truncate text-[10.5px] font-semibold capitalize', isSelected ? 'text-accent' : 'text-ink')}>
                            {st.label}
                          </span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            </GraphCanvasSlate>

            {/* [2] Media, Crop, Avatar Motion & Signal Treatments Inspector Slate (Reuses Seven's Battle-Tested Avatar Studio UI!) */}
            <GraphCanvasSlate
              open={mediaSlateOpen}
              storageKey="seven.charStudio.media.v1"
              defaultDock="right"
              title={`${activeState.label}`}
              shortTitle="Look & FX"
              tag={isBase ? 'BASE' : 'STATE'}
              defaultWidth={390}
              defaultHeight={540}
              minWidth={320}
              anchor="right"
              zIndex={36}
              onClose={() => setMediaSlateOpen(false)}
            >
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden font-ui text-[11px]">
                <ShellTabs<MediaInspectorTab>
                  value={mediaTab}
                  onChange={setMediaTab}
                  className="shrink-0 px-2 pt-1.5"
                  options={[
                    { value: 'media', label: 'Media & Crop', icon: <Crop /> },
                    { value: 'motion', label: 'Motion & Look', icon: <ActivityIcon /> },
                    { value: 'signal', label: 'Treatments', icon: <Wand2 />, count: sheet.avatarLook?.treatments?.length ?? 0 },
                    { value: 'stage', label: 'Stage Test', icon: <Zap /> }
                  ]}
                />

                <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
                  {mediaTab === 'media' && (
                    <>
                      <div className="flex flex-col gap-1.5">
                        <span className="font-label text-[9px] caps-8 text-dim">
                          {isBase ? 'Base Default Portrait' : `State Media — ${activeState.label}`}
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          <Button size="sm" variant="primary" icon={<Images />} onClick={() => void pickMediaFor(activeState.key, activeState.label)}>
                            Vault Media…
                          </Button>
                          <Button size="sm" variant="secondary" icon={<ImagePlus />} onClick={() => void importDiskFor(activeState.key, activeState.label)}>
                            Import Disk…
                          </Button>
                          <Button size="sm" variant="secondary" icon={<Sparkles />} onClick={() => void generateFor(activeState.key, activeState.label)}>
                            AI Generate…
                          </Button>
                          <Button size="sm" variant="secondary" icon={<Grid className="text-accent" />} onClick={() => setTileOpen(true)}>
                            Tilesheet…
                          </Button>
                        </div>
                        {!isBase && (activeEntry?.assetId || activeEntry?.crop || activeEntry?.flipX || activeEntry?.flipY) && (
                          <Button size="sm" variant="ghost" icon={<Trash2 className="text-alert" />} onClick={() => setEntry(activeState.key, null)}>
                            Clear State Override (Inherit Base)
                          </Button>
                        )}
                      </div>

                      <div className="flex flex-col gap-2 border-t border-line/35 pt-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-label text-[9px] caps-8 text-accent">Camera Crop &amp; Focus Framing</span>
                          {effectiveCrop && (
                            <span className="font-data text-[9.5px] text-tint-cyan">
                              {effectiveCrop.zoom.toFixed(2)}× · ({Math.round(effectiveCrop.focusX)}%, {Math.round(effectiveCrop.focusY)}%)
                            </span>
                          )}
                        </div>
                        <p className="font-ui text-[10.5px] leading-snug text-dim">
                          Switch to <strong>Frame / Crop</strong> on stage, pan &amp; zoom onto the face/head, then apply — works on full-body portraits without generating a second image.
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          <Button size="sm" variant="secondary" icon={<Crop className="text-accent" />} onClick={loadCropIntoCamera}>
                            Frame with Camera
                          </Button>
                          <Button size="sm" variant="primary" icon={<Camera />} onClick={applyCameraAsCrop}>
                            Apply Camera Crop
                          </Button>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {CROP_PRESETS.map((preset) => (
                            <Button
                              key={preset.label}
                              size="sm"
                              variant="ghost"
                              onClick={() => applyCropToActiveState(preset.crop)}
                              className="border border-line/45 tone-well-50"
                            >
                              {preset.label}
                            </Button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2.5">
                        <span className="font-label text-[9px] caps-8 text-dim">Orientation (Hotkeys: H / V)</span>
                        <div className="grid grid-cols-2 gap-1.5">
                          <Button size="sm" variant={effectiveFlipX ? 'primary' : 'secondary'} icon={<FlipHorizontal2 />} onClick={toggleActiveFlipX}>
                            Mirror X
                          </Button>
                          <Button size="sm" variant={effectiveFlipY ? 'primary' : 'secondary'} icon={<FlipVertical2 />} onClick={toggleActiveFlipY}>
                            Flip Y
                          </Button>
                        </div>
                      </div>
                    </>
                  )}

                  {mediaTab === 'motion' && (
                    <div className="flex flex-col gap-2">
                      <span className="font-ui text-[10.5px] text-dim">
                        {isBase
                          ? 'Base motion, pointer-lean, mood tint, scanline & frame sequence shared with Agent Avatars.'
                          : `Overrides for "${activeState.label}" (unset controls inherit Base).`}
                      </span>
                      <FieldGrid>
                        <SettingControls
                          specs={activeLookSpecs}
                          values={activeLookValues}
                          onChange={changeLookSetting}
                          readOnly={false}
                          changed={changedPoseKeys}
                          onReset={isBase ? undefined : resetLookSetting}
                        />
                      </FieldGrid>
                    </div>
                  )}

                  {mediaTab === 'signal' && previewAvatar && (
                    <TreatmentStackEditor
                      avatar={previewAvatar}
                      entries={sheet.avatarLook?.treatments ?? []}
                      onChange={setTreatments}
                      editing={editingPoseKey}
                      readOnly={false}
                    />
                  )}

                  {mediaTab === 'stage' && (
                    <>
                      <div className="flex flex-col gap-1.5">
                        <span className="font-label text-[9px] caps-8 text-accent">Avatar Activity (Live Preview)</span>
                        <Segmented
                          value={stagePreview.activity}
                          options={ACTIVITY_OPTIONS}
                          onChange={stagePreview.setActivity}
                          wrap
                        />
                      </div>

                      <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2.5">
                        <span className="font-label text-[9px] caps-8 text-accent">Live Mood Pad (Energy × Warmth)</span>
                        <MoodPad
                          value={stagePreview.dials}
                          marks={MOODS.map((m) => ({
                            name: m.name,
                            label: m.label,
                            energy: m.energy,
                            warmth: m.warmth,
                            marked: Boolean(expressions[m.name] || sheet.avatarLook?.poses?.[m.name])
                          }))}
                          active={editingPoseKey}
                          onChange={stagePreview.setDials}
                          onPick={(key) => {
                            setSelectedKey(key || '__base__')
                            stagePreview.show(key)
                          }}
                          className="w-full"
                        />
                      </div>

                      <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2.5">
                        <span className="font-label text-[9px] caps-8 text-dim">Test Avatar Reactions &amp; Cues</span>
                        <div className="flex flex-wrap gap-1">
                          {REACTION_POSES.map((r) => (
                            <Button key={r.name} size="sm" variant="badge" onClick={() => stagePreview.react(r.name)}>
                              {r.label}
                            </Button>
                          ))}
                          {vfxPresets().map((p) => (
                            <Button key={p.id} size="sm" variant="ghost" className="border border-line/45" onClick={() => stagePreview.effect(p.id)}>
                              {p.label}
                            </Button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1 border-t border-line/35 pt-2.5">
                        <span className="font-label text-[9px] caps-8 text-dim">Stage Slot Position</span>
                        <Segmented
                          value={stageSlot}
                          options={[
                            { value: 'left', label: 'Left' },
                            { value: 'center', label: 'Center' },
                            { value: 'right', label: 'Right' }
                          ]}
                          onChange={(v) => setStageSlot(v as PreviewSlot)}
                        />
                      </div>

                      <div className="flex flex-col gap-1 border-t border-line/35 pt-2.5">
                        <span className="font-label text-[9px] caps-8 text-dim">Preview Backdrop (Test Only)</span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<ImagePlus />}
                            className="flex-1"
                            onClick={() =>
                              void pickPicture(testBackdrop, { kinds: ['image'], what: 'a test stage backdrop' }).then(
                                (r) => r && setTestBackdrop(r.id)
                              )
                            }
                          >
                            {testBackdrop ? 'Change Backdrop…' : 'Pick Backdrop…'}
                          </Button>
                          {testBackdrop && (
                            <Button size="sm" variant="ghost" icon={<X />} onClick={() => setTestBackdrop(null)} />
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1 border-t border-line/35 pt-2.5">
                        <span className="font-label text-[9px] caps-8 text-dim">Test GPU VFX Overlay</span>
                        <VfxPicker
                          value={testVfxId}
                          placeholder="None (no VFX overlay)"
                          onChange={(id) => {
                            setTestVfxId(id ?? '')
                            setVfxReplayTick((t) => t + 1)
                          }}
                        />
                        {testVfxId && (
                          <Button size="sm" variant="ghost" icon={<Sparkles />} onClick={() => setVfxReplayTick((t) => t + 1)}>
                            Replay VFX
                          </Button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </GraphCanvasSlate>

            {/* [3] Full Character Sheet, Bio, Stats, Equipment & Spells Slate */}
            {renderSheetPanel && (
              <GraphCanvasSlate
                open={sheetSlateOpen}
                storageKey="seven.charStudio.sheet.v1"
                defaultDock="float"
                title={`${title} — Sheet & Bio`}
                shortTitle="Sheet"
                tag="SHEET"
                defaultWidth={540}
                defaultHeight={580}
                minWidth={360}
                anchor="left"
                zIndex={37}
                onClose={() => setSheetSlateOpen(false)}
              >
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3">
                  {renderSheetPanel(sheet)}
                </div>
              </GraphCanvasSlate>
            )}

            {/* [4] Dedicated Agent Co-Pilot Slate (stackable, dockable, floatable, collapsible, fullscreenable!) */}
            <GraphCanvasSlate
              open={agentSlateOpen}
              storageKey="seven.charStudio.agent.v1"
              defaultDock="float"
              title={`Agent Co-Pilot — ${title}`}
              shortTitle="Agent"
              tag="CO-PILOT"
              defaultWidth={410}
              defaultHeight={540}
              minWidth={320}
              anchor="right"
              zIndex={38}
              onClose={() => setAgentSlateOpen(false)}
            >
              <CharacterStudioAgentSlate
                sheetId={sheet.id}
                title={title}
                activeStateKey={activeState.key}
                configuredStates={Object.keys(expressions)}
                onApplyAssetToActiveState={(aid) => assignAssetToState(activeState.key, aid)}
              />
            </GraphCanvasSlate>
          </GraphSlateStackProvider>

          <TilePicker open={tileOpen} onClose={() => setTileOpen(false)} onPick={handleTilePicked} />
        </div>
      )}
    </div>
  )
}
