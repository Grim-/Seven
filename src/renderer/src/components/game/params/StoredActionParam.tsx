import { cleanPropertyOverrides, type PropertyOverrides } from '@shared/graphTypes'
import type { Storyboard } from '@shared/game/storyboards'
import { StoryboardBindingEditor } from '../../worlds/StoryboardBindingEditor'
import { StoryboardSelect } from '../StoryboardSelect'
import { useWorldScope } from '../worldScope'
import { registerParamEditor, type ParamEditorProps } from './registry'

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const inputs = (v: unknown): Record<string, string> | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, string>) : undefined)

/** A board to run: a storyboard or logic board, with its typed `propertyOverrides` and inline `graph` params when the piece has them. */
function StoredActionPick({ value, values, onChange, onValues }: ParamEditorProps) {
  const world = useWorldScope() ?? ''
  if (!onValues) return <StoryboardSelect value={text(value) || null} onChange={(id) => onChange(id ?? '')} placeholder="None" />
  return (
    <StoryboardBindingEditor
      worldId={world}
      title="Board"
      value={{
        storyboardId: text(value) || undefined,
        propertyOverrides: cleanPropertyOverrides(values?.propertyOverrides),
        subInputs: inputs(values?.subInputs),
        graph: (values?.graph as Storyboard | null | undefined) ?? null
      }}
      onChange={(next) =>
        onValues({
          storyboardId: next.storyboardId ?? '',
          propertyOverrides: (next.propertyOverrides ?? {}) as PropertyOverrides,
          subInputs: next.subInputs ?? {},
          graph: next.graph ?? null
        })
      }
    />
  )
}

registerParamEditor('storedAction', { Editor: StoredActionPick, wide: true })
