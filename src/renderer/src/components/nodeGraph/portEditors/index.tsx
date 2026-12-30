import { graphTypeRegistry, type MapInputSpec } from '@shared/graphTypes'
import { useExtensions } from '../../../lib/useExtensions'
import { ErrorBoundary } from '../../ui/ErrorBoundary'
import { portEditorRegistry, shownValue } from './registry'
import { SettingPortEditor } from './SettingPortEditor'
import './builtins'
import './ImagePortEditor'
import './logic'

export { portEditorRegistry, portSpan, registerPortEditor, shownValue, type PortEditorDef, type PortEditorProps } from './registry'

/** Whether an input gets a control in its port row (it takes an inline value and its type names a registered widget). */
export const hasPortEditor = (spec: MapInputSpec) => {
  if (spec.wireOnly) return false
  if (spec.setting) return true
  const widget = graphTypeRegistry.get(spec.type.type)?.widget
  return !!widget && !!portEditorRegistry.get(widget)
}

/** Whether an input's control scrubs over its `span` (a graph property of its type can set that range). */
export const portEditorRanged = (spec: MapInputSpec) => {
  const widget = graphTypeRegistry.get(spec.type.type)?.widget
  return !!widget && portEditorRegistry.get(widget)?.ranged === true
}

/** Whether an input's control fits in a single cell of a dense 2-column property grid. */
export const portEditorCompact = (spec: MapInputSpec) => {
  const widget = graphTypeRegistry.get(spec.type.type)?.widget
  return !!widget && portEditorRegistry.get(widget)?.compact === true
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

/** An unwired input's control, drawn in its own port row, or at a panel's full width when `wide`. */
export function InlinePortEditor({
  spec,
  value,
  onChange,
  wide,
  compact
}: {
  spec: MapInputSpec
  value: unknown
  onChange: (raw: unknown) => void
  wide?: boolean
  compact?: boolean
}) {
  useExtensions(portEditorRegistry)
  const widget = graphTypeRegistry.get(spec.type.type)?.widget
  const Editor = widget ? portEditorRegistry.get(widget)?.component : undefined
  if (spec.setting) {
    return (
      <ErrorBoundary compact scope="extensions" label={`${spec.label} control`} resetKey={spec.setting.kind}>
        <SettingPortEditor spec={spec} setting={spec.setting} value={value} onChange={onChange} wide={wide} compact={compact} />
      </ErrorBoundary>
    )
  }
  return Editor ? (
    <ErrorBoundary compact scope="extensions" label={`${spec.label} control`} resetKey={widget}>
      <Editor spec={spec} value={value} onChange={onChange} wide={wide} compact={compact} />
    </ErrorBoundary>
  ) : null
}
