import type { PayloadClass, SignalPayload } from './SignalPayload'

/** One declared signal: its id, how it reads, and the payload class it carries. */
export interface SignalDef<P extends SignalPayload = SignalPayload> {
  id: string
  label: string
  group: string
  description: string
  payload: PayloadClass<P>
}
