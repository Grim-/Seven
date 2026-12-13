import { useMemo, useState, type ComponentType } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Circle,
  Columns2,
  Eye,
  Play,
  Scissors,
  Sparkles,
  Sun,
  X,
  Zap,
  ZoomIn,
  ZoomOut
} from 'lucide-react'
import { cn } from '../../../lib/cn'
import {
  DEFAULT_ENTER_FX,
  DEFAULT_EXIT_FX,
  fxDuration,
  stageFx,
  stageFxDefs,
  type StageFxDef,
  type StageFxGroup
} from '../../play/storyboard/fx/registry'
import '../../play/storyboard/fx/all'
import { Slider } from '../../ui'

const GROUP_LABELS: readonly { id: StageFxGroup; label: string }[] = [
  { id: 'fade', label: 'Fades & Flashes' },
  { id: 'camera', label: 'Camera Moves' },
  { id: 'wipe', label: 'Wipes & Curtains' }
]

const FX_ICONS = new Map<string, ComponentType<{ className?: string }>>([
  ['none', Scissors],
  ['fade', Eye],
  ['dissolve', Sparkles],
  ['fade_black', Circle],
  ['fade_white', Sun],
  ['flash', Zap],
  ['curtain_red', Columns2],
  ['slide_left', ArrowLeft],
  ['slide_right', ArrowRight],
  ['rise', ArrowUp],
  ['push_in', ZoomIn],
  ['pull_back', ZoomOut],
  ['iris', Circle],
  ['wipe_right', ArrowRight],
  ['wipe_left', ArrowLeft],
  ['wipe_up', ArrowUp],
  ['page_turn', BookOpen]
])

const TIMING_PRESETS: readonly { label: string; ms: number }[] = [
  { label: 'Instant', ms: 0 },
  { label: 'Fast', ms: 200 },
  { label: 'Medium', ms: 450 },
  { label: 'Slow', ms: 850 }
]

/**
 * Tactile Visual Transition Picker reading directly from `stageFxDefs()` registry.
 * Zero dropdowns — compact Enter | Exit toggle, clickable grouped visual tiles,
 * timing preset chips + slider, and a live Preview Replay button.
 */
export function VisualTransitionPicker({
  enterFx,
  enterMs,
  exitFx,
  exitMs,
  onChange,
  onReplay
}: {
  enterFx?: string
  enterMs?: number
  exitFx?: string
  exitMs?: number
  onChange: (patch: { enterFx?: string; enterMs?: number; exitFx?: string; exitMs?: number }) => void
  onReplay?: (side: 'in' | 'out', fxId: string, ms: number) => void
}) {
  const [side, setSide] = useState<'in' | 'out'>('in')
  const defs = stageFxDefs()

  const grouped = useMemo(() => {
    const map = new Map<StageFxGroup, StageFxDef[]>()
    for (const g of GROUP_LABELS) map.set(g.id, [])
    for (const def of defs) {
      const g = def.group ?? 'fade'
      map.get(g)?.push(def)
    }
    return map
  }, [defs])

  const activeEnterId = enterFx || DEFAULT_ENTER_FX
  const activeExitId = exitFx || DEFAULT_EXIT_FX
  const enterDef = stageFx(activeEnterId)
  const exitDef = stageFx(activeExitId)
  const activeEnterMs = fxDuration(enterMs, enterDef)
  const activeExitMs = fxDuration(exitMs, exitDef)

  const currentId = side === 'in' ? activeEnterId : activeExitId
  const currentDef = side === 'in' ? enterDef : exitDef
  const currentMs = side === 'in' ? activeEnterMs : activeExitMs

  const pickFx = (def: StageFxDef) => {
    const nextMs = def.defaultMs
    if (side === 'in') {
      onChange({ enterFx: def.id, enterMs: nextMs })
    } else {
      onChange({ exitFx: def.id, exitMs: nextMs })
    }
    onReplay?.(side, def.id, nextMs)
  }

  const setMs = (ms: number) => {
    const clamped = Math.max(0, Math.min(4000, Math.round(ms)))
    if (side === 'in') onChange({ enterMs: clamped })
    else onChange({ exitMs: clamped })
  }

  return (
    <div className="flex flex-col gap-2.5">
      {/* Enter / Exit Segmented Switch + Active Summary + Live Replay */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex border border-line/55">
          <button
            type="button"
            onClick={() => setSide('in')}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1 font-ui text-[11px] font-semibold cursor-pointer',
              side === 'in' ? 'bg-accent text-on-accent' : 'tone-panel-80 text-dim hover:text-ink'
            )}
          >
            <span>Enter</span>
            <span className={cn('font-data text-[10px]', side === 'in' ? 'opacity-90' : 'text-accent')}>
              {enterDef?.label ?? 'Cut'} {activeEnterMs > 0 ? `${activeEnterMs}ms` : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSide('out')}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1 font-ui text-[11px] font-semibold cursor-pointer',
              side === 'out' ? 'bg-accent text-on-accent' : 'tone-panel-80 text-dim hover:text-ink'
            )}
          >
            <span>Exit</span>
            <span className={cn('font-data text-[10px]', side === 'out' ? 'opacity-90' : 'text-accent')}>
              {exitDef?.label ?? 'Cut'} {activeExitMs > 0 ? `${activeExitMs}ms` : ''}
            </span>
          </button>
        </div>

        {(side === 'in' ? enterFx || enterMs !== undefined : exitFx || exitMs !== undefined) && (
          <button
            type="button"
            title={side === 'in' ? 'Clear this node’s enter transition back to the default' : 'Clear this node’s exit transition back to the default'}
            onClick={() => onChange(side === 'in' ? { enterFx: undefined, enterMs: undefined } : { exitFx: undefined, exitMs: undefined })}
            className="inline-flex items-center gap-1 border border-line/55 px-2 py-1 font-ui text-[10.5px] font-semibold text-dim hover:border-alert hover:text-alert cursor-pointer"
          >
            <X className="h-2.5 w-2.5" />
            Clear
          </button>
        )}
        {onReplay && currentId !== 'none' && (
          <button
            type="button"
            onClick={() => onReplay(side, currentId, currentMs || (currentDef?.defaultMs ?? 350))}
            className="inline-flex items-center gap-1 border border-accent/60 bg-accent/12 px-2 py-1 font-ui text-[10.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
          >
            <Play className="h-2.5 w-2.5 fill-current" />
            Replay
          </button>
        )}
      </div>

      {/* Grouped Visual Transition Tile Grid */}
      <div className="flex flex-col gap-2">
        {GROUP_LABELS.map((group) => {
          const items = grouped.get(group.id) ?? []
          if (!items.length) return null
          return (
            <div key={group.id} className="flex flex-col gap-1">
              <span className="font-label text-[9px] font-bold caps-10 text-faint">{group.label}</span>
              <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 md:grid-cols-4">
                {items.map((def) => {
                  const active = currentId === def.id
                  const Icon = FX_ICONS.get(def.id) ?? Sparkles
                  return (
                    <button
                      key={def.id}
                      type="button"
                      title={def.description}
                      onClick={() => pickFx(def)}
                      className={cn(
                        'inline-flex items-center gap-1.5 border px-2 py-1.5 text-left font-ui text-[11px] font-semibold transition-colors cursor-pointer',
                        active
                          ? 'border-accent bg-accent/15 text-ink'
                          : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
                      )}
                    >
                      <Icon className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-accent' : 'text-dim')} />
                      <span className="truncate">{def.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      {/* Duration Presets + Fine Slider */}
      {currentId !== 'none' && (
        <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-ui text-[10.5px] text-dim">
              {side === 'in' ? 'Enter duration' : 'Exit duration'}
            </span>
            <div className="inline-flex items-center gap-1">
              {TIMING_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setMs(p.ms)}
                  className={cn(
                    'border px-1.5 py-0.5 font-ui text-[10px] font-semibold cursor-pointer',
                    currentMs === p.ms
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line/45 text-dim hover:text-ink'
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Slider value={currentMs} onChange={setMs} min={0} max={2000} step={20} />
            <span className="w-12 text-right font-data text-[10.5px] text-ink shrink-0">{currentMs}ms</span>
          </div>
        </div>
      )}
    </div>
  )
}
