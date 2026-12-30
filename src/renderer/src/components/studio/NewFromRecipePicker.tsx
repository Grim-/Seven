import { useState } from 'react'
import { create } from 'zustand'
import { ListRow, Modal, PickerFrame } from '../ui'
import { StudioRecipeGallery } from './StudioRecipeGallery'
import type { StudioNewSource } from './studioTypes'

interface PickerState {
  sources: StudioNewSource[] | null
  index: number
}

const usePicker = create<PickerState>(() => ({ sources: null, index: 0 }))

/** Opens the New picker over whatever is on screen; picking a start or recipe creates and opens it. */
export function openStudioNew(sources: StudioNewSource[], index = 0): void {
  usePicker.setState({ sources, index: Math.min(Math.max(0, index), sources.length - 1) })
}

const closePicker = () => usePicker.setState({ sources: null })

function SourceGallery({ source }: { source: StudioNewSource }) {
  return <StudioRecipeGallery entries={source.useEntries()} onDone={closePicker} />
}

/** The picker frame (frosted, one search bar) with each source as a place on its rail when there is more than one. */
function PickerBody({ sources, initial }: { sources: StudioNewSource[]; initial: number }) {
  const [index, setIndex] = useState(initial)
  const source = sources[index] ?? sources[0]
  const rail =
    sources.length > 1 ? (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-2">
        {sources.map((s, i) => (
          <ListRow key={s.id} active={s.id === source.id} onClick={() => setIndex(i)} icon={s.icon} title={s.label} />
        ))}
      </div>
    ) : undefined
  return (
    <PickerFrame key={source.id} label={`New: ${source.label}`} placeholder="Search recipes, or #tag" rail={rail} onClose={closePicker}>
      <SourceGallery source={source} />
    </PickerFrame>
  )
}

/** Mounted once in `App.tsx`; draws the picker `openStudioNew` asks for. */
export function StudioNewHost() {
  const sources = usePicker((s) => s.sources)
  const index = usePicker((s) => s.index)
  return (
    <Modal open={Boolean(sources)} glass wide title="New" onClose={closePicker}>
      {sources && <PickerBody key={sources.map((s) => s.id).join('|')} sources={sources} initial={index} />}
    </Modal>
  )
}
