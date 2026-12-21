/**
 * Shared Kind classification & semantic color accents for Portable Export and Import manifests.
 * Separates user-authored creative content (Worlds, Maps, Characters, Boards, Items) from
 * built-in Seven core rule definitions (Stats, Slots, Damage Types, Checks, Reasoning Styles).
 */

const CORE_BUILTIN_KINDS = new Set<string>([
  'stat',
  'slot',
  'damage_type',
  'check',
  'skill',
  'reasoning_style'
])

/** True when a Kind represents a built-in Seven core rule/system definition rather than primary user content. */
export function isCoreBuiltinKind(kind: string | null | undefined): boolean {
  return Boolean(kind && CORE_BUILTIN_KINDS.has(kind))
}

export interface KindToneStyle {
  rail: string
  badge: string
  activeTile: string
  text: string
}

const TONE_MAP: Record<'accent' | 'blue' | 'ok' | 'purple' | 'cyan' | 'warn', KindToneStyle> = {
  accent: {
    rail: 'border-l-accent',
    badge: 'border-accent/50 bg-accent/14 text-accent',
    activeTile: 'border-accent bg-accent/14 text-ink',
    text: 'text-accent'
  },
  blue: {
    rail: 'border-l-tint-blue',
    badge: 'border-tint-blue/50 bg-tint-blue/14 text-tint-blue',
    activeTile: 'border-tint-blue bg-tint-blue/14 text-ink',
    text: 'text-tint-blue'
  },
  ok: {
    rail: 'border-l-ok',
    badge: 'border-ok/50 bg-ok/14 text-ok',
    activeTile: 'border-ok bg-ok/14 text-ink',
    text: 'text-ok'
  },
  purple: {
    rail: 'border-l-tint-purple',
    badge: 'border-tint-purple/50 bg-tint-purple/14 text-tint-purple',
    activeTile: 'border-tint-purple bg-tint-purple/14 text-ink',
    text: 'text-tint-purple'
  },
  cyan: {
    rail: 'border-l-tint-cyan',
    badge: 'border-tint-cyan/50 bg-tint-cyan/14 text-tint-cyan',
    activeTile: 'border-tint-cyan bg-tint-cyan/14 text-ink',
    text: 'text-tint-cyan'
  },
  warn: {
    rail: 'border-l-warn',
    badge: 'border-warn/50 bg-warn/14 text-warn',
    activeTile: 'border-warn bg-warn/14 text-ink',
    text: 'text-warn'
  }
}

/** Deterministic, semantic color tone for any Seven Kind (no hardcoded hex/palette values). */
export function kindToneStyle(kind: string | null | undefined): KindToneStyle {
  const k = (kind ?? '').toLowerCase()
  if (k === 'world' || k === 'map' || k === 'mapgraph' || k === 'faction') return TONE_MAP.ok
  if (k === 'vfx' || k === 'theme' || k === 'avatar') return TONE_MAP.purple
  if (k === 'sheet' || k === 'agent' || k === 'creature_template' || k === 'npc') return TONE_MAP.cyan
  if (k === 'storyboard') return TONE_MAP.accent
  if (k === 'item_template' || k === 'loot_table' || k === 'buff_template' || k === 'ability_template') return TONE_MAP.blue
  if (CORE_BUILTIN_KINDS.has(k)) return TONE_MAP.warn
  return TONE_MAP.accent
}

export interface DependencyGroup {
  kind: string
  label: string
  items: { kind: string; id: string; title: string; label: string }[]
}

/** Splits linked export dependencies into user-authored content groups vs collapsed built-in core definitions. */
export function groupExportDependencies(
  deps: readonly { kind: string; id: string; title: string; label: string }[]
): {
  userGroups: DependencyGroup[]
  coreGroups: DependencyGroup[]
  userCount: number
  coreCount: number
} {
  const userMap = new Map<string, DependencyGroup>()
  const coreMap = new Map<string, DependencyGroup>()
  let userCount = 0
  let coreCount = 0

  for (const dep of deps) {
    const isCore = isCoreBuiltinKind(dep.kind)
    const target = isCore ? coreMap : userMap
    let grp = target.get(dep.kind)
    if (!grp) {
      grp = { kind: dep.kind, label: dep.label || dep.kind, items: [] }
      target.set(dep.kind, grp)
    }
    grp.items.push(dep)
    if (isCore) coreCount++
    else userCount++
  }

  const sortGroups = (m: Map<string, DependencyGroup>) =>
    [...m.values()].sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label))

  return {
    userGroups: sortGroups(userMap),
    coreGroups: sortGroups(coreMap),
    userCount,
    coreCount
  }
}
