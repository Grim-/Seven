import { useMemo } from 'react'
import {
  avatarBaseMedia,
  avatarHasVisual,
  avatarRendererInfo,
  cleanAvatar,
  DEFAULT_FRAMING,
  FRAMING_PRESETS,
  FRAMING_SETTING_NAMES,
  hasNonDefaultCrop,
  normalizeStateKey,
  PICTURE_RENDERER,
  readAvatarFraming,
  type Avatar,
  type AvatarFraming,
  type TreatmentEntry
} from '@shared/avatars'
import { POSE_OPTIONS } from '@shared/moods'
import type { SettingSpec, SettingValue, SettingValues } from '@shared/settingSpec'
import type { ImagePromptContext } from '@shared/types'
import { choosePictures } from '../../../lib/importFiles'
import { generateImage } from '../../pictures/GenerateImageModal'
import { pickPicture } from '../../data/PicturePicker'

export const BASE_STATE = '__base__'

const FRAMING_SET = new Set<string>(FRAMING_SETTING_NAMES)

export interface AvatarStateEntry {
  key: string
  label: string
  custom?: boolean
}

export interface UnifiedAvatarStudioOpts {
  avatar: Avatar
  onChange: (next: Avatar) => void
  selectedKey: string
  title: string
  readOnly?: boolean
  context?: ImagePromptContext | null
}

/**
 * Single unified Avatar Studio state controller shared by BOTH Character Studio and Avatars Library.
 * Operates directly on a canonical `Avatar` (all renderers, built-in + custom poses, live framing, treatments).
 */
export function useUnifiedAvatarStudio({
  avatar,
  onChange,
  selectedKey,
  title,
  readOnly = false,
  context = null
}: UnifiedAvatarStudioOpts) {
  const info = useMemo(() => avatarRendererInfo(avatar.renderer) ?? avatarRendererInfo(PICTURE_RENDERER)!, [avatar.renderer])
  const supportsFraming = info.poseSettings.includes('cropZoom')
  const supportsMedia = info.settings.some((s) => s.name === 'picture')

  const stateList = useMemo<AvatarStateEntry[]>(() => {
    const out: AvatarStateEntry[] = [
      { key: BASE_STATE, label: 'Base Default' },
      ...POSE_OPTIONS.map((p) => ({ key: p.value, label: p.label }))
    ]
    const seen = new Set(out.map((o) => o.key))
    for (const rawKey of Object.keys(avatar.poses ?? {})) {
      const k = normalizeStateKey(rawKey)
      if (k && !seen.has(k)) {
        seen.add(k)
        out.push({ key: k, label: k.replace(/[_-]+/g, ' '), custom: true })
      }
    }
    return out
  }, [avatar.poses])

  const activeState = stateList.find((s) => s.key === selectedKey) ?? stateList[0]
  const isBase = activeState.key === BASE_STATE
  const editingPoseKey = isBase ? '' : activeState.key
  const baseMediaId = avatarBaseMedia(avatar)
  const activePose = !isBase ? avatar.poses?.[activeState.key] : undefined
  const activeMediaId = (typeof activePose?.picture === 'string' && activePose.picture.trim() ? activePose.picture.trim() : null) || baseMediaId

  const baseFraming = useMemo(() => readAvatarFraming(avatar.settings), [avatar.settings])
  const effectiveFraming = useMemo(
    () => (isBase ? baseFraming : readAvatarFraming(activePose, baseFraming)),
    [isBase, activePose, baseFraming]
  )
  const hasCrop = hasNonDefaultCrop(effectiveFraming)
  const configuredCount = Object.keys(avatar.poses ?? {}).length
  const hasVisual = useMemo(() => avatarHasVisual(avatar), [avatar])

  const allLookSpecs: SettingSpec[] = useMemo(
    () => info.settings.filter((s) => s.name !== 'picture' && !FRAMING_SET.has(s.name)),
    [info]
  )
  const activeLookSpecs: SettingSpec[] = useMemo(
    () => (isBase ? allLookSpecs : allLookSpecs.filter((s) => info.poseSettings.includes(s.name))),
    [isBase, allLookSpecs, info]
  )

  const baseValues: SettingValues = avatar.settings
  const ownPoseValues: SettingValues = useMemo(() => activePose ?? {}, [activePose])
  const activeLookValues: SettingValues = useMemo(
    () => ({ ...baseValues, ...ownPoseValues }),
    [baseValues, ownPoseValues]
  )
  const changedPoseKeys = useMemo(() => Object.keys(ownPoseValues), [ownPoseValues])

  const commit = (patch: Partial<Avatar>) => {
    if (readOnly) return
    onChange({
      ...avatar,
      ...patch,
      updatedAt: Date.now()
    })
  }

  const updateStateValues = (key: string, patch: Record<string, SettingValue | undefined>) => {
    if (readOnly) return
    if (key === BASE_STATE) {
      const nextSettings: SettingValues = { ...avatar.settings }
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined) delete nextSettings[k]
        else nextSettings[k] = v
      }
      commit({ settings: nextSettings })
      return
    }
    const cleanKey = normalizeStateKey(key)
    if (!cleanKey) return
    const nextPose: SettingValues = { ...(avatar.poses[cleanKey] ?? {}) }
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined) delete nextPose[k]
      else nextPose[k] = v
    }
    const nextPoses = { ...avatar.poses }
    if (Object.keys(nextPose).length) nextPoses[cleanKey] = nextPose
    else delete nextPoses[cleanKey]
    commit({ poses: nextPoses })
  }

  const changeSetting = (name: string, value: SettingValue) => {
    updateStateValues(activeState.key, { [name]: value })
  }

  const resetSetting = (name: string) => {
    if (isBase) return
    updateStateValues(activeState.key, { [name]: undefined })
  }

  const clearStateOverride = (key: string) => {
    if (readOnly) return
    if (key === BASE_STATE) {
      updateStateValues(BASE_STATE, {
        picture: '',
        focusX: DEFAULT_FRAMING.focusX,
        focusY: DEFAULT_FRAMING.focusY,
        cropZoom: DEFAULT_FRAMING.cropZoom,
        flipX: false,
        flipY: false
      })
      return
    }
    const nextPoses = { ...avatar.poses }
    delete nextPoses[key]
    commit({ poses: nextPoses })
  }

  const setFraming = (next: Partial<AvatarFraming>) => {
    const merged: AvatarFraming = { ...effectiveFraming, ...next }
    updateStateValues(activeState.key, {
      focusX: merged.focusX,
      focusY: merged.focusY,
      cropZoom: merged.cropZoom,
      flipX: merged.flipX,
      flipY: merged.flipY
    })
  }

  const resetFraming = () => {
    if (isBase) {
      updateStateValues(BASE_STATE, {
        focusX: DEFAULT_FRAMING.focusX,
        focusY: DEFAULT_FRAMING.focusY,
        cropZoom: DEFAULT_FRAMING.cropZoom
      })
    } else {
      updateStateValues(activeState.key, {
        focusX: undefined,
        focusY: undefined,
        cropZoom: undefined
      })
    }
  }

  const applyPreset = (preset: keyof typeof FRAMING_PRESETS) => {
    const p = FRAMING_PRESETS[preset]
    if (preset === 'full' && !isBase && !hasNonDefaultCrop(baseFraming)) {
      resetFraming()
      return
    }
    setFraming(p)
  }

  const toggleFlipX = () => setFraming({ flipX: !effectiveFraming.flipX })
  const toggleFlipY = () => setFraming({ flipY: !effectiveFraming.flipY })

  const assignAsset = (key: string, assetId: string) => {
    updateStateValues(key, { picture: assetId })
  }

  const setTreatments = (treatments: TreatmentEntry[]) => {
    commit({ treatments })
  }

  const switchRenderer = (rendererId: string) => {
    if (readOnly || rendererId === avatar.renderer) return
    const nextInfo = avatarRendererInfo(rendererId)
    if (!nextInfo) return
    const cleaned = cleanAvatar(
      {
        name: avatar.name,
        description: avatar.description,
        renderer: rendererId,
        settings: avatar.settings,
        poses: avatar.poses,
        treatments: avatar.treatments,
        createdBy: avatar.createdBy
      },
      null
    )
    commit({
      renderer: cleaned.renderer,
      settings: cleaned.settings,
      poses: cleaned.poses,
      treatments: cleaned.treatments
    })
  }

  const pickMediaFor = async (key: string, label: string) => {
    if (readOnly) return
    const current = key === BASE_STATE ? baseMediaId : ((typeof avatar.poses?.[key]?.picture === 'string' ? avatar.poses[key].picture : null) ?? baseMediaId ?? null)
    const picked = await pickPicture(current, {
      kinds: ['image', 'video'],
      what: `${title} — ${label} state (image, GIF, SVG, or video)`,
      context
    })
    if (!picked) return
    if (!picked.id) {
      updateStateValues(key, { picture: key === BASE_STATE ? '' : undefined })
      return
    }
    assignAsset(key, picked.id)
  }

  const importDiskFor = async (key: string, label: string) => {
    if (readOnly) return
    const [added] = await choosePictures(['image', 'video'], false, `${title} — ${label}`)
    if (added?.id) assignAsset(key, added.id)
  }

  const generateFor = async (key: string, label: string) => {
    if (readOnly) return
    const current = key === BASE_STATE ? baseMediaId : ((typeof avatar.poses?.[key]?.picture === 'string' ? avatar.poses[key].picture : null) ?? baseMediaId)
    const res = await generateImage({
      title: `${title} — ${label}`,
      sourceAssetId: current ?? undefined,
      context
    })
    if (res?.id) assignAsset(key, res.id)
  }

  return {
    avatar,
    info,
    title,
    readOnly,
    supportsFraming,
    supportsMedia,
    stateList,
    activeState,
    isBase,
    editingPoseKey,
    baseMediaId,
    activePose,
    activeMediaId,
    baseFraming,
    effectiveFraming,
    hasCrop,
    hasVisual,
    configuredCount,
    activeLookSpecs,
    activeLookValues,
    changedPoseKeys,
    changeSetting,
    resetSetting,
    clearStateOverride,
    setFraming,
    resetFraming,
    applyPreset,
    toggleFlipX,
    toggleFlipY,
    assignAsset,
    setTreatments,
    switchRenderer,
    pickMediaFor,
    importDiskFor,
    generateFor,
    updateStateValues
  }
}

export type UnifiedAvatarStudio = ReturnType<typeof useUnifiedAvatarStudio>
