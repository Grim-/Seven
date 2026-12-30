import type { ComponentType, MouseEvent, ReactNode } from 'react'
import type { MenuItem } from '../../ui'
import type { ScreenSlate, SlateBody } from '../../../store/screenSlates'

export interface SlateBodyProps {
  slate: ScreenSlate
}

export interface SlateSettingsProps extends SlateBodyProps {
  onClose: () => void
}

export interface SlateBodyUi {
  /** The short code in the slate's header. */
  tag: string
  icon: ReactNode
  Body: ComponentType<SlateBodyProps>
  /** What the slate shows at a glance, filling its card in the launcher; its icon stands in without one. */
  Picture?: ComponentType<SlateBodyProps>
  /** Edits what the slate shows; a kind that has it gets Settings in the slate's menu. */
  Settings?: ComponentType<SlateSettingsProps>
  /** Opens this kind's own right-click menu, with the slate's items passed through as extras. */
  onMenu?: (e: MouseEvent, slate: ScreenSlate, extra: MenuItem[]) => void
}

const uis = new Map<string, SlateBodyUi>()

export function registerSlateBody(kind: string, ui: SlateBodyUi): void {
  uis.set(kind, ui)
}

export function slateBodyUi(body: SlateBody): SlateBodyUi | undefined {
  return uis.get(body.kind)
}
