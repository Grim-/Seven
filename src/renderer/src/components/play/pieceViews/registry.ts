import type { LucideIcon } from 'lucide-react'
import { ExtensionRegistry } from '@shared/extensions/registry'
import type { PieceView } from '@shared/game/views'
import type { ObjectLayerData } from '@shared/maps'

/** Where a diegetic view was opened from: a placed map object or a held/innate/being host. */
export type PieceViewWhere =
  | {
      kind: 'object'
      world: string
      mapId: string
      object: ObjectLayerData
      character: string | null
    }
  | {
      kind: 'held'
      name: string
      body: string
      sheet?: string
      image?: string | null
    }

/** Live context handed to a diegetic view presentation and its registered handler. */
export interface OpenedPieceView<TView extends PieceView = PieceView> {
  readonly view: TView
  readonly where: PieceViewWhere
  readonly hostName: string
  readonly hostImage: string | null
}

/** Play-side registration for one `PieceView.kind` (keyed by view kind, never by piece class). */
export interface RegisteredPieceView<TView extends PieceView = PieceView> {
  readonly id: string
  readonly icon: LucideIcon
  /** Play window ID when presented via the `window` presentation. */
  readonly screenId?: string
  readonly defaultSize?: { w: number; h: number }
  /** Direct stage/overlay opener when presented via `stage` or `overlay`. */
  readonly open?: (opened: OpenedPieceView<TView>) => void
}

export const pieceViewRegistry = new ExtensionRegistry<RegisteredPieceView>('piece view')

export function registerPieceView<TView extends PieceView>(def: RegisteredPieceView<TView>, owner?: string): () => void {
  return pieceViewRegistry.register(def as unknown as RegisteredPieceView, owner)
}
