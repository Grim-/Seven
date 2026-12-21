import { useState, type MouseEvent } from 'react'
import { ArrowLeftRight, ArrowUp, Columns3, Plus, Trash2 } from 'lucide-react'
import { MAX_STOPS, type GradientStop } from '@shared/gradient'
import { cn } from '../../lib/cn'
import { colourAt, joinColour, splitColour } from '../../lib/gradients'
import { Button } from './Button'
import { HexColor } from './HexColor'
import { ScrubNumber } from './ScrubNumber'
import { openMenu, type MenuItem } from './ContextMenu'
import { GradientBar } from './GradientBar'

/** A change to one stop: position 0–100, colour (`#rrggbb` or a palette colour's id), opacity 0–1. */
export interface GradientStopPatch {
  at?: number
  colour?: string
  alpha?: number
}

/** How a gradient's own stops are read and written; `write(null, …)` makes a new stop from a whole patch. */
export interface GradientStopCodec<S> {
  at(stop: S): number
  colour(stop: S): string
  alpha(stop: S): number
  write(stop: S | null, patch: GradientStopPatch): S
}

/** Colours a stop can follow by name (theme colours), and the hex each one shows as now. */
export interface GradientPalette {
  colours: readonly { id: string; label: string; dot: string }[]
  hexOf(colour: string): string
}

/** `GradientStop`: the colour as `#rrggbb[aa]`, opacity in its last two digits. */
const HEX_STOPS: GradientStopCodec<GradientStop> = {
  at: (s) => s.at,
  colour: (s) => splitColour(s.color).hex,
  alpha: (s) => splitColour(s.color).alpha,
  write(s, p) {
    const was = s ? splitColour(s.color) : { hex: '#000000', alpha: 1 }
    return { color: joinColour(p.colour ?? was.hex, p.alpha ?? was.alpha), at: p.at ?? s?.at ?? 0 }
  }
}

/** Stops as `GradientStop`s to draw (`stopsFill`): named colours shown as the palette has them now. */
export function stopsView<S>(stops: readonly S[], codec: GradientStopCodec<S>, palette?: GradientPalette): GradientStop[] {
  const hexOf = (colour: string) => (palette && !colour.startsWith('#') ? palette.hexOf(colour) : colour)
  return stops.map((s) => ({ color: joinColour(hexOf(codec.colour(s)), codec.alpha(s)), at: codec.at(s) }))
}

export function GradientField<S = GradientStop>({
  stops,
  onChange,
  newColour,
  angle,
  onAngle,
  max = MAX_STOPS,
  codec,
  palette
}: {
  stops: S[]
  onChange: (stops: S[]) => void
  newColour: string
  angle?: number
  onAngle?: (angle: number) => void
  max?: number
  /** How `stops` are read and written; `GradientStop` when left out. */
  codec?: GradientStopCodec<S>
  /** Named colours offered beside the colour picker. */
  palette?: GradientPalette
}) {
  const c = (codec ?? HEX_STOPS) as GradientStopCodec<S>
  const hexOf = (colour: string) => (palette && !colour.startsWith('#') ? palette.hexOf(colour) : colour)
  const view = stopsView(stops, c, palette)
  const [selected, setSelected] = useState(0)
  const at = Math.max(0, Math.min(selected, stops.length - 1))
  const current = stops[at]
  const full = stops.length >= max

  const update = (i: number, patch: GradientStopPatch) => onChange(stops.map((s, j) => (j === i ? c.write(s, patch) : s)))
  const addAt = (pos: number) => {
    if (full) return
    const fresh = (p: number, colour: string) => {
      const { hex, alpha } = splitColour(colour)
      return c.write(null, { at: p, colour: hex, alpha })
    }
    const next = stops.length ? [...stops, fresh(pos, colourAt(view, pos))] : [fresh(0, newColour), fresh(100, `${newColour.slice(0, 7)}00`)]
    onChange(next)
    setSelected(stops.length)
  }
  const addAfter = (i: number) => {
    const sorted = [...view].sort((a, b) => a.at - b.at)
    const here = view[i]
    const later = sorted.find((s) => s.at > (here?.at ?? 0))
    addAt(here ? Math.round(later ? (here.at + later.at) / 2 : Math.max(0, here.at - 10)) : 0)
  }
  const remove = (i: number) => {
    onChange(stops.filter((_, j) => j !== i))
    setSelected(Math.max(0, i - 1))
  }
  const reverse = () => onChange(stops.map((s) => c.write(s, { at: 100 - c.at(s) })))
  const evenOut = () => {
    const rank = stops.map((_, i) => i).sort((a, b) => c.at(stops[a]) - c.at(stops[b]))
    const last = Math.max(1, stops.length - 1)
    onChange(stops.map((s, i) => c.write(s, { at: Math.round((rank.indexOf(i) / last) * 100) })))
  }

  const stopActions = (i: number): MenuItem[] => [
    { label: 'Add colour', icon: <Plus />, disabled: full, onSelect: () => addAfter(i) },
    { label: 'Reverse', icon: <ArrowLeftRight />, disabled: stops.length < 2, onSelect: reverse },
    { label: 'Even out', icon: <Columns3 />, disabled: stops.length < 3, onSelect: evenOut },
    { label: 'Remove', icon: <Trash2 />, danger: true, disabled: !stops.length, onSelect: () => remove(i) }
  ]
  const barActions = (pos: number): MenuItem[] => [{ label: 'Add colour here', icon: <Plus />, disabled: full, onSelect: () => addAt(pos) }, ...stopActions(at).slice(1, 3)]
  const colour = current === undefined ? '' : c.colour(current)

  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <GradientBar
        stops={view}
        selected={at}
        onSelect={setSelected}
        onMove={(i, pos) => update(i, { at: pos })}
        onAdd={addAt}
        onRemove={remove}
        onStopMenu={(e: MouseEvent, i) => openMenu(e, `Colour ${i + 1}`, stopActions(i))}
        onBarMenu={(e: MouseEvent, pos) => openMenu(e, 'Gradient', barActions(pos))}
      />
      <div className="flex flex-wrap items-center gap-1.5">
        {current !== undefined && (
          <>
            <HexColor value={hexOf(colour)} onChange={(h) => update(at, { colour: h })} />
            {palette && (
              <span className="flex items-center gap-1" title="Follow a theme colour">
                {palette.colours.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    title={p.label}
                    onClick={() => update(at, { colour: p.id })}
                    className={cn('h-5 w-5 cursor-pointer border', p.dot, colour === p.id ? 'border-ink ring-1 ring-accent' : 'border-line/60')}
                  />
                ))}
              </span>
            )}
            <ScrubNumber
              label="α"
              unit="%"
              value={Math.round(c.alpha(current) * 100)}
              min={0}
              max={100}
              onChange={(p) => update(at, { alpha: p / 100 })}
              className="w-20"
            />
            <ScrubNumber label="At" unit="%" value={Math.round(view[at].at)} min={0} max={100} onChange={(pos) => update(at, { at: pos })} className="w-20" />
          </>
        )}
        {onAngle && angle !== undefined && (
          <span className="flex items-center gap-1">
            <ScrubNumber label="∠" unit="°" value={angle} min={0} max={359} onChange={onAngle} className="w-20" />
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center border border-line/50 text-accent [&>svg]:h-3.5 [&>svg]:w-3.5"
              style={{ transform: `rotate(${angle}deg)` }}
            >
              <ArrowUp />
            </span>
          </span>
        )}
        <span className="ml-auto flex items-center gap-0.5">
          {stopActions(at).map((a) => (
            <Button
              key={a.label}
              size="sm"
              variant="ghost"
              icon={a.icon}
              title={a.label}
              disabled={a.disabled}
              onClick={() => a.onSelect?.()}
            />
          ))}
        </span>
      </div>
    </div>
  )
}
