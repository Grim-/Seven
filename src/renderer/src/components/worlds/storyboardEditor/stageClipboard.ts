import { create } from 'zustand'
import type { StoryNodeData } from '@shared/game/storyboards'

export type NodeSectionKey =
  | 'art'
  | 'props'
  | 'fx'
  | 'camera'
  | 'transitions'
  | 'stage_all'
  | 'audio'
  | 'cast'
  | 'custom_response'
  | 'mutations'
  | 'rules'

export const NODE_SECTION_LABELS: Record<NodeSectionKey, string> = {
  art: 'Art & Layers',
  props: 'Props & Text',
  fx: 'Visual FX',
  camera: 'Camera',
  transitions: 'Transitions & Pacing',
  stage_all: 'Stage & FX',
  audio: 'Audio',
  cast: 'Scene Cast',
  custom_response: 'Custom Response',
  mutations: 'World Mutations',
  rules: 'Condition Rules'
}

export interface SectionClipboardEntry {
  section: NodeSectionKey
  patch: Partial<StoryNodeData>
  fromTitle: string
  copiedAt: number
}

export type StageFxClipboard = Pick<
  StoryNodeData,
  | 'image'
  | 'overlayImage'
  | 'frameImage'
  | 'letterbox'
  | 'layout'
  | 'camera'
  | 'cameraMove'
  | 'enterFx'
  | 'enterMs'
  | 'exitFx'
  | 'exitMs'
  | 'effects'
  | 'weather'
  | 'moodPreset'
  | 'moodStrength'
  | 'typewriter'
  | 'typeSpeedMs'
  | 'reveal'
  | 'autoAdvanceMs'
>

export type AudioClipboard = Pick<StoryNodeData, 'audio' | 'ambientTrack' | 'audioAction'>

interface StageClipboardState {
  sections: Partial<Record<NodeSectionKey, SectionClipboardEntry>>
  lastSection: NodeSectionKey | null
  /** Multi-section selective property copy bundle (created via the Copy Properties selector). */
  bundle: { keys: NodeSectionKey[]; patch: Partial<StoryNodeData>; fromTitle: string; copiedAt: number } | null
  // Legacy convenience accessors kept in sync with `sections.stage_all` and `sections.audio`
  stage: StageFxClipboard | null
  stageFrom: string
  audio: AudioClipboard | null
  audioFrom: string
  copySection: (section: NodeSectionKey, data: StoryNodeData, fromTitle: string) => void
  copyBundle: (keys: readonly NodeSectionKey[], data: StoryNodeData, fromTitle: string) => void
  copyStage: (data: StoryNodeData, fromTitle: string) => void
  copyAudio: (data: StoryNodeData, fromTitle: string) => void
}

function clone<T>(v: T): T {
  if (v === undefined || v === null) return v
  return structuredClone(v)
}

export function extractArtPatch(data: StoryNodeData): Partial<StoryNodeData> {
  return {
    image: data.image,
    overlayImage: data.overlayImage,
    frameImage: data.frameImage,
    letterbox: data.letterbox,
    layout: data.layout
  }
}

export function extractFxPatch(data: StoryNodeData): Partial<StoryNodeData> {
  return {
    effects: clone(data.effects),
    weather: data.weather,
    moodPreset: data.moodPreset,
    moodStrength: data.moodStrength
  }
}

export function extractCameraPatch(data: StoryNodeData): Partial<StoryNodeData> {
  return {
    camera: clone(data.camera),
    cameraMove: data.cameraMove
  }
}

export function extractTransitionsPatch(data: StoryNodeData): Partial<StoryNodeData> {
  return {
    enterFx: data.enterFx,
    enterMs: data.enterMs,
    exitFx: data.exitFx,
    exitMs: data.exitMs,
    letterbox: data.letterbox,
    typewriter: data.typewriter,
    typeSpeedMs: data.typeSpeedMs,
    reveal: clone(data.reveal),
    autoAdvanceMs: data.autoAdvanceMs
  }
}

export function extractStageFxPatch(data: StoryNodeData): StageFxClipboard {
  return {
    ...extractArtPatch(data),
    ...extractCameraPatch(data),
    ...extractTransitionsPatch(data),
    ...extractFxPatch(data)
  }
}

export function extractAudioPatch(data: StoryNodeData): AudioClipboard {
  return {
    audio: clone(data.audio),
    ambientTrack: data.ambientTrack,
    audioAction: data.audioAction
  }
}

export function extractPropsPatch(data: StoryNodeData): Partial<StoryNodeData> {
  return {
    props: clone(data.props),
    textLayout: clone(data.textLayout)
  }
}

export function extractSectionPatch(section: NodeSectionKey, data: StoryNodeData): Partial<StoryNodeData> {
  if (section === 'art') return extractArtPatch(data)
  if (section === 'props') return extractPropsPatch(data)
  if (section === 'fx') return extractFxPatch(data)
  if (section === 'camera') return extractCameraPatch(data)
  if (section === 'transitions') return extractTransitionsPatch(data)
  if (section === 'stage_all') return { ...extractStageFxPatch(data), ...extractPropsPatch(data) }
  if (section === 'audio') return extractAudioPatch(data)
  if (section === 'cast') return { cast: clone(data.cast) }
  if (section === 'custom_response') {
    return {
      allowDmImprov: data.allowDmImprov,
      varName: data.varName,
      promptPlaceholder: data.promptPlaceholder
    }
  }
  if (section === 'mutations') return { mutations: clone(data.mutations) }
  return {
    logicOp: data.logicOp,
    rules: clone(data.rules),
    flag: data.flag,
    op: data.op,
    expected: data.expected
  }
}

export const useStageClipboard = create<StageClipboardState>((set) => ({
  sections: {},
  lastSection: null,
  bundle: null,
  stage: null,
  stageFrom: '',
  audio: null,
  audioFrom: '',

  copySection: (section, data, fromTitle) => {
    const title = fromTitle || 'Node'
    const patch = extractSectionPatch(section, data)
    const entry: SectionClipboardEntry = { section, patch, fromTitle: title, copiedAt: Date.now() }
    set((prev) => ({
      sections: { ...prev.sections, [section]: entry },
      lastSection: section,
      bundle: { keys: [section], patch, fromTitle: title, copiedAt: entry.copiedAt },
      ...(section === 'stage_all' ? { stage: patch as StageFxClipboard, stageFrom: title } : {}),
      ...(section === 'audio' ? { audio: patch as AudioClipboard, audioFrom: title } : {})
    }))
  },

  copyBundle: (keys, data, fromTitle) => {
    const unique = [...new Set(keys)]
    if (!unique.length) return
    const title = fromTitle || 'Node'
    const merged: Partial<StoryNodeData> = {}
    for (const k of unique) {
      Object.assign(merged, extractSectionPatch(k, data))
    }
    set({
      bundle: { keys: unique, patch: merged, fromTitle: title, copiedAt: Date.now() },
      lastSection: unique[0]
    })
  },

  copyStage: (data, fromTitle) => {
    const title = fromTitle || 'Node'
    const patch = extractStageFxPatch(data)
    set((prev) => ({
      sections: {
        ...prev.sections,
        stage_all: { section: 'stage_all', patch, fromTitle: title, copiedAt: Date.now() }
      },
      lastSection: 'stage_all',
      stage: patch,
      stageFrom: title
    }))
  },

  copyAudio: (data, fromTitle) => {
    const title = fromTitle || 'Node'
    const patch = extractAudioPatch(data)
    set((prev) => ({
      sections: {
        ...prev.sections,
        audio: { section: 'audio', patch, fromTitle: title, copiedAt: Date.now() }
      },
      lastSection: 'audio',
      audio: patch,
      audioFrom: title
    }))
  }
}))
