import type { GraphPortTone } from './types'

/** CSS colour of each port tone (wires, spawn menu dots, SVG socket shapes). */
export const TONE_COLOR: Record<GraphPortTone, string> = {
  default: 'var(--color-dim)',
  accent: 'var(--color-accent)',
  ok: 'var(--color-ok)',
  alert: 'var(--color-alert)',
  cyan: 'var(--color-tint-cyan)',
  sky: 'var(--color-tint-sky)',
  purple: 'var(--color-tint-purple)',
  orange: 'var(--color-tint-orange)',
  teal: 'var(--color-tint-teal)',
  pink: 'var(--color-tint-red-ink)',
  amber: 'var(--color-tint-amber)'
}

/** Node card left border of each tone. */
export const TONE_BORDER: Record<GraphPortTone, string> = {
  default: 'border-l-dim',
  accent: 'border-l-accent',
  ok: 'border-l-ok',
  alert: 'border-l-alert',
  cyan: 'border-l-tint-cyan',
  sky: 'border-l-tint-sky',
  purple: 'border-l-tint-purple',
  orange: 'border-l-tint-orange',
  teal: 'border-l-tint-teal',
  pink: 'border-l-tint-red-ink',
  amber: 'border-l-tint-amber'
}

/** Unwired socket of each tone. */
export const TONE_SOCKET_EMPTY: Record<GraphPortTone, string> = {
  default: 'border-dim bg-bg hover:border-ink hover:bg-ink',
  accent: 'border-accent bg-bg hover:bg-accent',
  ok: 'border-ok bg-bg hover:bg-ok',
  alert: 'border-alert bg-bg hover:bg-alert',
  cyan: 'border-tint-cyan bg-bg hover:bg-tint-cyan',
  sky: 'border-tint-sky bg-bg hover:bg-tint-sky',
  purple: 'border-tint-purple bg-bg hover:bg-tint-purple',
  orange: 'border-tint-orange bg-bg hover:bg-tint-orange',
  teal: 'border-tint-teal bg-bg hover:bg-tint-teal',
  pink: 'border-tint-red-ink bg-bg hover:bg-tint-red-ink',
  amber: 'border-tint-amber bg-bg hover:bg-tint-amber'
}

/** Wired socket of each tone (hover shows it can be cut). */
export const TONE_SOCKET_FILLED: Record<GraphPortTone, string> = {
  default: 'border-ink bg-ink hover:border-alert hover:bg-alert',
  accent: 'border-accent bg-accent hover:border-alert hover:bg-alert',
  ok: 'border-ok bg-ok hover:border-alert hover:bg-alert',
  alert: 'border-alert bg-alert hover:brightness-125',
  cyan: 'border-tint-cyan bg-tint-cyan hover:border-alert hover:bg-alert',
  sky: 'border-tint-sky bg-tint-sky hover:border-alert hover:bg-alert',
  purple: 'border-tint-purple bg-tint-purple hover:border-alert hover:bg-alert',
  orange: 'border-tint-orange bg-tint-orange hover:border-alert hover:bg-alert',
  teal: 'border-tint-teal bg-tint-teal hover:border-alert hover:bg-alert',
  pink: 'border-tint-red-ink bg-tint-red-ink hover:border-alert hover:bg-alert',
  amber: 'border-tint-amber bg-tint-amber hover:border-alert hover:bg-alert'
}
