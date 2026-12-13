import { toId } from '../ids'

/** Theme colours a stage light can use; never raw colours, so every skin relights scenes consistently. */
export type LightRigTone =
  | 'accent'
  | 'ink'
  | 'warn'
  | 'alert'
  | 'ok'
  | 'cyan'
  | 'sky'
  | 'amber'
  | 'purple'
  | 'green'
  | 'secondary'
  | 'line'

export const LIGHT_RIG_TONES: readonly { id: LightRigTone; label: string; cssVar: string }[] = [
  { id: 'accent', label: 'Accent', cssVar: '--color-accent' },
  { id: 'ink', label: 'White', cssVar: '--color-ink' },
  { id: 'amber', label: 'Amber', cssVar: '--color-tint-amber' },
  { id: 'warn', label: 'Gold', cssVar: '--color-warn' },
  { id: 'alert', label: 'Red', cssVar: '--color-alert' },
  { id: 'ok', label: 'Green', cssVar: '--color-ok' },
  { id: 'green', label: 'Venom', cssVar: '--color-tint-green' },
  { id: 'cyan', label: 'Cyan', cssVar: '--color-tint-cyan' },
  { id: 'sky', label: 'Sky', cssVar: '--color-tint-sky' },
  { id: 'purple', label: 'Violet', cssVar: '--color-tint-purple' },
  { id: 'secondary', label: 'Secondary', cssVar: '--color-secondary-ink' },
  { id: 'line', label: 'Steel', cssVar: '--color-line' }
]

const TONE_IDS = new Set<string>(LIGHT_RIG_TONES.map((t) => t.id))

export function lightRigToneVar(tone: LightRigTone): string {
  return LIGHT_RIG_TONES.find((t) => t.id === tone)?.cssVar ?? '--color-accent'
}

/**
 * An ambient stage light (vault: `light-rigs/<id>.json`). The built-in lights (Hearth, Frostlight…) are these too,
 * placed by their own effect ids (`mood_hearth`); saving one with a built-in's id customises that built-in, and
 * deleting the saved file resets it. New lights are placed into effect stacks as `light:<id>`.
 */
export interface LightRig {
  id: string
  name: string
  description?: string
  /** Lucide icon name for its tile and chip. */
  icon: string
  /** True for the shipped default of a built-in light (never stored). */
  builtin?: boolean
  /** Hot centre colour and how strong it is (5–90 %). */
  inner: LightRigTone
  innerMix: number
  /** Colour it falls off into and how strong that is (0–90 %). */
  mid: LightRigTone
  midMix: number
  /** Picked centre colour (hex); unset uses the `inner` theme colour. */
  innerColor?: string
  /** Picked falloff colour (hex); unset uses the `mid` theme colour. */
  midColor?: string
  /** Where the light pools on stage, 0–100 %. */
  x: number
  y: number
  /** Size of the pool of light, as % of the stage (20–240). */
  spreadX: number
  spreadY: number
  /** Where the falloff colour sits between centre and nothing, 10–90 %. */
  falloff: number
  /** Strength when added to a scene, 0.05–1. */
  intensity: number
  updatedAt: number
}

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n))
const num = (v: unknown, fallback: number, lo: number, hi: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fallback
const tone = (v: unknown, fallback: LightRigTone): LightRigTone =>
  typeof v === 'string' && TONE_IDS.has(v) ? (v as LightRigTone) : fallback

const hex = (v: unknown): string => (typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v.trim()) ? v.trim() : '')

/** The CSS colour a light's centre or falloff uses: its picked colour, else its theme colour. */
export function lightRigColor(picked: string | undefined, tone: LightRigTone): string {
  return picked || `var(${lightRigToneVar(tone)})`
}

export function cleanLightRig(raw: unknown, fallbackId?: string): LightRig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  const name = (typeof v.name === 'string' && v.name.trim()) || fallbackId || 'Custom Light'
  const rawId = (typeof v.id === 'string' && v.id.trim()) || fallbackId || toId(name)
  const id = toId(rawId) || rawId.replace(/[^a-zA-Z0-9_-]/g, '_') || 'light'
  const description = typeof v.description === 'string' ? v.description.trim() : ''
  const base = BUILTIN_LIGHT_RIGS.find((b) => b.id === id)
  return {
    id,
    name,
    ...(description ? { description } : {}),
    icon: (typeof v.icon === 'string' && v.icon.trim()) || base?.icon || 'Lamp',
    inner: tone(v.inner, base?.inner ?? 'warn'),
    innerMix: Math.round(num(v.innerMix, base?.innerMix ?? 36, 5, 90)),
    mid: tone(v.mid, base?.mid ?? 'accent'),
    midMix: Math.round(num(v.midMix, base?.midMix ?? 18, 0, 90)),
    ...(hex(v.innerColor) ? { innerColor: hex(v.innerColor) } : {}),
    ...(hex(v.midColor) ? { midColor: hex(v.midColor) } : {}),
    x: Math.round(num(v.x, base?.x ?? 50, 0, 100)),
    y: Math.round(num(v.y, base?.y ?? 100, 0, 100)),
    spreadX: Math.round(num(v.spreadX, base?.spreadX ?? 120, 20, 240)),
    spreadY: Math.round(num(v.spreadY, base?.spreadY ?? 90, 20, 240)),
    falloff: Math.round(num(v.falloff, base?.falloff ?? 48, 10, 90)),
    intensity: Math.round(num(v.intensity, base?.intensity ?? 0.4, 0.05, 1) * 100) / 100,
    updatedAt: typeof v.updatedAt === 'number' && Number.isFinite(v.updatedAt) ? v.updatedAt : Date.now()
  }
}

const BUILT = 1700000000000

/** The shipped look of a built-in mood light: a wash rising from the bottom of the stage. */
const mood = (
  id: string,
  name: string,
  icon: string,
  description: string,
  inner: LightRigTone,
  mid: LightRigTone,
  intensity: number
): LightRig => ({
  id,
  name,
  description,
  icon,
  builtin: true,
  inner,
  innerMix: 36,
  mid,
  midMix: 18,
  x: 50,
  y: 100,
  spreadX: 120,
  spreadY: 90,
  falloff: 48,
  intensity,
  updatedAt: BUILT
})

/** The built-in lights, one per registered `lighting` effect with the same id. */
export const BUILTIN_LIGHT_RIGS: readonly LightRig[] = [
  mood('mood_hearth', 'Hearth', 'Flame', 'Warm amber firelight glow from hearth and torchlight.', 'accent', 'warn', 0.42),
  mood('mood_sanctuary', 'Sanctuary', 'Sun', 'Calm sunlit emerald-gold light for safe havens.', 'ok', 'accent', 0.36),
  mood('mood_blight', 'Blight', 'Droplets', 'Sickly venomous miasma wash for cursed ground.', 'ok', 'alert', 0.44),
  mood('mood_frost', 'Frostlight', 'Snowflake', 'Pale winter moonlit wash of crisp ice and mist.', 'secondary', 'ink', 0.4),
  mood('mood_crimson', 'Crimson', 'Moon', 'Ominous ember-red dread wash for danger or blood moons.', 'alert', 'warn', 0.45),
  mood('mood_arcane', 'Arcane', 'Sparkles', 'Luminous astral wash of mana and ley-line light.', 'secondary', 'accent', 0.42),
  mood('mood_dusk', 'Twilight', 'Sunset', 'Deep sunset amber fading into evening shadow.', 'warn', 'secondary', 0.4),
  mood('mood_storm', 'Stormlight', 'Wind', 'Overcast steel-blue atmosphere beneath heavy clouds.', 'secondary', 'line', 0.42)
]

const BUILTIN_IDS = new Set(BUILTIN_LIGHT_RIGS.map((r) => r.id))

/** True when this id is a built-in light (placed by its own effect id rather than `light:<id>`). */
export function isBuiltinLightId(id: string): boolean {
  return BUILTIN_IDS.has(id)
}
