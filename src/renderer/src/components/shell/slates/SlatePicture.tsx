import { Layers } from 'lucide-react'
import type { ScreenSlate } from '../../../store/screenSlates'
import { slateBodyUi } from './registry'

/** A slate at a glance, filling whatever holds it: its kind's picture, or its icon. */
export function SlatePicture({ slate }: { slate: ScreenSlate }) {
  const ui = slateBodyUi(slate.body)
  if (ui?.Picture) return <ui.Picture slate={slate} />
  return <span className="flex h-full w-full items-center justify-center bg-accent/[0.06] text-accent [&>svg]:h-5 [&>svg]:w-5">{ui?.icon ?? <Layers />}</span>
}
