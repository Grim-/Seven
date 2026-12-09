import { Eraser, Layers, Stamp } from 'lucide-react'
import type { ReactNode } from 'react'

/**
 * Spreading a line's dialogue look (box style, reveal and auto-advance) across its beat or scene, or clearing those
 * overrides. A line's dramatic pause and cut-in stay its own.
 */
export type DialogueLookAction = 'line_to_beat' | 'line_to_scene' | 'clear_beat' | 'clear_scene'

const ACTIONS: readonly { id: DialogueLookAction; label: string; tip: string; scope: 'line' | 'scene' | 'both'; icon: ReactNode }[] = [
  {
    id: 'line_to_beat',
    label: 'Use on Beat',
    tip: "Give every line in this beat this line's box style, reveal and auto-advance",
    scope: 'line',
    icon: <Layers className="h-3 w-3" />
  },
  {
    id: 'line_to_scene',
    label: 'Make Scene Default',
    tip: "Make this line's box style and reveal the scene default (this line then follows it)",
    scope: 'line',
    icon: <Stamp className="h-3 w-3" />
  },
  {
    id: 'clear_beat',
    label: 'Clear Beat Overrides',
    tip: 'Remove per-line box style, reveal and auto-advance from every line in this beat',
    scope: 'line',
    icon: <Eraser className="h-3 w-3" />
  },
  {
    id: 'clear_scene',
    label: 'Clear All Line Overrides',
    tip: 'Remove per-line box style, reveal and auto-advance from every line, so the scene default applies everywhere',
    scope: 'both',
    icon: <Eraser className="h-3 w-3" />
  }
]

export function DialogueLookActions({ scope, onAction }: { scope: 'line' | 'scene'; onAction: (action: DialogueLookAction) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {ACTIONS.filter((a) => a.scope === 'both' || a.scope === scope).map((a) => (
        <button
          key={a.id}
          type="button"
          title={a.tip}
          onClick={() => onAction(a.id)}
          className="inline-flex h-6 items-center gap-1 border border-line/45 tone-well-60 px-2 font-ui text-[10px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
        >
          {a.icon}
          {a.label}
        </button>
      ))}
    </div>
  )
}
