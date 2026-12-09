import { useEffect } from 'react'
import { create } from 'zustand'
import { engine, on } from '../lib/ipc'
import { onLibraryChange } from '../lib/library'
import { useAgents } from './agents'
import { noteFailure } from './problems'

/**
 * The estimated size of each agent's whole hydrated prompt (instructions with every linked `@` entry,
 * page and file pulled in, plus tool definitions), shared by every agent picker and the Agents view.
 * Recounted when an agent changes or anything it could link to does.
 */
interface PromptTokensState {
  byAgent: Record<string, number>
}

const usePromptTokenStore = create<PromptTokensState>(() => ({ byAgent: {} }))

let users = 0
let timer: ReturnType<typeof setTimeout> | null = null
let stop: (() => void) | null = null

function recount(): void {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    engine('agents.promptTokens', {})
      .then((byAgent) => usePromptTokenStore.setState({ byAgent }))
      .catch(noteFailure('agents', 'Could not estimate agent prompt sizes'))
  }, 600)
}

function watch(): () => void {
  recount()
  const offAgents = useAgents.subscribe((s, prev) => s.list !== prev.list && recount())
  const offLibrary = onLibraryChange(recount)
  const offPage = on('page.changed', recount)
  return () => {
    offAgents()
    offLibrary()
    offPage()
    if (timer) clearTimeout(timer)
    timer = null
  }
}

/** Estimated hydrated prompt tokens by agent id; counting runs only while something shows them. */
export function useAgentPromptTokens(): Record<string, number> {
  useEffect(() => {
    if (users++ === 0) stop = watch()
    return () => {
      if (--users === 0) {
        stop?.()
        stop = null
      }
    }
  }, [])
  return usePromptTokenStore((s) => s.byAgent)
}

export function promptTokenLabel(tokens: number | undefined): string | null {
  if (tokens === undefined) return null
  return `~${tokens >= 1000 ? `${(tokens / 1000).toFixed(1)}k` : tokens} tok prompt`
}
