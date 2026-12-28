import { useRef } from 'react'

/** `value`, or the one given before while it holds the same (written out alike): so what is made from it is not made again for a mere copy. */
export function useSameValue<T>(value: T): T {
  const kept = useRef(value)
  if (kept.current !== value && JSON.stringify(kept.current) !== JSON.stringify(value)) kept.current = value
  return kept.current
}
