import { useState, type ReactNode } from 'react'
import { GraphCanvasSlate } from '../nodeGraph/GraphCanvasSlate'
import type { CanvasTool, ToolProps } from './toolRegistry'

/** Room a tool Slate is kept inside while it floats, before it knows how tall its options are. */
const TOOL_SLATE_ROOM = 240

/**
 * The active tool's options in a Slate of their own, for a tool that keeps them there (`optionsSlate`): its status
 * atop, its options below, floating in its corner and as tall as they are (dock it to give it a side). It opens each
 * time the tool is picked; closing it hides it until then. Nothing renders for a tool without one. Key it by the
 * active tool's id.
 */
export function ToolOptionsSlate<Ctx>({ tool, props }: { tool: CanvasTool<Ctx, any> | null; props: ToolProps<Ctx, any> | null }) {
  const [open, setOpen] = useState(true)
  const slate = tool?.optionsSlate
  if (!tool || !slate || !props) return null
  const close = () => setOpen(false)
  const status: ReactNode = tool.status(props)
  return (
    <GraphCanvasSlate
      open={open}
      title={tool.label}
      shortTitle={tool.label}
      tag={slate.tag}
      storageKey={`seven.toolSlate.${slate.storage}.v3`}
      defaultCorner={slate.corner}
      defaultWidth={slate.width}
      defaultHeight={TOOL_SLATE_ROOM}
      fitHeight
      onClose={close}
    >
      {status && <div className="border-b border-line/40 px-2.5 py-1.5">{status}</div>}
      {tool.options(props, close)}
    </GraphCanvasSlate>
  )
}
