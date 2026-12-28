import { Cpu, Film, Sparkles } from 'lucide-react'
import { BOARD_KINDS, type BoardKind } from '@shared/boards/boardIdentity'
import { cn } from '../../lib/cn'

export interface BoardToneStyle {
  badge: string
  rail: string
  topBar: string
  text: string
  border: string
  dot: string
  activeCard: string
  role: string
}

const TONE_STYLES: Record<BoardKind, BoardToneStyle> = {
  storyboard: {
    badge: 'border-accent/45 bg-accent/12 text-accent',
    rail: 'border-l-accent',
    topBar: 'border-b-accent/45 border-l-2 border-l-accent',
    text: 'text-accent',
    border: 'border-accent/55',
    dot: 'bg-accent',
    activeCard: 'border-accent bg-accent/15 text-ink',
    role: 'Narrative & Scenes'
  },
  logic: {
    badge: 'border-tint-blue/45 bg-tint-blue/12 text-tint-blue',
    rail: 'border-l-tint-blue',
    topBar: 'border-b-tint-blue/55 border-l-2 border-l-tint-blue',
    text: 'text-tint-blue',
    border: 'border-tint-blue/55',
    dot: 'bg-tint-blue',
    activeCard: 'border-tint-blue bg-tint-blue/15 text-ink',
    role: 'Mechanics & Rules'
  },
  vfx: {
    badge: 'border-tint-purple/45 bg-tint-purple/12 text-tint-purple',
    rail: 'border-l-tint-purple',
    topBar: 'border-b-tint-purple/55 border-l-2 border-l-tint-purple',
    text: 'text-tint-purple',
    border: 'border-tint-purple/55',
    dot: 'bg-tint-purple',
    activeCard: 'border-tint-purple bg-tint-purple/15 text-ink',
    role: 'Visual Effects'
  }
}

const ICONS: Record<BoardKind, typeof Film> = {
  storyboard: Film,
  logic: Cpu,
  vfx: Sparkles
}

export function boardToneStyle(kind: BoardKind): BoardToneStyle {
  return TONE_STYLES[kind]
}

export function BoardIcon({ kind, className }: { kind: BoardKind; className?: string }) {
  const Icon = ICONS[kind]
  return <Icon className={cn('h-3 w-3 shrink-0', TONE_STYLES[kind].text, className)} />
}

export function BoardBadge({
  kind,
  short = false,
  className
}: {
  kind: BoardKind
  short?: boolean
  className?: string
}) {
  const meta = BOARD_KINDS[kind]
  const style = TONE_STYLES[kind]
  const Icon = ICONS[kind]
  return (
    <span
      title={meta.purpose}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 font-label text-[9px] font-bold caps-8',
        style.badge,
        className
      )}
    >
      <Icon className="h-2.5 w-2.5 shrink-0" />
      <span>{short ? meta.short : meta.label}</span>
    </span>
  )
}
