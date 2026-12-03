import { useEffect, useState } from 'react'
import type { ModelConfig, ParamDef } from '@shared/types'
import { applyModelArgs, modelArgsText } from '@shared/modelArgs'
import { Input, SettingRow } from '../../ui'

export function ArgsBox({ config, params, onChange }: { config: ModelConfig; params: ParamDef[]; onChange: (c: ModelConfig) => void }) {
  const current = modelArgsText(config, params)
  const [text, setText] = useState(current)
  const [editing, setEditing] = useState(false)
  const [unknown, setUnknown] = useState<string[]>([])
  useEffect(() => {
    if (!editing) setText(current)
  }, [current, editing])
  const apply = () => {
    setEditing(false)
    const result = applyModelArgs(config, text, params)
    setUnknown(result.unknown)
    onChange(result.config)
  }
  return (
    <SettingRow wide label="llama.cpp options" hint="All non-default flags as a single llama-server command line, e.g. -ngl 99 -c 16384 -fa on -ctk q8_0 --spec-type draft-mtp. Paste flags from any model card or PR and press Enter: recognised flags update the fields above, and any unrecognised/experimental flags are kept verbatim in Extra flags.">
      <div className="flex w-full flex-col gap-1">
        <Input
          value={text}
          onFocus={() => setEditing(true)}
          onChange={(e) => setText(e.target.value)}
          onBlur={apply}
          onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
          placeholder="-ngl 99 -c 16384 -fa on -ctk q8_0 --spec-type draft-mtp"
          spellCheck={false}
          className="h-8 font-mono text-[12px]"
        />
        {unknown.length > 0 && (
          <span className="font-ui text-[11px] text-accent">
            Saved verbatim in Extra flags (passed straight to llama-server): {unknown.join('  ')}
          </span>
        )}
      </div>
    </SettingRow>
  )
}

