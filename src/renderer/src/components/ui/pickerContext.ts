import { createContext, useContext, type RefObject } from 'react'
import type { FilterOption } from './TokenFilterInput'

/** What the list on show tells the picker's search bar. */
export interface PickerFacts {
  typeOptions: FilterOption[]
  tagOptions: FilterOption[]
  count: number
  total: number
}

/** What the search bar's keys do in the list on show; each says whether it did anything. */
export interface PickerKeys {
  move: (key: string) => boolean
  open: () => boolean
}

export interface PickerState {
  query: string
  setQuery: (query: string) => void
  types: string[]
  setTypes: (types: string[]) => void
  tags: string[]
  setTags: (tags: string[]) => void
  /** Search only what is on show, not everything the list could reach. */
  hereOnly: boolean
  /** Where the list on show puts its sort and view buttons, beside the search. */
  tools: HTMLElement | null
  publish: (facts: PickerFacts) => void
  keys: RefObject<PickerKeys | null>
}

export const PickerContext = createContext<PickerState | null>(null)

/** The picker this is inside, if any: one search bar for whatever the picker is showing. */
export const usePicker = (): PickerState | null => useContext(PickerContext)
