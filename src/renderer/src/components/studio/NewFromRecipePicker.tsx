import { useState } from 'react'
import { create } from 'zustand'
import { Modal, Segmented } from '../ui'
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

function SourceGallery({ source, onDone }: { source: StudioNewSource; onDone: () => void }) {
  return <StudioRecipeGallery entries={source.useEntries()} onDone={onDone} autoFocus />
}

function PickerBody({ sources, initial }: { sources: StudioNewSource[]; initial: number }) {
  const [index, setIndex] = useState(initial)
  const source = sources[index] ?? sources[0]
  return (
    <div className="flex flex-col gap-3">
      {sources.length > 1 && (
        <Segmented
          value={source.id}
          onChange={(id) => setIndex(Math.max(0, sources.findIndex((s) => s.id === id)))}
          options={sources.map((s) => ({ value: s.id, label: s.label }))}
        />
      )}
      <SourceGallery key={source.id} source={source} onDone={closePicker} />
    </div>
  )
}

/** Mounted once in `App.tsx`; draws the picker `openStudioNew` asks for. */
export function StudioNewHost() {
  const sources = usePicker((s) => s.sources)
  const index = usePicker((s) => s.index)
  return (
    <Modal open={Boolean(sources)} title="New" wide onClose={closePicker} bodyClassName="max-h-[75vh] overflow-y-auto p-4 tablet:max-h-none phone:max-h-none">
      {sources && <PickerBody key={sources.map((s) => s.id).join('|')} sources={sources} initial={index} />}
    </Modal>
  )
}
