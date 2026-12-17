import { graphTypeRegistry, type MapInputSpec } from '@shared/graphTypes'
import { useExtensions } from '../../../../../lib/useExtensions'
import { portEditorRegistry } from './registry'
import './builtins'

export { portEditorRegistry, registerPortEditor, type PortEditorDef, type PortEditorProps } from './registry'

/** Whether an input gets a control in its port row (it takes an inline value and its type names a registered widget). */
export const hasPortEditor = (spec: MapInputSpec) => {
  if (spec.wireOnly) return false
  const widget = graphTypeRegistry.get(spec.type.type)?.widget
  return !!widget && !!portEditorRegistry.get(widget)
}

/** An unwired input's control, drawn in its own port row. */
export function InlinePortEditor({ spec, value, onChange }: { spec: MapInputSpec; value: unknown; onChange: (raw: unknown) => void }) {
  useExtensions(portEditorRegistry)
  const widget = graphTypeRegistry.get(spec.type.type)?.widget
  const Editor = widget ? portEditorRegistry.get(widget)?.component : undefined
  return Editor ? <Editor spec={spec} value={value} onChange={onChange} /> : null
}
