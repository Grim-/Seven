import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { BrowsePick, DraftInput, ScrubNumber, Toggle } from '../ui'
import type { GraphPort } from './types'

export interface ParamSettingSpec {
  id: string
  label: string
  hint?: string
  section: string
  common?: boolean
  port: GraphPort
}

/**
 * Converts declarative `ExtensionParamField` settings (`choice`, `boolean`, `number`, `text`)
 * that are not already represented as wireable `MapInputSpec` ports into compact inline on-node
 * setting rows (`wireable: false`), shared identically across `useGraphDocEditor` and `StoryboardGraphEditor`.
 */
export function buildParamSettingSpecs(
  fields: readonly ExtensionParamField[],
  values: Readonly<Record<string, unknown>>,
  existingPortIds: ReadonlySet<string>,
  onPatch: (patch: Record<string, unknown>) => void
): ParamSettingSpec[] {
  const out: ParamSettingSpec[] = []
  for (const field of fields) {
    if (existingPortIds.has(field.id)) continue
    // Rich multi-line / complex editors stay in the full-width Inspector slate; compact tunables appear right on the node tabs.
    if (field.kind === 'choice' && !field.control) {
      const current = typeof values[field.id] === 'string' ? (values[field.id] as string) : field.default
      const options = field.options.map((o) => ({ value: o.value, label: o.label, group: field.label, ...(o.hint ? { note: o.hint } : {}) }))
      out.push({
        id: field.id,
        label: field.label,
        hint: field.hint,
        section: field.group ?? 'Options',
        port: {
          id: `param:${field.id}`,
          label: field.label,
          hint: field.hint,
          wireable: false,
          preset: true,
          editor: (
            <div className="w-36">
              <BrowsePick
                value={current}
                options={options}
                placeholder={field.label}
                searchable={options.length > 6}
                onChange={(next) => onPatch({ [field.id]: next ?? field.default })}
              />
            </div>
          )
        }
      })
    } else if (field.kind === 'boolean') {
      const checked = typeof values[field.id] === 'boolean' ? (values[field.id] as boolean) : field.default
      out.push({
        id: field.id,
        label: field.label,
        hint: field.hint,
        section: field.group ?? 'Options',
        port: {
          id: `param:${field.id}`,
          label: field.label,
          hint: field.hint,
          wireable: false,
          preset: true,
          editor: <Toggle checked={checked} onChange={(next) => onPatch({ [field.id]: next })} />
        }
      })
    } else if (field.kind === 'number') {
      const shown = typeof values[field.id] === 'number' && Number.isFinite(values[field.id]) ? (values[field.id] as number) : field.default
      out.push({
        id: field.id,
        label: field.label,
        hint: field.hint,
        section: field.group ?? 'Options',
        port: {
          id: `param:${field.id}`,
          label: field.label,
          hint: field.hint,
          wireable: false,
          preset: true,
          editor: (
            <ScrubNumber
              min={field.min}
              max={field.max}
              step={field.step}
              commitOnRelease
              value={shown}
              defaultValue={field.default}
              title={field.hint}
              onChange={(next) => onPatch({ [field.id]: next })}
              className="h-6 w-28"
            />
          )
        }
      })
    } else if (field.kind === 'text' && !field.control) {
      const shown = typeof values[field.id] === 'string' ? (values[field.id] as string) : field.default
      out.push({
        id: field.id,
        label: field.label,
        hint: field.hint,
        section: field.group ?? 'Options',
        port: {
          id: `param:${field.id}`,
          label: field.label,
          hint: field.hint,
          wireable: false,
          preset: true,
          editor: (
            <DraftInput
              value={shown}
              placeholder={field.placeholder ?? field.label}
              onValue={(next) => onPatch({ [field.id]: next })}
              className="h-6 w-32 border border-line/50 tone-well-70 px-1.5 font-ui text-[10.5px] text-ink focus:border-accent focus:outline-none"
            />
          )
        }
      })
    }
  }
  return out
}
