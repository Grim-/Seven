import { useCallback, useEffect, useState } from 'react'
import type { MachineFacts } from '@shared/types'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'

/** The machine's fixed facts, read once and read again on request. */
export function useMachineFacts(): { facts: MachineFacts | null; reading: boolean; refresh: () => void } {
  const [facts, setFacts] = useState<MachineFacts | null>(null)
  const [reading, setReading] = useState(false)
  const read = useCallback((refresh: boolean) => {
    setReading(true)
    void engine('machine.facts', { refresh })
      .then(setFacts)
      .catch(failed('Could not read the machine facts'))
      .finally(() => setReading(false))
  }, [])
  useEffect(() => read(false), [read])
  return { facts, reading, refresh: () => read(true) }
}
