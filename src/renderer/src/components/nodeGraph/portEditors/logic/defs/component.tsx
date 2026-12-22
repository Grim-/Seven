import { useMemo } from 'react'
import { componentTypes } from '@shared/game/core'
import type { BrowseOption } from '../../../../ui'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { PortPick, refShown } from '../PortPick'

const componentOptions = (): BrowseOption[] =>
  componentTypes()
    .map((c) => ({ value: c.type, label: c.type, group: 'Components', note: c.DESCRIPTION ? c.DESCRIPTION.slice(0, 64) : undefined }))
    .sort((a, b) => a.label.localeCompare(b.label))

function ComponentPortEditor({ spec, value, onChange }: PortEditorProps) {
  const options = useMemo(componentOptions, [])
  return <PortPick spec={spec} value={refShown(spec, value)} options={options} onChange={onChange} />
}

registerPortEditor({ id: 'component', component: ComponentPortEditor })
