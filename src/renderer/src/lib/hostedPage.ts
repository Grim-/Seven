import { useEffect, useState } from 'react'
import { errorText } from './format'
import { main } from './ipc'

/** The address a sandboxed frame loads some HTML from, null until it is ready (or when there is none). */
export function useHostedPage(html: string | null, network = false): { src: string | null; error: string | null } {
  const [page, setPage] = useState<{ src: string | null; error: string | null }>({ src: null, error: null })
  useEffect(() => {
    if (html === null) return
    let live = true
    main('present.page', { html, network })
      .then((token) => live && setPage({ src: `seven-widget://page/${token}`, error: null }))
      .catch((err) => live && setPage({ src: null, error: errorText(err) }))
    return () => {
      live = false
    }
  }, [html, network])
  return page
}
