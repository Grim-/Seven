import type { VfxColorValue } from '@shared/vfx'
import { readVfxThemePalette, vfxColorToHex } from '../../../../vfx/themePalette'
import { registerPortEditor, shownValue, type PortEditorProps } from '../../../nodeGraph/portEditors'
import { Popover } from '../../../ui'
import { VfxColorField } from '../../VfxColorField'

/** A VFX Color port: its swatch; click for any colour or a theme colour. */
function VfxColorEditor({ spec, value, onChange }: PortEditorProps) {
  const shown = shownValue(spec)
  const color = (typeof value === 'string' && value ? value : shown?.kind === 'vfxColor' ? shown.color : 'accent') as VfxColorValue
  return (
    <Popover
      align="start"
      side="bottom"
      className="w-[300px] p-2"
      title={spec.label}
      trigger={<span title={spec.hint} className="block h-5 w-10 cursor-pointer border border-line/55 hover:border-accent" style={{ background: vfxColorToHex(color, readVfxThemePalette()) }} />}
    >
      <VfxColorField inline value={color} onChange={onChange} />
    </Popover>
  )
}

registerPortEditor({ id: 'vfxColor', component: VfxColorEditor })
