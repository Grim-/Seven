import { useCallback, useEffect, useMemo, useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { formatRelative } from '../../lib/format'
import type { ShellAdd, ShellHandlers, ShellItem } from './shellTypes'

export function shellState(picked: boolean, over: boolean, dragging: boolean): { 'data-on': boolean; 'data-drag': boolean } {
  return { 'data-on': picked || over, 'data-drag': dragging }
}

export function itemInteractionProps(
  item: ShellItem,
  handlers: ShellHandlers,
  isTransition: boolean
): HTMLAttributes<HTMLElement> & { draggable?: boolean; 'data-shell-item': string } {
  const dropProps =
    handlers.canDrop && item.target
      ? {
          onDragOver: (e: React.DragEvent) => handlers.onDragOver?.(item, e),
          onDragLeave: () => handlers.onDragLeave?.(item),
          onDrop: (e: React.DragEvent) => handlers.onDrop?.(item, e)
        }
      : {}
  const dragProps = handlers.draggable
    ? {
        draggable: true,
        onDragStart: (e: React.DragEvent) => handlers.onDragStart?.(item, e),
        onDragEnd: () => handlers.onDragEnd?.(),
        ...dropProps
      }
    : {}
  return {
    ...dragProps,
    'data-shell-item': item.key,
    style: isTransition ? ({ viewTransitionName: 'active-entry' } as CSSProperties) : undefined,
    onClick: (e: React.MouseEvent) => handlers.onClick(item, e),
    onContextMenu: (e: React.MouseEvent) => handlers.onContextMenu(item, e),
    onDoubleClick: () => handlers.onDoubleClick(item)
  }
}

export function draggingIndices(items: ShellItem[], draggingSet: ReadonlySet<string>): number[] | undefined {
  if (!draggingSet.size) return undefined
  const out: number[] = []
  for (let i = 0; i < items.length; i++) {
    if (draggingSet.has(items[i].key)) out.push(i)
  }
  return out.length ? out : undefined
}

/**
 * Recycle-safe entrance gate for virtualised lists:
 * Seeds `seen` with all keys present at mount, allows `.shell-enter` during the initial
 * ~320 ms reveal window or for keys genuinely added after mount, and never replays on scroll-in.
 */
export function useEnterOnce(keys: readonly string[], revealMs = 320): (key: string) => boolean {
  const mountedAt = useRef(Date.now())
  const seenRef = useRef<Set<string> | null>(null)
  if (seenRef.current === null) {
    seenRef.current = new Set(keys)
  }
  const freshRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    const seen = seenRef.current!
    const fresh = freshRef.current
    fresh.clear()
    for (const k of keys) {
      if (!seen.has(k)) {
        seen.add(k)
        fresh.add(k)
      }
    }
  }, [keys])

  return useCallback(
    (key: string) => Date.now() - mountedAt.current < revealMs || freshRef.current.has(key),
    [revealMs]
  )
}

export function ShellAction({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span className={className} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      {children}
    </span>
  )
}

export function useShellAddTiles(adds: ShellAdd[]): ReactNode[] {
  return useMemo(() => adds.map((a) => <ShellAddTile key={a.label} add={a} />), [adds])
}

export function ShellIcon({ scale, className, children }: { scale: number; className?: string; children: ReactNode }) {
  return (
    <span className={cn('flex shrink-0 items-center justify-center [&_svg]:h-full [&_svg]:w-full', className)} style={{ width: `${scale}rem`, height: `${scale}rem` }}>
      {children}
    </span>
  )
}

export function ShellAddTile({ add }: { add: ShellAdd }) {
  return (
    <button onClick={add.onClick} className="shell-add flex min-w-0 w-full flex-col items-center justify-center gap-1.5">
      <span className="flex aspect-[4/3] w-full items-center justify-center [&_svg]:h-[30%] [&_svg]:w-[30%]">{add.icon}</span>
      <span className="pb-2 font-label text-[11px] caps-10 ">{add.label}</span>
    </button>
  )
}

export function FaceGrid({ scale = 1, children }: { scale?: number; children: ReactNode }) {
  return (
    <div className="grid items-start gap-3.5" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${200 * scale}px, 1fr))` }}>
      {children}
    </div>
  )
}

export function FaceCount({ count }: { count?: number }) {
  return count ? <span className="shell-count">×{count}</span> : null
}

export function asideOf(item: ShellItem, _now?: number): string | undefined {
  return item.aside ?? (item.updatedAt !== undefined ? formatRelative(item.updatedAt) : undefined)
}

export function ShellSweep() {
  return (
    <span className="shell-sweep-clip">
      <span className="shell-sweep" />
    </span>
  )
}

export function enterStyle(index: number, style?: CSSProperties): CSSProperties {
  return { ...style, '--i': Math.min(index, 14) } as CSSProperties
}
