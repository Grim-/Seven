import { graphTypeRegistry, type MapInputSpec } from '@shared/graphTypes'
import { useExtensions } from '../../../lib/useExtensions'
import { ErrorBoundary } from '../../ui/ErrorBoundary'
import { portEditorRegistry, shownValue } from './registry'
import './builtins'
import './logic'

export { portEditorRegistry, registerPortEditor, shownValue, type PortEditorDef, type PortEditorProps } from './registry'

/** Whether an input gets a control in its port row (it takes an inline value and its type names a registered widget). */
export const hasPortEditor = (spec: MapInputSpec) => {
  if (spec.wireOnly) return false
  const widget = graphTypeRegistry.get(spec.type.type)?.widget
  return !!widget && !!portEditorRegistry.get(widget)
}

/** Reads the default inline value for an input when no custom value is stored on the node yet. */
export function readPortDefault(spec: MapInputSpec): unknown {
  const typeDef = graphTypeRegistry.get(spec.type.type)
  const editor = typeDef?.widget ? portEditorRegistry.get(typeDef.widget) : undefined
  if (editor?.readDefault) return editor.readDefault(spec)
  if (spec.stored !== undefined) return spec.stored
  const shown = shownValue(spec)
  return shown && typeDef?.stored ? typeDef.stored(shown) : undefined
}

/** An unwired input's control, drawn in its own port row. */
export function InlinePortEditor({ spec, value, onChange }: { spec: MapInputSpec; value: unknown; onChange: (raw: unknown) => void }) {
  useExtensions(portEditorRegistry)
  const widget = graphTypeRegistry.get(spec.type.type)?.widget
  const Editor = widget ? portEditorRegistry.get(widget)?.component : undefined
  return Editor ? (
    <ErrorBoundary compact scope="extensions" label={`${spec.label} control`} resetKey={widget}>
      <Editor spec={spec} value={value} onChange={onChange} />
    </ErrorBoundary>
  ) : null
}
