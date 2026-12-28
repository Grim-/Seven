import { COLOUR_NAMES, FONT_NAMES, TINT_NAMES, TYPE_NAMES, skinSurfaces } from '@shared/themeLook'
import type { StudioTab } from './edit'

export interface ThemeSearchItem {
  id: string
  tab: StudioTab
  section: string
  label: string
  keywords: string[]
  surfaceId?: string
}

const STATIC_ITEMS: ThemeSearchItem[] = [
  // Palette & Type
  { id: 'look:scheme', tab: 'palette', section: 'Surfaces & borders', label: 'Light or dark scheme', keywords: ['scheme', 'dark', 'light', 'scrollbar', 'native'] },
  { id: 'look:lettering', tab: 'type', section: 'Text & typography', label: 'Lettering & numerals', keywords: ['caps', 'spacing', 'size', 'balance', 'numerals', 'tabular', 'old style', 'lining'] },
  // Chrome
  { id: 'chrome:corners', tab: 'chrome', section: 'Corners & shape', label: 'Corners & notch', keywords: ['corner', 'notch', 'cut', 'radius', 'round', 'panel', 'control'] },
  { id: 'chrome:surfaces', tab: 'chrome', section: 'Corners & shape', label: 'Blur, solidity & glow', keywords: ['blur', 'frost', 'solid', 'solidity', 'opacity', 'glow', 'glass'] },
  { id: 'chrome:shadow', tab: 'chrome', section: 'Corners & shape', label: 'Panel shadow', keywords: ['shadow', 'drop', 'soft', 'inner', 'inset', 'elevation'] },
  { id: 'chrome:styles', tab: 'chrome', section: 'Component styles', label: 'Panel edges, tabs, hover & headings', keywords: ['frame', 'active', 'tab', 'hover', 'heading', 'underline', 'style', 'ornament'] },
  { id: 'chrome:marks', tab: 'chrome', section: 'Marks & overlays', label: 'Heading mark, scanlines & vignette', keywords: ['heading', 'mark', 'prefix', 'scanlines', 'crt', 'vignette', 'overlay'] },
  { id: 'chrome:motion', tab: 'chrome', section: 'Motion', label: 'Decoding text & glitch effects', keywords: ['motion', 'animation', 'decode', 'scramble', 'glitch', 'flicker'] },
  { id: 'chrome:frame', tab: 'chrome', section: 'Panel frame', label: '9-slice panel frame image', keywords: ['frame', '9-slice', 'border', 'image', 'slice', 'outset'] },
  { id: 'chrome:textures', tab: 'chrome', section: 'Textures & divider', label: 'Ground, surface & divider textures', keywords: ['texture', 'tile', 'pattern', 'ground', 'surface', 'divider', 'image'] },
  // Scene & Audio
  { id: 'scene:effect', tab: 'scene', section: 'Scene layers', label: 'Animated effect', keywords: ['effect', 'animated', 'background', 'particles', 'shader', 'reactions'] },
  { id: 'scene:sky', tab: 'scene', section: 'Scene layers', label: 'Sky, mood light & phase colours', keywords: ['sky', 'sun', 'moon', 'stars', 'clock', 'dawn', 'day', 'dusk', 'night', 'mood', 'light', 'glow', 'orb'] },
  { id: 'scene:gradient', tab: 'scene', section: 'Scene layers', label: 'Gradient overlay', keywords: ['gradient', 'stops', 'angle', 'backdrop'] },
  { id: 'scene:backdrop', tab: 'scene', section: 'Scene layers', label: 'Backdrop picture or video', keywords: ['backdrop', 'wallpaper', 'picture', 'image', 'video', 'darken', 'dim'] },
  { id: 'scene:chatfade', tab: 'scene', section: 'Scene layers', label: 'Tabletop chat unpinned fade', keywords: ['tabletop', 'chat', 'fade', 'opacity', 'unpinned'] },
  { id: 'audio:music', tab: 'scene', section: 'Audio', label: 'Music tracks & volume', keywords: ['music', 'audio', 'sound', 'track', 'loop', 'volume'] },
  { id: 'audio:events', tab: 'scene', section: 'Audio', label: 'Event sounds', keywords: ['sound', 'sfx', 'reply', 'reminder', 'ask', 'notification', 'audio'] }
]

export function buildThemeSearchIndex(): ThemeSearchItem[] {
  const items: ThemeSearchItem[] = [...STATIC_ITEMS]

  for (const c of COLOUR_NAMES) {
    const isText = c.id === 'ink' || c.id === 'dim' || c.id === 'faint' || c.id === 'on-accent'
    items.push({
      id: `colour:${c.id}`,
      tab: isText ? 'type' : 'palette',
      section: isText ? 'Text & typography' : 'Surfaces & borders',
      label: c.label,
      keywords: [c.id, c.label.toLowerCase(), 'colour', 'color', 'palette']
    })
  }
  for (const t of TINT_NAMES) {
    items.push({
      id: `tint:${t.id}`,
      tab: 'palette',
      section: 'Tints',
      label: `${t.label} tint`,
      keywords: [t.id, t.label.toLowerCase(), 'tint', 'tag', 'badge', 'colour', 'color']
    })
  }
  for (const f of FONT_NAMES) {
    items.push({
      id: `font:${f.id}`,
      tab: 'type',
      section: 'Text & typography',
      label: `${f.label} font`,
      keywords: [f.id, f.label.toLowerCase(), 'font', 'family', 'typeface', 'typography']
    })
  }
  for (const tr of TYPE_NAMES) {
    items.push({
      id: `type:${tr.id}`,
      tab: 'type',
      section: 'Text & typography',
      label: `${tr.label} style`,
      keywords: [tr.id, tr.label.toLowerCase(), 'type', 'text', 'size', 'weight', 'tracking', 'case', 'font']
    })
  }
  for (const s of skinSurfaces()) {
    items.push({
      id: `surface:${s.id}`,
      tab: 'inspect',
      section: 'Inspect surface',
      label: s.label,
      keywords: [s.id, s.label.toLowerCase(), s.group.toLowerCase(), 'surface', 'element', 'inspect', 'padding', 'margin', 'css', 'decoration', 'edge'],
      surfaceId: s.id
    })
  }
  return items
}

export function filterThemeSearch(items: readonly ThemeSearchItem[], rawQuery: string): ThemeSearchItem[] {
  const q = rawQuery.trim().toLowerCase()
  if (!q) return []
  const tokens = q.split(/\s+/).filter(Boolean)
  return items.filter((item) => {
    const haystack = `${item.label} ${item.section} ${item.keywords.join(' ')}`.toLowerCase()
    return tokens.every((tok) => haystack.includes(tok))
  })
}

export function matchesSectionQuery(query: string | undefined, text: string): boolean {
  const q = query?.trim().toLowerCase()
  if (!q) return true
  const tokens = q.split(/\s+/).filter(Boolean)
  const hay = text.toLowerCase()
  return tokens.every((tok) => hay.includes(tok))
}
