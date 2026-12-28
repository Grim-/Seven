import.meta.glob('./presentations/*.ts', { eager: true })
import.meta.glob('./defs/*.ts', { eager: true })

export { useDiegeticViews } from './diegeticViewStore'
export { openPieceView, pieceViewIcon } from './openPieceView'
export { pieceViewRegistry, registerPieceView, type OpenedPieceView, type PieceViewWhere, type RegisteredPieceView } from './registry'
export { registerViewPresentation, ViewPresentation, viewPresentationRegistry } from './ViewPresentation'
