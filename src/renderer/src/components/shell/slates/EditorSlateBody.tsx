import { useCallback, useEffect } from 'react'
import { PenLine } from 'lucide-react'
import { useEditorSlates } from '../../../store/editorSlates'
import { useScreenSlates } from '../../../store/screenSlates'
import { registerSlateBody, type SlateBodyProps } from './registry'

function EditorSlateBody({ slate }: SlateBodyProps) {
  const claimed = useEditorSlates((s) => Boolean(s.claimed[slate.id]))
  const mount = useEditorSlates((s) => s.mount)
  const ref = useCallback((el: HTMLDivElement | null) => mount(slate.id, el), [mount, slate.id])

  useEffect(() => {
    if (!claimed) useScreenSlates.getState().close(slate.id)
  }, [claimed, slate.id])

  return <div ref={ref} data-roomy="off" className="flex h-full min-h-0 flex-1 flex-col" />
}

registerSlateBody('editor', { tag: 'EDIT', icon: <PenLine />, Body: EditorSlateBody })
