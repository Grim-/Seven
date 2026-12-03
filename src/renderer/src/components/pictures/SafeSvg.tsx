import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { assetUrl, useAsset } from '../../store/data'
import { fitSvg, loadSafeSvg } from '../../lib/safeSvg'
import { MissingFile } from './MissingFile'

export function SafeSvg({ id, usedBy, className }: { id: string; usedBy?: string; className?: string }) {
  const asset = useAsset(id, usedBy)
  const url = asset ? assetUrl(asset) : ''
  const host = useRef<HTMLDivElement>(null)
  const [markup, setMarkup] = useState<DocumentFragment | null>(null)

  useEffect(() => {
    setMarkup(null)
    if (!url) return
    let live = true
    void loadSafeSvg(url).then((m) => {
      if (live) setMarkup(m)
    })
    return () => {
      live = false
    }
  }, [url])

  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' })
    root.replaceChildren(...(markup ? [fitSvg(markup)] : []))
  }, [markup])

  if (asset === null) return <MissingFile label="Missing SVG" className={className} />
  return <div ref={host} className={className} />
}
