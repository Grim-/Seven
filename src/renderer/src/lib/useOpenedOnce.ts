import { useEffect, useState } from 'react'

/**
 * Whether something keyed by `identity` has been ready once: it stays open after that, so a change that makes it
 * briefly not ready (a new picture loading) never sends a view back to its loading screen. A new identity (another
 * map) or null starts over.
 */
export function useOpenedOnce(identity: string | null, ready: boolean): boolean {
  const [opened, setOpened] = useState<string | null>(null)
  useEffect(() => {
    if (identity === null) setOpened(null)
    else if (ready && opened !== identity) setOpened(identity)
  }, [identity, ready, opened])
  return identity !== null && (opened === identity || ready)
}
