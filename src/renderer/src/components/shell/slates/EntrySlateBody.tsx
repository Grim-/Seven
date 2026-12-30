import { FileText } from 'lucide-react'
import { splitLink } from '@shared/text'
import { presentOf } from '../../../registries/kinds'
import { entryMenuAt } from '../../../views/data/entryMenu'
import { EntryPicture } from '../../entries/EntryPicture'
import { EmptyState } from '../../ui'
import { registerSlateBody, type SlateBodyProps } from './registry'

function refOf(slate: SlateBodyProps['slate']): { kind: string; id: string; part: string } | null {
  const ref = typeof slate.body.ref === 'string' ? slate.body.ref : ''
  const split = splitLink(ref)
  if (!split.kind || !split.ref) return null
  return { kind: split.kind, id: split.ref, part: typeof slate.body.part === 'string' ? slate.body.part : (split.part ?? '') }
}

function EntryBody({ slate }: SlateBodyProps) {
  const at = refOf(slate)
  if (!at) return <EmptyState title="Nothing here">This slate has lost what it was showing.</EmptyState>
  const { Slate } = presentOf(at.kind)
  if (!Slate) return <EmptyState title="Can't show this">Seven has nothing that shows a {at.kind}.</EmptyState>
  return (
    <div className="h-full overflow-y-auto">
      <Slate kind={at.kind} id={at.id} part={at.part} mode="slate" />
    </div>
  )
}

function Picture({ slate }: SlateBodyProps) {
  const at = refOf(slate)
  return at && <EntryPicture kind={at.kind} id={at.id} fallback={<FileText className="m-auto h-full w-5 text-accent" />} />
}

registerSlateBody('entry', {
  tag: 'ENTRY',
  icon: <FileText />,
  Body: EntryBody,
  Picture,
  onMenu: (e, slate, extra) => {
    const at = refOf(slate)
    if (!at) return
    entryMenuAt(e, at.kind, at.id, slate.title, extra)
  }
})
