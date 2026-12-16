import { createContext, useContext, type ReactNode } from 'react'

const WorldScopeContext = createContext<string | null>(null)

export interface PlaceScopeValue {
  worldId: string
  placeKey: string
}

const PlaceScopeContext = createContext<PlaceScopeValue | null>(null)

export function WorldScopeProvider({ worldId, children }: { worldId: string | null; children: ReactNode }) {
  return <WorldScopeContext.Provider value={worldId}>{children}</WorldScopeContext.Provider>
}

export function useWorldScope(): string | null {
  return useContext(WorldScopeContext)
}

export function PlaceScopeProvider({
  worldId,
  placeKey,
  children
}: {
  worldId: string
  placeKey: string
  children: ReactNode
}) {
  return (
    <WorldScopeProvider worldId={worldId}>
      <PlaceScopeContext.Provider value={{ worldId, placeKey }}>{children}</PlaceScopeContext.Provider>
    </WorldScopeProvider>
  )
}

export function usePlaceScope(): PlaceScopeValue | null {
  return useContext(PlaceScopeContext)
}
