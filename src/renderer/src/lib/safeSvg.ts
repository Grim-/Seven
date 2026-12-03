import DOMPurify from 'dompurify'
import { noteFailure } from '../store/problems'

const done = new Map<string, DocumentFragment>()
const loading = new Map<string, Promise<DocumentFragment | null>>()

export function sanitizeSvg(text: string): DocumentFragment {
  return DOMPurify.sanitize(text, { USE_PROFILES: { svg: true, svgFilters: true }, RETURN_DOM_FRAGMENT: true })
}

export function loadSafeSvg(url: string): Promise<DocumentFragment | null> {
  const ready = done.get(url)
  if (ready) return Promise.resolve(ready)
  let job = loading.get(url)
  if (!job) {
    job = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.text()
      })
      .then((text) => {
        const markup = sanitizeSvg(text)
        done.set(url, markup)
        return markup
      })
      .catch((err: unknown) => {
        noteFailure('files', 'Could not read an SVG file')(err)
        return null
      })
      .finally(() => loading.delete(url))
    loading.set(url, job)
  }
  return job
}

export function fitSvg(markup: DocumentFragment): DocumentFragment {
  const copy = markup.cloneNode(true) as DocumentFragment
  const svg = copy.querySelector('svg')
  if (!svg) return copy
  const w = parseFloat(svg.getAttribute('width') ?? '')
  const h = parseFloat(svg.getAttribute('height') ?? '')
  if (!svg.hasAttribute('viewBox') && w > 0 && h > 0) svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
  svg.setAttribute('width', '100%')
  svg.setAttribute('height', '100%')
  return copy
}
