import type { VisualEffectGroup } from '@shared/visualEffects'
import { keySpec, registerKeybindGroup, registerKeybinds } from '../../../store/keybinds'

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
  /** The default letter that toggles this Slate (rebindable as `vnToolKey(id)`). */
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

/** The keybind id of the key that toggles a tool's Slate. */
export function vnToolKey(id: VnDirectorToolModal): string {
  return `vn.tool.${id}`
}

registerKeybindGroup({ id: 'vn', title: 'Visual novel director', order: 64 })
registerKeybinds([
  ...VN_DIRECTOR_TOOLS.map((t) => ({ id: vnToolKey(t.id), group: 'vn', label: `${t.label} slate`, hint: t.tip, defaultSpec: keySpec(t.hotkey) })),
  { id: 'vn.newLine', group: 'vn', label: 'New line', hint: 'Adds a line after the focused one, spoken by the same cast member.', defaultSpec: { code: 'KeyN', alt: true, display: 'Alt+N' } },
  { id: 'vn.newBeat', group: 'vn', label: 'New beat', hint: 'Starts a new beat after the focused line.', defaultSpec: { code: 'KeyB', ctrl: true, shift: true, display: 'Ctrl+Shift+B' } },
  { id: 'vn.newVisualBeat', group: 'vn', label: 'New visual beat', hint: 'Adds a picture-only beat after the focused line.', defaultSpec: { code: 'KeyV', ctrl: true, shift: true, display: 'Ctrl+Shift+V' } },
  { id: 'vn.focusUp', group: 'vn', label: 'Focus the line above', hint: 'Moves the focus up a line without picking it.', defaultSpec: { code: 'ArrowUp', alt: true, display: 'Alt+Up' } },
  { id: 'vn.focusDown', group: 'vn', label: 'Focus the line below', hint: 'Moves the focus down a line without picking it.', defaultSpec: { code: 'ArrowDown', alt: true, display: 'Alt+Down' } },
  { id: 'vn.prevLine', group: 'vn', label: 'Previous line', hint: 'Picks the line before.', defaultSpec: keySpec('ArrowUp') },
  { id: 'vn.prevLineLeft', group: 'vn', label: 'Previous line (second key)', hint: 'Also picks the line before.', defaultSpec: keySpec('ArrowLeft') },
  { id: 'vn.nextLine', group: 'vn', label: 'Next line', hint: 'Picks the line after.', defaultSpec: keySpec('ArrowDown') },
  { id: 'vn.nextLineRight', group: 'vn', label: 'Next line (second key)', hint: 'Also picks the line after.', defaultSpec: keySpec('ArrowRight') },
  { id: 'vn.prevBeat', group: 'vn', label: 'Previous beat', hint: 'Picks the start of this beat, then the beat before.', defaultSpec: { code: 'ArrowUp', shift: true, display: 'Shift+Up' } },
  { id: 'vn.prevBeatLeft', group: 'vn', label: 'Previous beat (second key)', hint: 'Also steps back a beat.', defaultSpec: { code: 'ArrowLeft', shift: true, display: 'Shift+Left' } },
  { id: 'vn.nextBeat', group: 'vn', label: 'Next beat', hint: 'Picks the start of the next beat.', defaultSpec: { code: 'ArrowDown', shift: true, display: 'Shift+Down' } },
  { id: 'vn.nextBeatRight', group: 'vn', label: 'Next beat (second key)', hint: 'Also steps on a beat.', defaultSpec: { code: 'ArrowRight', shift: true, display: 'Shift+Right' } },
  { id: 'vn.firstLine', group: 'vn', label: 'First line', hint: 'Picks the scene’s first line.', defaultSpec: keySpec('Home') },
  { id: 'vn.lastLine', group: 'vn', label: 'Last line', hint: 'Picks the scene’s last line.', defaultSpec: keySpec('End') }
])

const BY_ID = new Map(VN_DIRECTOR_TOOLS.map((t) => [t.id, t]))

export function vnDirectorTool(id: VnDirectorToolModal): VnDirectorToolDef {
  return BY_ID.get(id) ?? VN_DIRECTOR_TOOLS[0]
}
