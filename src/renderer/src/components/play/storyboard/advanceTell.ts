import { useSyncExternalStore } from 'react'

/** What the live stage is waiting on before it moves on: a player click, or a timed hold. */
export type AdvanceTell = { kind: 'click'; token: number } | { kind: 'timer'; ms: number; token: number }

let current: AdvanceTell | null = null
let nextToken = 1
const listeners = new Set<() => void>()

const emit = () => {
  for (const l of listeners) l()
}

export function publishAdvanceTell(tell: { kind: 'click' } | { kind: 'timer'; ms: number } | null): number {
  const token = nextToken++
  current = tell ? { ...tell, token } : null
  emit()
  return token
}

export function clearAdvanceTell(token: number): void {
  if (current?.token !== token) return
  current = null
  emit()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function useAdvanceTell(): AdvanceTell | null {
  return useSyncExternalStore(subscribe, () => current)
}
