import type { SignalContext } from './SignalContext'

export type SignalHandler<P> = (payload: P, context: SignalContext) => void

export class SignalBus<P> {
  private handlers = new Map<string, Set<SignalHandler<P>>>()

  on(signal: string, fn: SignalHandler<P>): () => void {
    let set = this.handlers.get(signal)
    if (!set) {
      set = new Set()
      this.handlers.set(signal, set)
    }
    set.add(fn)
    return () => set.delete(fn)
  }

  emit(signal: string, payload: P, context: SignalContext = {}): void {
    for (const fn of [...(this.handlers.get(signal) ?? [])]) fn(payload, context)
  }

  clear(): void {
    this.handlers.clear()
  }
}
