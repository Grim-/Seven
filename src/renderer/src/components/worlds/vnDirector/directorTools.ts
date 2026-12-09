import type { VisualEffectGroup } from '@shared/visualEffects'

/** Every floating Slate the VN Director toolbar can open. Each owns exactly one concern. */
export type VnDirectorToolModal =
  | 'cast'
  | 'props'
  | 'camera'
  | 'text_box'
  | 'backdrop'
  | 'atmosphere'
  | 'lighting'
  | 'lens'
  | 'impact'
  | 'sfx'
  | 'cue'
  | 'scene'
  | 'audio'

export interface VnDirectorToolDef {
  id: VnDirectorToolModal
  /** Toolbar button text. */
  label: string
  /** Slate title; `{line}` is replaced by the focused line's label. */
  title: string
  tag: string
  /** Lucide icon name. */
  icon: string
  tip: string
  /** Edits the focused line's delta or the scene base through one Line ⇄ Scene Base toggle. */
  scoped: boolean
  /** Effects Slates: which effect group they edit. */
  effectGroup?: VisualEffectGroup
  tone?: 'accent' | 'cyan'
  width: number
  height: number
  /** Single letter (no modifiers, outside text fields) that toggles this Slate. */
  hotkey: string
}

export const VN_DIRECTOR_TOOLS: readonly VnDirectorToolDef[] = [
  { id: 'cast', label: 'Cast', title: 'Cast & Portraits — {line}', tag: 'CAST', icon: 'Users', tip: 'Speaker, portrait, expression, slot and exits for this line', scoped: false, width: 620, height: 460, hotkey: 'C' },
  { id: 'text_box', label: 'Text Box', title: 'Dialogue Box', tag: 'TEXT', icon: 'MessageSquare', tip: 'Dialogue box layout, colors, typography, text reveal and pacing (this line or the scene default)', scoped: true, width: 460, height: 560, hotkey: 'T' },
  { id: 'props', label: 'Props', title: 'Stage Props & Choices', tag: 'PROPS', icon: 'MousePointerClick', tip: 'Stage props, scene text, SVG shapes and clickable image choices', scoped: true, width: 500, height: 520, hotkey: 'P' },
  { id: 'camera', label: 'Camera', title: 'Camera & Shot Framing', tag: 'CAMERA', icon: 'Camera', tip: 'Shot framing (this line or the scene base)', scoped: true, tone: 'cyan', width: 460, height: 440, hotkey: 'V' },
  { id: 'backdrop', label: 'Backdrop', title: 'Backdrop & Art Layers', tag: 'ART', icon: 'Image', tip: 'This line’s backdrop override, or the scene’s backdrop, overlay and frame', scoped: true, width: 500, height: 460, hotkey: 'B' },
  { id: 'atmosphere', label: 'Atmosphere', title: 'Atmosphere', tag: 'ATMOS', icon: 'CloudRain', tip: 'Weather and particle effects', scoped: true, effectGroup: 'atmosphere', width: 460, height: 480, hotkey: 'A' },
  { id: 'lighting', label: 'Lighting', title: 'Lighting', tag: 'LIGHT', icon: 'Sun', tip: 'Mood light washes and your saved light rigs', scoped: true, effectGroup: 'lighting', width: 460, height: 520, hotkey: 'L' },
  { id: 'lens', label: 'Lens', title: 'Lens & Color Grade', tag: 'LENS', icon: 'Aperture', tip: 'Vignette, color grades, blur, letterbox and edge glows', scoped: true, effectGroup: 'lens', width: 480, height: 500, hotkey: 'G' },
  { id: 'impact', label: 'Impact', title: 'Impact Cues', tag: 'IMPACT', icon: 'Zap', tip: 'One-shot shakes, flashes, lightning and punches', scoped: true, effectGroup: 'impact', width: 480, height: 500, hotkey: 'I' },
  { id: 'sfx', label: 'SFX', title: 'Sound Effects — {line}', tag: 'SFX', icon: 'AudioLines', tip: 'Sound effects played on this line', scoped: false, width: 420, height: 300, hotkey: 'S' },
  { id: 'cue', label: 'Cue', title: 'Cue Advance — {line}', tag: 'CUE', icon: 'Timer', tip: 'How a cue line (no text) moves on: click, instantly or after a timer', scoped: false, width: 400, height: 240, hotkey: 'Q' },
  { id: 'scene', label: 'Scene', title: 'Scene Transitions & Pacing', tag: 'SCENE', icon: 'Clapperboard', tip: 'Enter/exit transitions, text reveal, auto-advance and player custom responses', scoped: false, width: 500, height: 520, hotkey: 'N' },
  { id: 'audio', label: 'Audio', title: 'Scene Audio & Music', tag: 'AUDIO', icon: 'Music', tip: 'Scene music, ambience and sound channels', scoped: false, width: 480, height: 420, hotkey: 'M' }
]

/** The Slate a plain letter key toggles, if any. */
export function vnDirectorToolForKey(key: string): VnDirectorToolDef | null {
  const k = key.toUpperCase()
  return VN_DIRECTOR_TOOLS.find((t) => t.hotkey === k) ?? null
}

const BY_ID = new Map(VN_DIRECTOR_TOOLS.map((t) => [t.id, t]))

export function vnDirectorTool(id: VnDirectorToolModal): VnDirectorToolDef {
  return BY_ID.get(id) ?? VN_DIRECTOR_TOOLS[0]
}
