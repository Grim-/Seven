import { memo, useId, useMemo } from 'react'
import { isLogicBoard, type Storyboard } from '@shared/game/storyboards'
import { cn } from '../../lib/cn'
import { BoardBadge, boardToneStyle } from './BoardBadge'

const NODE_W = 220
const NODE_H = 84
const PAD = 60
const TITLES_UP_TO = 14

/** A picture of a board's node graph: its nodes where they sit on the canvas, the wires between them, the entry node lit. */
export const BoardPreview = memo(function BoardPreview({ board, className }: { board: Pick<Storyboard, 'nodes' | 'edges' | 'entryNodeId' | 'boardKind'>; className?: string }) {
  const grid = useId()
  const layout = useMemo(() => {
    const byId = new Map(board.nodes.map((n) => [n.id, n]))
    const xs = board.nodes.map((n) => n.x)
    const ys = board.nodes.map((n) => n.y)
    const minX = Math.min(...xs) - PAD
    const minY = Math.min(...ys) - PAD
    const w = Math.max(...xs) + NODE_W + PAD - minX
    const h = Math.max(...ys) + NODE_H + PAD - minY
    const wires = board.edges.flatMap((e) => {
      const from = byId.get(e.fromNodeId)
      const to = byId.get(e.toNodeId)
      if (!from || !to) return []
      const x1 = from.x + NODE_W
      const y1 = from.y + NODE_H / 2
      const x2 = to.x
      const y2 = to.y + NODE_H / 2
      const bend = Math.max(60, Math.abs(x2 - x1) / 2)
      return [{ id: e.id, d: `M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}` }]
    })
    return { viewBox: `${minX} ${minY} ${w} ${h}`, wires, gridSize: Math.max(w, h) / 24 }
  }, [board.nodes, board.edges])

  const kind = isLogicBoard(board) ? 'logic' : 'storyboard'
  const tone = boardToneStyle(kind)
  if (board.nodes.length === 0) {
    return (
      <div className={cn('relative h-full w-full bg-bg', className)}>
        <BoardBadge kind={kind} short className="pointer-events-none absolute bottom-1 right-1" />
      </div>
    )
  }
  const titles = board.nodes.length <= TITLES_UP_TO

  return (
    <div className={cn('relative h-full w-full overflow-hidden bg-bg', className)}>
      <div className={cn('pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5', tone.dot)} aria-hidden />
      <svg viewBox={layout.viewBox} preserveAspectRatio="xMidYMid meet" className={cn('h-full w-full bg-bg', tone.text)} aria-hidden>
        <defs>
          <pattern id={grid} width={layout.gridSize} height={layout.gridSize} patternUnits="userSpaceOnUse">
            <circle cx={1} cy={1} r={layout.gridSize / 14} className="fill-line" fillOpacity={0.5} />
          </pattern>
        </defs>
        <rect x="-100000" y="-100000" width="200000" height="200000" fill={`url(#${grid})`} />
        {layout.wires.map((w) => (
          <path key={w.id} d={w.d} fill="none" stroke="currentColor" strokeOpacity={0.55} strokeWidth={5} />
        ))}
        {board.nodes.map((n) => {
          const entry = n.id === board.entryNodeId
          return (
            <g key={n.id}>
              <rect x={n.x} y={n.y} width={NODE_W} height={NODE_H} className="fill-panel" stroke="currentColor" strokeOpacity={entry ? 1 : 0.6} strokeWidth={entry ? 6 : 3} />
              <rect x={n.x} y={n.y} width={NODE_W} height={18} fill="currentColor" fillOpacity={entry ? 0.85 : 0.4} />
              {titles && (
                <text x={n.x + 14} y={n.y + 58} className="fill-ink font-ui" fontSize={26}>
                  {n.title.length > 14 ? `${n.title.slice(0, 13)}…` : n.title}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <BoardBadge kind={kind} short className="pointer-events-none absolute bottom-1 right-1 tone-panel-90" />
    </div>
  )
})
