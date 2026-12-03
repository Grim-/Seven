import { Modal, Textarea } from '../../ui'

export function FrameTextModal({ open, title, text, onText, onClose }: { open: boolean; title: string; text: string; onText: (text: string) => void; onClose: () => void }) {
  return (
    <Modal open={open} title={title} onClose={onClose} wide bodyClassName="grid min-h-[60vh] grid-cols-2 gap-3 p-3 tablet:grid-cols-1">
      <Textarea mono autoFocus wrap="off" spellCheck={false} value={text} onChange={(e) => onText(e.target.value)} className="h-full min-h-[40vh] resize-none overflow-auto whitespace-pre leading-[1.15]" />
      <div className="flex min-h-[40vh] items-center justify-center overflow-auto border border-line tone-well-60 p-3">
        <pre className="font-mono font-bold leading-[1.15] text-accent">{text}</pre>
      </div>
    </Modal>
  )
}
