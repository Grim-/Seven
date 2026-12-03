import type { ThinkingLevel } from '@shared/types'

const LABELS: Record<ThinkingLevel, string> = {
  off: 'Off',
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'XHigh',
  max: 'Max'
}

export const THINKING_HINTS: Record<ThinkingLevel, string> = {
  off: 'No thinking block; fastest replies',
  minimal: 'Very brief check before answering',
  low: 'Short reasoning budget',
  medium: 'Balanced thinking for everyday tasks',
  high: 'Deep reasoning for hard problems',
  xhigh: 'Extended deep reasoning effort',
  max: 'Unrestricted thinking'
}

export function thinkingLabel(level: ThinkingLevel): string {
  return LABELS[level] ?? level[0].toUpperCase() + level.slice(1)
}
