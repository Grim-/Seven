import { BookOpen, X } from 'lucide-react'
import { Markdown } from '../../chat/Markdown'
import { AssetMedia } from '../../pictures/AssetMedia'
import { useEscapeLayer } from '../../../lib/escape'
import type { LorePlatePayload } from '../state/playModeStore'

/**
 * Clean, spacious, readable in-Play reading plate for map objects linked to lore/handouts.
 * Keeps the player 100% inside Play View — never redirects to the Data tab.
 */
export function LorePlateModal({
  payload,
  onClose
}: {
  payload: LorePlatePayload
  onClose: () => void
}) {
  useEscapeLayer(true, onClose)

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-scrim/65 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[min(84vh,740px)] w-[min(760px,calc(100vw-3rem))] flex-col overflow-hidden border border-line/70 tone-panel-95 font-ui shadow-2xl">
        <header className="flex shrink-0 items-center justify-between border-b border-line/55 tone-well-80 px-5 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="h-4 w-4 shrink-0 text-accent" />
            <div className="flex flex-col min-w-0">
              <span className="truncate text-[15px] font-bold text-ink">{payload.title}</span>
              {payload.subtitle && (
                <span className="font-label text-[9.5px] caps-5 text-dim">{payload.subtitle}</span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Close [Esc]"
            className="flex h-7 w-7 items-center justify-center border border-line/45 text-dim hover:border-line hover:text-ink cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {payload.image && (
            <div className="mb-4 max-h-64 overflow-hidden border border-line/50 tone-well-70">
              {payload.image.startsWith('data:') ? (
                <img src={payload.image} alt={payload.title} className="max-h-64 w-full object-contain" />
              ) : (
                <AssetMedia id={payload.image} className="max-h-64 w-full object-contain" />
              )}
            </div>
          )}
          <div className="mx-auto max-w-[66ch] font-body text-[14px] leading-[1.72] text-ink">
            <Markdown text={payload.markdown || 'Nothing is written here.'} />
          </div>
        </div>
      </div>
    </div>
  )
}
