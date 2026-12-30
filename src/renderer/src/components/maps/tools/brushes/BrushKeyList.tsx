import type { ReactNode } from 'react'
import { KeybindBadge } from '../../../ui'
import { PictureHeading } from '../../../canvasEditor/PictureGrid'
import { toolKeybindId, type CanvasTool } from '../../../canvasEditor/toolRegistry'
import type { MapBrush } from './MapBrush'
import { BRUSH_PALETTE_KEY } from './brushKeys'

function KeyRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-1.5">
      <span title={label} className="min-w-0 truncate font-ui text-[11px] text-dim">
        {label}
      </span>
      <span className="flex shrink-0 items-center gap-0.5">{children}</span>
    </div>
  )
}

/** Every key and mouse action of a brush tool, as bound now: its own keys three to a line, then what the mouse does two to a line. */
export function BrushKeyList<Ctx, Opts extends object>({ tool, brush }: { tool: CanvasTool<Ctx, Opts>; brush: MapBrush<Ctx, Opts> }) {
  return (
    <section>
      <PictureHeading>Keys</PictureHeading>
      <div className="grid grid-cols-3 gap-x-4 gap-y-0.5 px-2.5 pt-1.5">
        {tool.keys.map((k) => (
          <KeyRow key={k.id} label={k.label}>
            <KeybindBadge id={toolKeybindId(tool.id, k.id)} />
          </KeyRow>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 px-2.5 pb-1.5 pt-1">
        {brush.adjusts().map((a) => (
          <KeyRow key={a.keybind} label={a.label}>
            <KeybindBadge id={a.keybind} />
            <KeybindBadge id="Wheel" fallback="Wheel" />
          </KeyRow>
        ))}
        {brush.gestures().map((g) => (
          <KeyRow key={g.keys} label={g.label}>
            <KeybindBadge id={g.keys} fallback={g.keys} />
          </KeyRow>
        ))}
        <KeyRow label="Palette here">
          <KeybindBadge id={BRUSH_PALETTE_KEY} />
        </KeyRow>
      </div>
    </section>
  )
}
