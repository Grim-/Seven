import { useEffect, useState } from 'react'
import { RotateCcw, X } from 'lucide-react'
import { Button } from './Button'
import { SettingRow } from './SettingRow'
import { keybindDef, keybindFromEvent, keybindsIn, specEquals, useKeybinds, type KeybindSpec } from '../../store/keybinds'

function KeyCap({ children, dimmed = false }: { children: string; dimmed?: boolean }) {
  return (
    <kbd
      className={
        dimmed
          ? 'inline-flex min-w-7 items-center justify-center border border-dashed border-line px-2 py-0.5 font-ui text-[11px] text-dim'
          : 'inline-flex min-w-7 items-center justify-center border border-line tone-well-70 px-2 py-0.5 font-ui text-[11.5px] font-semibold text-accent shadow-[0_1px_0_color-mix(in_srgb,var(--color-ink)_6%,transparent)]'
      }
    >
      {children}
    </kbd>
  )
}

/** A key spec as keycaps (Ctrl + K), or Unbound. */
export function KeySpecCaps({ spec }: { spec: KeybindSpec }) {
  if (!spec.code) return <KeyCap dimmed>Unbound</KeyCap>
  return (
    <span className="inline-flex items-center gap-1">
      {spec.display.split('+').map((part, idx) => (
        <span key={`${spec.display}:${idx}`} className="inline-flex items-center gap-1">
          {idx > 0 && <span className="font-ui text-[10px] text-dim">+</span>}
          <KeyCap>{part}</KeyCap>
        </span>
      ))}
    </span>
  )
}

/** Every keybind of a registered group as rows: its keys, Change (press the new key, Esc cancels), Clear and Reset. */
export function KeybindRows({ group }: { group: string }) {
  const bindings = useKeybinds((s) => s.bindings)
  const setBinding = useKeybinds((s) => s.setBinding)
  const clearBinding = useKeybinds((s) => s.clearBinding)
  const resetBinding = useKeybinds((s) => s.resetBinding)
  const [recording, setRecording] = useState<string | null>(null)

  useEffect(() => {
    if (!recording) return
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      const parsed = keybindFromEvent(e, keybindDef(recording)?.held)
      if (parsed === 'cancel') return setRecording(null)
      if (!parsed) return
      setBinding(recording, parsed)
      setRecording(null)
    }
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  }, [recording, setBinding])

  return (
    <>
      {keybindsIn(group).map((def) => {
        const current = bindings[def.id] ?? def.defaultSpec
        const modified = !specEquals(current, def.defaultSpec)
        return (
          <SettingRow key={def.id} label={def.label} hint={def.hint}>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {recording === def.id ? (
                <>
                  <span className="border border-accent bg-accent/15 px-3 py-1 font-ui text-[11.5px] font-bold text-accent animate-pulse">Press keys… (Esc cancels)</span>
                  <Button size="sm" variant="ghost" onClick={() => setRecording(null)}>
                    Cancel
                  </Button>
                </>
              ) : (
                <>
                  <KeySpecCaps spec={current} />
                  <Button size="sm" variant="secondary" onClick={() => setRecording(def.id)}>
                    Change
                  </Button>
                  {current.code && <Button size="sm" variant="ghost" title="Clear shortcut" icon={<X />} onClick={() => clearBinding(def.id)} />}
                  {modified && <Button size="sm" variant="ghost" title={`Reset to ${def.defaultSpec.display}`} icon={<RotateCcw />} onClick={() => resetBinding(def.id)} />}
                </>
              )}
            </div>
          </SettingRow>
        )
      })}
    </>
  )
}
