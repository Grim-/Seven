import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'
import { useExtensions } from '../../lib/useExtensions'

/**
 * Standard Canvas Tool activation / lifecycle modes across all Seven editors:
 * - `modal`: Persistent mode (Select, Pan) — stays active until user picks another tool.
 * - `one-shot`: Fire-and-forget — executes on a single click (or toolbar trigger) and returns to the previous tool unless Shift is held.
 * - `armed`: Sticky placement — clicking arms the tool with a live cursor; every left-click places another instance until right-click or Esc disarms.
 * - `stroke`: Continuous drag — pointerdown starts 1 Undo step, pointermove flushes rAF-batched deltas, pointerup commits.
 */
export type ToolActivationMode = 'modal' | 'one-shot' | 'armed' | 'stroke'

export type CanvasToolDomain = 'map-blueprint' | 'world-atlas' | 'vfx' | 'node-graph' | (string & {})

export interface CanvasToolDescriptor<TCtx = unknown, TOpts = Record<string, unknown>> extends RegisteredExtension {
  readonly id: string
  readonly domain: CanvasToolDomain
  readonly label: string
  readonly icon: string
  readonly group: string
  readonly mode: ToolActivationMode
  readonly shortcut?: string
  readonly description?: string
  readonly order?: number
  readonly defaultOptions?: TOpts
  onArm?(ctx: TCtx, opts: TOpts): void
  onDisarm?(ctx: TCtx): void
  renderSwatch?(ctx: TCtx, opts: TOpts, setOpts: (patch: Partial<TOpts>) => void): ReactNode
  renderOptions?(ctx: TCtx, opts: TOpts, setOpts: (patch: Partial<TOpts>) => void): ReactNode
}

/**
 * Base class for drop-in Canvas Tools. Extend this class in `defs/*.ts` and call `registerCanvasTool(new MyTool())`.
 */
export abstract class CanvasTool<TCtx = unknown, TOpts = Record<string, unknown>>
  implements CanvasToolDescriptor<TCtx, TOpts>
{
  abstract readonly id: string
  abstract readonly domain: CanvasToolDomain
  abstract readonly label: string
  abstract readonly icon: string
  abstract readonly group: string
  abstract readonly mode: ToolActivationMode
  readonly shortcut?: string
  readonly description?: string
  readonly order: number = 100
  readonly defaultOptions?: TOpts
}

export const canvasToolRegistry = new ExtensionRegistry<CanvasToolDescriptor<any, any>>('canvasTools')

export function registerCanvasTool<TCtx = unknown, TOpts = Record<string, unknown>>(
  tool: CanvasToolDescriptor<TCtx, TOpts>,
  ownerId?: string | null
): () => void {
  return canvasToolRegistry.register(tool, ownerId ?? null)
}

export function useCanvasTools(domain: CanvasToolDomain): readonly CanvasToolDescriptor<any, any>[] {
  return useExtensions(canvasToolRegistry, (t) => t.domain === domain)
}

/**
 * Unified tool lifecycle state machine for any canvas editor (`MapScreen`, `WorldMapView`, `VfxStudioView`, `NodeGraphEditor`).
 * Enforces `modal`, `one-shot`, `armed`, and `stroke` semantics consistently across every editor.
 */
export function useCanvasToolController(domain: CanvasToolDomain, fallbackToolId = 'select') {
  const tools = useCanvasTools(domain)
  const [activeToolId, setActiveToolId] = useState<string>(fallbackToolId)
  const previousToolRef = useRef<string>(fallbackToolId)

  const activeTool = useMemo(
    () => tools.find((t) => t.id === activeToolId) ?? tools.find((t) => t.id === fallbackToolId) ?? tools[0] ?? null,
    [tools, activeToolId, fallbackToolId]
  )

  const selectTool = useCallback(
    (nextId: string) => {
      setActiveToolId((cur) => {
        if (cur !== nextId) previousToolRef.current = cur
        return nextId
      })
    },
    []
  )

  const disarm = useCallback(() => {
    setActiveToolId(fallbackToolId)
  }, [fallbackToolId])

  const completeAction = useCallback(
    (keepArmed = false) => {
      if (!activeTool) return
      if (activeTool.mode === 'one-shot' && !keepArmed) {
        setActiveToolId(previousToolRef.current || fallbackToolId)
      }
    },
    [activeTool, fallbackToolId]
  )

  return {
    tools,
    activeToolId,
    activeTool,
    isArmed: activeTool?.mode === 'armed',
    isOneShot: activeTool?.mode === 'one-shot',
    selectTool,
    disarm,
    completeAction
  }
}
