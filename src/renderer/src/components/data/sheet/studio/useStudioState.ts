import { useMemo } from 'react'
import { avatarRendererInfo, PICTURE_RENDERER, type TreatmentEntry } from '@shared/avatars'
import { POSE_OPTIONS } from '@shared/moods'
import type { SettingValue, SettingValues } from '@shared/settingSpec'
import type { CharacterExpressionMedia, CharacterPortraitCrop } from '@shared/types'
import { showName } from '@shared/ids'
import { choosePictures } from '../../../../lib/importFiles'
import { generateImage } from '../../../pictures/GenerateImageModal'
import { pickPicture } from '../../PicturePicker'
import { SHEET_LOOK_DEFAULTS, sheetToAvatar } from '../sheetAvatar'
import type { SheetDraft } from '../facets'
import type { SheetDraftCtl } from '../useSheetDraft'

export const BASE_STATE = '__base__'

const PICTURE_INFO = avatarRendererInfo(PICTURE_RENDERER)
const PICTURE_LOOK_SPECS = (PICTURE_INFO?.settings ?? []).filter((s) => s.name !== 'picture')
const PICTURE_POSE_SPECS = PICTURE_LOOK_SPECS.filter((s) => PICTURE_INFO?.poseSettings.includes(s.name))

export type VisualPatch = Partial<Pick<SheetDraft, 'portraitFlipX' | 'portraitFlipY' | 'portraitCrop' | 'expressions' | 'avatarLook'>> & {
  image?: string | null
}

export interface StudioStateEntry {
  key: string
  label: string
  custom?: boolean
}

export function useStudioState(ctl: SheetDraftCtl, selectedKey: string) {
  const sheet = ctl.full
  const title = showName(sheet.title)
  const context = ctl.context
  const baseImage = sheet.image ?? null
  const portraitFlipX = Boolean(sheet.portraitFlipX)
  const portraitFlipY = Boolean(sheet.portraitFlipY)
  const expressions = useMemo(() => sheet.expressions ?? {}, [sheet.expressions])

  const patch = (p: VisualPatch) => {
    const { image, ...rest } = p
    if (image !== undefined) ctl.setPicture(image)
    if (Object.keys(rest).length) ctl.change({ ...ctl.draft, ...rest })
  }

  const stateList = useMemo(() => {
    const out: StudioStateEntry[] = [{ key: BASE_STATE, label: 'Base Default' }, ...POSE_OPTIONS.map((p) => ({ key: p.value, label: p.label }))]
    const seen = new Set(out.map((o) => o.key))
    for (const k of Object.keys(expressions)) {
      if (!seen.has(k)) {
        seen.add(k)
        out.push({ key: k, label: k.replace(/[_-]+/g, ' '), custom: true })
      }
    }
    return out
  }, [expressions])

  const activeState = stateList.find((s) => s.key === selectedKey) ?? stateList[0]
  const isBase = activeState.key === BASE_STATE
  const activeEntry = !isBase ? expressions[activeState.key] : undefined
  const activeMediaId = activeEntry?.assetId || baseImage
  const effectiveFlipX = isBase ? portraitFlipX : (activeEntry?.flipX ?? portraitFlipX)
  const effectiveFlipY = isBase ? portraitFlipY : (activeEntry?.flipY ?? portraitFlipY)
  const effectiveCrop: CharacterPortraitCrop | undefined = isBase ? sheet.portraitCrop : (activeEntry?.crop ?? sheet.portraitCrop)
  const configuredCount = Object.keys(expressions).length
  const editingPoseKey = isBase ? '' : activeState.key
  const previewAvatar = useMemo(() => sheetToAvatar(sheet, isBase ? null : activeState.key), [sheet, isBase, activeState.key])

  const avatarLook = sheet.avatarLook
  const baseLookValues: SettingValues = useMemo(() => ({ ...SHEET_LOOK_DEFAULTS, ...(avatarLook?.settings ?? {}) }), [avatarLook?.settings])
  const ownPoseLookValues: SettingValues = useMemo(
    () => (!isBase && avatarLook?.poses?.[activeState.key] ? avatarLook.poses[activeState.key] : {}),
    [isBase, avatarLook?.poses, activeState.key]
  )
  const activeLookValues: SettingValues = useMemo(() => ({ ...baseLookValues, ...ownPoseLookValues }), [baseLookValues, ownPoseLookValues])
  const activeLookSpecs = isBase ? PICTURE_LOOK_SPECS : PICTURE_POSE_SPECS
  const changedPoseKeys = useMemo(() => Object.keys(ownPoseLookValues), [ownPoseLookValues])

  const changeLookSetting = (name: string, value: SettingValue) => {
    const cur = sheet.avatarLook ?? {}
    if (isBase) return patch({ avatarLook: { ...cur, settings: { ...(cur.settings ?? {}), [name]: value } } })
    const curPoses = cur.poses ?? {}
    patch({ avatarLook: { ...cur, poses: { ...curPoses, [activeState.key]: { ...(curPoses[activeState.key] ?? {}), [name]: value } } } })
  }

  const resetLookSetting = (name: string) => {
    if (isBase) return
    const cur = sheet.avatarLook ?? {}
    const curPose = { ...(cur.poses?.[activeState.key] ?? {}) }
    delete curPose[name]
    const nextPoses = { ...(cur.poses ?? {}) }
    if (Object.keys(curPose).length) nextPoses[activeState.key] = curPose
    else delete nextPoses[activeState.key]
    patch({ avatarLook: { ...cur, poses: Object.keys(nextPoses).length ? nextPoses : undefined } })
  }

  const setTreatments = (treatments: TreatmentEntry[]) => patch({ avatarLook: { ...(sheet.avatarLook ?? {}), treatments } })

  const setEntry = (key: string, next: CharacterExpressionMedia | null) => {
    if (key === BASE_STATE) {
      return patch({
        image: next?.assetId ?? null,
        ...(next?.flipX !== undefined ? { portraitFlipX: next.flipX } : {}),
        ...(next?.flipY !== undefined ? { portraitFlipY: next.flipY } : {}),
        ...(next?.crop !== undefined ? { portraitCrop: next.crop } : {})
      })
    }
    const copy = { ...expressions }
    if (!next || (!next.assetId && !next.crop && !next.flipX && !next.flipY)) delete copy[key]
    else copy[key] = next
    patch({ expressions: copy })
  }

  const applyCrop = (crop: CharacterPortraitCrop | null) => {
    if (isBase) return patch({ portraitCrop: crop ?? undefined })
    const prev = expressions[activeState.key]
    setEntry(activeState.key, {
      assetId: prev?.assetId ?? '',
      ...(prev?.flipX ? { flipX: true } : {}),
      ...(prev?.flipY ? { flipY: true } : {}),
      ...(crop ? { crop } : {})
    })
  }

  const assignAsset = (key: string, assetId: string) => {
    if (key === BASE_STATE) return patch({ image: assetId })
    const prev = expressions[key]
    setEntry(key, {
      assetId,
      ...(prev?.flipX ? { flipX: true } : {}),
      ...(prev?.flipY ? { flipY: true } : {}),
      ...(prev?.crop ? { crop: prev.crop } : {})
    })
  }

  const toggleFlipX = () => {
    if (isBase) return patch({ portraitFlipX: !portraitFlipX })
    setEntry(activeState.key, {
      assetId: activeEntry?.assetId ?? '',
      flipX: !(activeEntry?.flipX ?? portraitFlipX) || undefined,
      ...(activeEntry?.flipY ? { flipY: true } : {}),
      ...(activeEntry?.crop ? { crop: activeEntry.crop } : {})
    })
  }

  const toggleFlipY = () => {
    if (isBase) return patch({ portraitFlipY: !portraitFlipY })
    setEntry(activeState.key, {
      assetId: activeEntry?.assetId ?? '',
      ...(activeEntry?.flipX ? { flipX: true } : {}),
      flipY: !(activeEntry?.flipY ?? portraitFlipY) || undefined,
      ...(activeEntry?.crop ? { crop: activeEntry.crop } : {})
    })
  }

  const pickMediaFor = async (key: string, label: string) => {
    const current = key === BASE_STATE ? baseImage : (expressions[key]?.assetId ?? baseImage ?? null)
    const picked = await pickPicture(current, { kinds: ['image', 'video'], what: `${title} — ${label} state (image, GIF, SVG, or video)`, context })
    if (!picked) return
    if (!picked.id) return setEntry(key, null)
    assignAsset(key, picked.id)
  }

  const importDiskFor = async (key: string, label: string) => {
    const [added] = await choosePictures(['image', 'video'], false, `${title} — ${label}`)
    if (added?.id) assignAsset(key, added.id)
  }

  const generateFor = async (key: string, label: string) => {
    const res = await generateImage({
      title: `${title} — ${label}`,
      sourceAssetId: (key === BASE_STATE ? baseImage : (expressions[key]?.assetId ?? baseImage)) ?? undefined,
      context
    })
    if (res?.id) assignAsset(key, res.id)
  }

  return {
    sheet,
    title,
    baseImage,
    portraitFlipX,
    portraitFlipY,
    expressions,
    stateList,
    activeState,
    isBase,
    activeEntry,
    activeMediaId,
    effectiveFlipX,
    effectiveFlipY,
    effectiveCrop,
    configuredCount,
    editingPoseKey,
    previewAvatar,
    activeLookSpecs,
    activeLookValues,
    changedPoseKeys,
    changeLookSetting,
    resetLookSetting,
    setTreatments,
    setEntry,
    applyCrop,
    assignAsset,
    toggleFlipX,
    toggleFlipY,
    pickMediaFor,
    importDiskFor,
    generateFor
  }
}

export type StudioState = ReturnType<typeof useStudioState>
