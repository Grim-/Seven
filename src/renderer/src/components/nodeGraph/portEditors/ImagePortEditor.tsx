import { IMAGE_TYPE, imageIdOf } from '@shared/graphTypes'
import { PictureField } from '../../pictures/PictureField'
import { registerPortEditor, shownValue, type PortEditorProps } from './registry'

/** An Image port: its picture small, opening the ways to pick another; at a panel's width, the picture beside them. */
function ImagePortEditor({ spec, value, onChange, wide }: PortEditorProps) {
  const shown = typeof value === 'string' ? value : imageIdOf(shownValue(spec))
  return (
    <PictureField
      compact={!wide}
      label={wide ? undefined : 'Pick…'}
      className={wide ? undefined : 'h-7 w-44'}
      options={{ kinds: ['image'], what: spec.label.toLowerCase() }}
      value={shown || null}
      onChange={(id) => onChange(id ?? undefined)}
    />
  )
}

registerPortEditor({ id: IMAGE_TYPE, component: ImagePortEditor })
