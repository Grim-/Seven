import { useEffect, useRef, type RefObject } from 'react'
import type { VirtualListHandle } from '../components/ui/VirtualList'

export function useKeepInView<T extends HTMLElement>(index: number, virtualRef?: RefObject<VirtualListHandle | null>) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (index < 0) return
    if (virtualRef?.current) {
      virtualRef.current.scrollToIndex(index, { align: 'auto' })
      return
    }
    ref.current?.children[index]?.scrollIntoView({ block: 'nearest' })
  }, [index, virtualRef])
  return ref
}
