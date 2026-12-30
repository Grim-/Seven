import { useEffect, useRef, useState } from 'react'
import { createStore, type StoreApi } from 'zustand'
import { mergeEdits } from '@shared/mergeEdits'
import { errorText } from '../../lib/format'
import type { SaveStatus } from '../ui/autosave'

/** How a draft's saving stands; `error` is why the last save failed. */
export interface DraftSaving {
  status: SaveStatus
  error: string | null
}

export interface SavedDraft<T> {
  draft: T
  /**
   * Changes the draft; nothing is saved until `flush`. With `draws`, the editor is drawn again only when it says the new
   * value looks different from the one drawn (`draft` stays the one drawn).
   */
  change: (next: T, draws?: (drawn: T, next: T) => boolean) => void
  /** Saves what is not saved yet; a failure is told by `saving`, and what failed stays unsaved. */
  flush: () => Promise<void>
  /** Takes a value that is stored already. */
  reset: (value: T) => void
  /** Lets go of what is not saved, for an editor about to close: none of it is saved. */
  discard: () => void
  /** How saving stands, read by what shows it (`DraftSaveState`), so it never draws the whole editor again. */
  saving: StoreApi<DraftSaving>
}

/** A draft of `source` saved only when `flush` is called. What something else stores meanwhile is put together with the unsaved edits. */
export function useSavedDraft<T>(source: T, save: (value: T) => Promise<unknown>): SavedDraft<T> {
  const [draft, setDraft] = useState(source)
  const [saving] = useState(() => createStore<DraftSaving>(() => ({ status: 'idle', error: null })))
  const latest = useRef(source)
  const drawn = useRef(source)
  const stored = useRef(source)
  const unsaved = useRef(false)
  const running = useRef<Promise<void> | null>(null)
  const saver = useRef(save)
  saver.current = save

  const show = (value: T) => {
    latest.current = value
    drawn.current = value
    setDraft(value)
  }

  useEffect(() => {
    const base = stored.current
    if (source === base) return
    stored.current = source
    show(mergeEdits(base, latest.current, source))
  }, [source])

  const change = (next: T, draws?: (drawn: T, next: T) => boolean) => {
    unsaved.current = true
    if (draws && !draws(drawn.current, next)) latest.current = next
    else show(next)
    saving.setState({ status: 'unsaved' })
  }

  const write = async () => {
    const value = latest.current
    unsaved.current = false
    saving.setState({ status: 'saving' })
    try {
      await saver.current(value)
      stored.current = value
      saving.setState({ status: unsaved.current ? 'unsaved' : 'saved', error: null })
    } catch (err) {
      unsaved.current = true
      saving.setState({ status: 'error', error: errorText(err) })
    }
  }

  const flush = async () => {
    while (running.current) await running.current
    if (!unsaved.current) return
    running.current = write()
    await running.current
    running.current = null
  }

  const reset = (value: T) => {
    unsaved.current = false
    stored.current = value
    show(value)
    saving.setState({ status: 'saved', error: null })
  }

  const discard = () => {
    unsaved.current = false
    saving.setState({ status: 'idle', error: null })
  }

  return { draft, change, flush, reset, discard, saving }
}

/** Leaving an editor asks whether to save (`useUnsaved`). This saves what is closed with no chance to ask, so nothing is lost. */
export function useSaveUnasked(flush: () => Promise<void>): void {
  const latest = useRef(flush)
  latest.current = flush
  useEffect(() => {
    const save = () => void latest.current()
    window.addEventListener('beforeunload', save)
    return () => {
      window.removeEventListener('beforeunload', save)
      save()
    }
  }, [])
}
