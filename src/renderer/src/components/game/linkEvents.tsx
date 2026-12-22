import { createContext, useContext, type ReactNode } from 'react'
import { signals } from '@shared/game/core'

const LinkEventsContext = createContext<string[]>([])

export function LinkEventsProvider({ events, children }: { events: string[]; children: ReactNode }) {
  return <LinkEventsContext.Provider value={events}>{children}</LinkEventsContext.Provider>
}

export interface SignalOption {
  value: string
  label: string
  group: string
  note: string
}

export function useSignalOptions(): SignalOption[] {
  const linked = useContext(LinkEventsContext)
  return [
    ...linked.map((e) => ({ value: e, label: e, group: 'Link events', note: 'Sent down a link into this thing.' })),
    { value: '', label: 'Always active (no signal)', group: 'Passive', note: 'Runs continuously while active conditions hold.' },
    ...signals().map((s) => {
      const fields = Object.values(s.payload.FIELDS).map((f) => f.label)
      return { value: s.id, label: `${s.label} (${s.id})`, group: s.group, note: fields.length ? `${s.description} Carries: ${fields.join(', ')}.` : s.description }
    })
  ]
}
