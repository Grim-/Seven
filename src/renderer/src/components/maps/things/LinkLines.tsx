import type { MouseEvent } from 'react'
import type { Wire } from '@shared/maps'
import type { Bounds } from '@shared/shapes'
import { boxSvg } from '../../space/boxFrame'
import { useViewZoom } from '../../space/viewZoom'
import type { MapThing } from './registry'

const centre = (t: MapThing) => ({ x: t.bounds.x + t.bounds.w / 2, y: t.bounds.y + t.bounds.h / 2 })

export function LinkLines({ area, links, things, label, onMenu }: { area: Bounds; links: Wire[]; things: MapThing[]; label?: (link: Wire) => string; onMenu?: (e: MouseEvent, link: Wire) => void }) {
  const zoom = useViewZoom()
  const at = new Map(things.map((t) => [t.key, t]))
  const w = 2 / zoom
  const lanes = new Map<string, Wire[]>()
  const pair = (wire: Wire) => JSON.stringify([wire.from, wire.to].sort())
  for (const wire of links) {
    const key = pair(wire)
    const lane = lanes.get(key) ?? []
    lane.push(wire)
    lanes.set(key, lane)
  }
  return (
    <svg {...boxSvg(area)} className="pointer-events-none absolute z-[34] overflow-visible">
      <defs>
        <marker id="link-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" className="fill-accent" />
        </marker>
      </defs>
      {links.map((link) => {
        const from = at.get(link.from)
        const to = at.get(link.to)
        if (!from || !to) return null
        const a = centre(from)
        const b = centre(to)
        const text = label?.(link) ?? ''
        const lane = lanes.get(pair(link))!
        const offset = (lane.indexOf(link) - (lane.length - 1) / 2) * 18 / zoom
        const x = (a.x + b.x) / 2
        const y = (a.y + b.y) / 2 + offset
        const curve = 'M' + a.x + ',' + a.y + ' Q' + x + ',' + (y + offset) + ' ' + b.x + ',' + b.y
        return (
          <g key={link.id} data-keep onContextMenu={onMenu && ((e) => onMenu(e, link))} className="pointer-events-auto">
            <path d={curve} fill="none" strokeWidth={w * 6} className="stroke-transparent" />
            <path d={curve} fill="none" strokeWidth={w} strokeDasharray={`${6 / zoom} ${4 / zoom}`} markerEnd="url(#link-arrow)" className="stroke-accent" />
            {text && (
              <text x={x} y={y - 6 / zoom} fontSize={11 / zoom} textAnchor="middle" className="fill-accent font-ui">
                {text}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
