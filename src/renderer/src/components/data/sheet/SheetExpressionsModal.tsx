import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { CharacterExpressionMedia, CharacterSheet, ImagePromptContext } from '@shared/types'
import { useEscapeLayer } from '../../../lib/escape'
import { CharacterStudioView } from './CharacterStudioView'

/**
 * Workspace-bounded portal wrapper opening the full Character Studio strictly inside
 * `<main id="seven-main-workspace">` (NEVER covering `TitleBar` or `Taskbar` main nav bar).
 */
export function SheetExpressionsModal({
  open,
  sheetId,
  sheet,
  title,
  baseImage,
  portraitFlipX,
  portraitFlipY,
  expressions,
  onToggleBaseFlipX,
  onToggleBaseFlipY,
  onChangeExpressions,
  renderSheetPanel,
  onClose
}: {
  open: boolean
  sheetId?: string | null
  sheet?: CharacterSheet | null
  title: string
  baseImage: string | null
  portraitFlipX?: boolean
  portraitFlipY?: boolean
  expressions: Record<string, CharacterExpressionMedia>
  context?: ImagePromptContext | null
  onToggleBaseFlipX: () => void
  onToggleBaseFlipY: () => void
  onChangeExpressions: (next: Record<string, CharacterExpressionMedia>) => void
  renderSheetPanel?: (s: CharacterSheet) => ReactNode
  onClose: () => void
}) {
  useEscapeLayer(open, onClose)
  if (!open) return null
  const workspaceHost = typeof document !== 'undefined' ? document.getElementById('seven-main-workspace') : null
  if (!workspaceHost) return null

  const syntheticSheet: CharacterSheet | null = sheet
    ? {
        ...sheet,
        title,
        image: baseImage,
        portraitFlipX,
        portraitFlipY,
        expressions
      }
    : null

  return createPortal(
    <div className="absolute inset-0 z-[50] flex flex-col overflow-hidden bg-bg">
      <CharacterStudioView
        initialSheetId={sheetId ?? sheet?.id ?? null}
        externalSheet={syntheticSheet}
        onExternalUpdate={(patch) => {
          if (patch.portraitFlipX !== undefined && patch.portraitFlipX !== Boolean(portraitFlipX)) {
            onToggleBaseFlipX()
          }
          if (patch.portraitFlipY !== undefined && patch.portraitFlipY !== Boolean(portraitFlipY)) {
            onToggleBaseFlipY()
          }
          if (patch.expressions !== undefined) {
            onChangeExpressions(patch.expressions)
          }
        }}
        renderSheetPanel={renderSheetPanel}
        onClose={onClose}
      />
    </div>,
    workspaceHost
  )
}
