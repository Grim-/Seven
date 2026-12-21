import { colorStopsOf } from '@shared/graphTypes'
import type { VfxColorStop } from '@shared/vfx'
import { stopsFill } from '../../../../lib/gradients'
import { registerPortEditor, shownValue, type PortEditorProps } from '../../../nodeGraph/portEditors'
import { Popover, stopsView } from '../../../ui'
import { CHECKER } from '../../../ui/GradientBar'
import { VFX_COLOR_STOPS, VfxColorStopsField, useVfxGradientPalette } from '../../VfxColorField'

/** A Gradient port: its colours drawn small; click to edit them in a `GradientField`. */
function GradientEditor({ spec, value, onChange }: PortEditorProps) {
  const palette = useVfxGradientPalette()
  const shown = shownValue(spec)
  const stops = (colorStopsOf(value) ?? (shown?.kind === 'gradient' ? shown.stops : [])) as VfxColorStop[]
  return (
    <Popover
      align="start"
      side="bottom"
      className="w-[320px] p-2"
      title={spec.label}
      trigger={
        <span title={spec.hint} className={`block h-5 w-24 cursor-pointer border border-line/55 hover:border-accent ${CHECKER}`}>
          <span className="block h-full w-full" style={{ background: stopsFill(stopsView(stops, VFX_COLOR_STOPS, palette), 90) }} />
        </span>
      }
    >
      <VfxColorStopsField fallbackColor="accent" stops={stops} onChange={onChange} />
    </Popover>
  )
}

registerPortEditor({ id: 'gradient', component: GradientEditor })
