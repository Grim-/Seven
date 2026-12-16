import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { StampNodeDef } from '../kinds/StampNodeDef'

export class BlobStampNode extends StampNodeDef {
  readonly id = 'stamp_blob'
  readonly label = 'Blob Stamp'
  readonly order = 30
  readonly shape = 'blob'
  readonly does = 'A rough, rounded blob: an island, a pond, a clearing.'
}

registerMapNode(new BlobStampNode())
