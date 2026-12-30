import type { MapInputSpec } from '@shared/graphTypes'

/** A single-section node with more settings than this still splits into tabs; multi-section nodes tab as soon as they declare 2+ sections. */
const TABS_ABOVE = 5
/** Maximum tabs rendered on one node card (`Common` included). */
const MOST_TABS = 5

const COMMON = 'Common'
const MORE = 'More'

export interface SettingTab<T extends Pick<MapInputSpec, 'section' | 'common'> = MapInputSpec> {
  id: string
  label: string
  inputs: T[]
  /** Its inputs come from several merged overflow sections: each renders under its own heading. */
  headed: boolean
}

/**
 * Which tabs (by index, in order) show on a line `room` wide, given each one's width; the rest go under a "+N" button
 * `more` wide. The `active` one (-1 for none) always shows, in place of the last that would.
 */
export function tabsThatFit(widths: readonly number[], room: number, gap: number, more: number, active: number): number[] {
  const all = widths.map((_, i) => i)
  const across = (shown: readonly number[]) => shown.reduce((sum, i) => sum + widths[i] + gap, 0)
  if (across(all) - gap <= room) return all
  let shown = all
  while (shown.length > 1 && across(shown) + more > room) shown = shown.filter((i) => i !== shown.findLast((at) => at !== active))
  return shown
}

/** Inputs gathered by section, in the order the sections first appear. */
export function bySection<T extends Pick<MapInputSpec, 'section'>>(inputs: readonly T[]): Map<string, T[]> {
  const sections = new Map<string, T[]>()
  for (const input of inputs) sections.set(input.section ?? '', [...(sections.get(input.section ?? '') ?? []), input])
  return sections
}

/**
 * Computes schema-driven setting tabs for a node:
 * - Returns `[]` for compact single-section nodes (≤ 5 settings in one group), which use a simple fold row.
 * - Whenever a node declares `common: true` settings alongside other settings, 2+ named sections, or > 5 settings,
 *   organizes them into up to 5 tabs (`Common` first, then declared sections, merging any overflow into `More`).
 */
export function settingTabs<T extends Pick<MapInputSpec, 'section' | 'common'>>(settings: readonly T[]): SettingTab<T>[] {
  if (!settings.length) return []
  const common = settings.filter((s) => s.common)
  const remaining = settings.filter((s) => !s.common)
  const sections = [...bySection(remaining)]
  const totalGroups = (common.length ? 1 : 0) + sections.length
  if (totalGroups < 2 && settings.length <= TABS_ABOVE) return []

  if (!remaining.length) {
    return [{ id: COMMON, label: COMMON, inputs: common, headed: false }]
  }

  const room = MOST_TABS - (common.length ? 1 : 0)
  if (sections.length <= room) {
    return [
      ...(common.length ? [{ id: COMMON, label: COMMON, inputs: common, headed: false }] : []),
      ...sections.map(([name, inputs]) => ({ id: name || MORE, label: name || MORE, inputs, headed: false }))
    ]
  }

  // More sections than fit in `MOST_TABS`: keep the largest `room - 1` sections in declaration order and merge the rest into `More`.
  const largest = [...sections].sort((a, b) => b[1].length - a[1].length)
  const own = new Set(largest.slice(0, Math.max(1, room - 1)).map(([name]) => name))
  const rest = sections.filter(([name]) => !own.has(name))
  return [
    ...(common.length ? [{ id: COMMON, label: COMMON, inputs: common, headed: false }] : []),
    ...sections.filter(([name]) => own.has(name)).map(([name, inputs]) => ({ id: name || MORE, label: name || MORE, inputs, headed: false })),
    ...(rest.length
      ? [
          {
            id: MORE,
            label: rest.length === 1 && rest[0][0] ? rest[0][0] : MORE,
            inputs: rest.flatMap(([, inputs]) => inputs),
            headed: rest.length > 1
          }
        ]
      : [])
  ]
}
