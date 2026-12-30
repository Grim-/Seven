import { useEffect, useRef } from 'react'
import { StrokeSession } from './StrokeSession'

/** The stroke pipeline of one tool's layer, kept for as long as the layer is shown. */
export function useStrokeSession(): StrokeSession {
  const ref = useRef<StrokeSession | null>(null)
  const session = (ref.current ??= new StrokeSession())
  useEffect(() => () => session.release(), [session])
  return session
}
