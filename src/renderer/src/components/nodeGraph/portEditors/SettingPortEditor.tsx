import type { ParamSpec } from '@shared/game/core/params'
import { EffectTokenButton } from '../../game/effects/EffectTokenButton'
import type { PortEditorProps } from './registry'

/** An input set in a game param's own editor: the button and popover the effect builder shows that param with. */
export function SettingPortEditor({ spec, setting, value, onChange }: PortEditorProps & { setting: ParamSpec }) {
  return <EffectTokenButton name={spec.id} spec={setting} value={value ?? setting.default} onChange={onChange} />
}
