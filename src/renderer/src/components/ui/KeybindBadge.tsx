import { KEYBIND_DEFS, useKeybindLabel } from '../../store/keybinds'
import { cn } from '../../lib/cn'

const DEF_BY_ID = new Map(KEYBIND_DEFS.map((d) => [d.id, d]))

function splitKeys(display: string): string[] {
  if (!display || display === 'Unbound') return []
  return display.split('+').filter(Boolean)
}

export interface KeybindBadgeProps {
  /** Keybind ID from `KEYBIND_DEFS` (e.g. `'app.search'`, `'chat.cycleMode'`). */
  id: string
  /** Optional fallback display if `id` is not registered in `KEYBIND_DEFS`. */
  fallback?: string
  /** Also render the keybind's human label beside the keycaps. */
  showLabel?: boolean
  className?: string
}

/**
 * Renders a live, reactive keycap badge for a registered Seven keybind ID.
 * Updates automatically whenever the user rebinds or clears shortcuts in Settings.
 */
export function KeybindBadge({ id, fallback, showLabel = false, className }: KeybindBadgeProps) {
  const def = DEF_BY_ID.get(id)
  const liveDisplay = useKeybindLabel(id)
  const display = def ? liveDisplay : (fallback ?? liveDisplay)
  const keys = splitKeys(display)
  const title = def ? `${def.label} — ${def.hint}` : id

  return (
    <span title={title} className={cn('not-prose inline-flex items-center gap-1 align-baseline', className)}>
      {showLabel && def && <span className="font-ui text-[11.5px] text-dim">{def.label}</span>}
      {keys.length === 0 ? (
        <span className="border border-dashed border-line/60 px-1.5 py-0.5 font-mono text-[10.5px] text-faint">
          Unbound
        </span>
      ) : (
        <span className="inline-flex items-center gap-0.5">
          {keys.map((part, idx) => (
            <span key={`${part}-${idx}`} className="inline-flex items-center gap-0.5">
              {idx > 0 && <span className="font-mono text-[10px] text-faint">+</span>}
              <kbd className="inline-flex min-w-[1.35rem] items-center justify-center border border-line/65 border-b-line-strong tone-well-80 px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none text-ink">
                {part}
              </kbd>
            </span>
          ))}
        </span>
      )}
    </span>
  )
}
