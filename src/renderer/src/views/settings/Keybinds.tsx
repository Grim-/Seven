import { RotateCcw } from 'lucide-react'
import { Button, KeybindRows, SettingCard, SettingRow } from '../../components/ui'
import { keybindGroups, useKeybinds } from '../../store/keybinds'

/** Settings → Keybinds: every registered keybind group, each key rebindable. */
export function Keybinds() {
  const resetAll = useKeybinds((s) => s.resetAll)
  return (
    <>
      {keybindGroups().map(({ id, title }) => (
        <SettingCard key={id} title={title}>
          <KeybindRows group={id} />
        </SettingCard>
      ))}
      <SettingCard title="Reset">
        <SettingRow label="Reset all keybinds" hint="Restore every keybind to its default.">
          <Button size="sm" variant="ghost" icon={<RotateCcw />} onClick={resetAll}>
            Reset all defaults
          </Button>
        </SettingRow>
      </SettingCard>
    </>
  )
}
