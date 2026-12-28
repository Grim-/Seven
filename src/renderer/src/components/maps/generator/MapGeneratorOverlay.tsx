import type { ComponentProps } from 'react'
import { MapGeneratorSlateBody } from '../MapGeneratorSlateBody'

/** The full generator over the whole studio viewport (never a slate inside a slate). */
export function MapGeneratorOverlay(props: ComponentProps<typeof MapGeneratorSlateBody>) {
  return (
    <div className="absolute inset-0 z-50 flex flex-col bg-bg">
      <MapGeneratorSlateBody {...props} />
    </div>
  )
}
