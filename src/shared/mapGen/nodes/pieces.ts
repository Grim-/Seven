import { labelPieces, Pieces } from 'agent_map_gen'
import { partOfIo, sharedArea, type AreaInputs, type GraphNodeIO } from '@shared/graphTypes'
import { fieldsIn, keptToMap, passChunks, passChunksOver } from './passes'

/** The pieces of each field of input `port` where `inside` holds, over all of the map, gathered a pass chunk at a time. */
export async function gatherPieces(io: GraphNodeIO, read: AreaInputs, port: string, inside: (v: number) => boolean): Promise<Map<string, Pieces>> {
  const { width, height } = io.extent
  const kept = new Map<string, Pieces>()
  for (const area of passChunks(width, height)) {
    for (const [key, values] of await fieldsIn(read, port, area)) {
      let pieces = kept.get(key)
      if (!pieces) kept.set(key, (pieces = new Pieces(width, height)))
      const { labels, count } = labelPieces(values, area.columns, area.rows, inside)
      pieces.add(area, labels, count)
    }
  }
  return kept
}

/**
 * Each cell of the part `io` works out, given the piece it is in (-1 outside every piece) of field `key` of input
 * `port`: the pass chunks the part touches are read and labelled as `gatherPieces` labelled them.
 */
export async function eachPieceCell(io: GraphNodeIO, read: AreaInputs, port: string, inside: (v: number) => boolean, key: string, pieces: Pieces, at: (i: number, piece: number) => void): Promise<void> {
  const { width, height } = io.extent
  const part = partOfIo(io)
  for (const raw of passChunksOver(part)) {
    const chunk = keptToMap(raw, width, height)
    const both = sharedArea(chunk, part)
    const values = (await fieldsIn(read, port, chunk)).get(key)
    if (!values || !both) continue
    const { labels } = labelPieces(values, chunk.columns, chunk.rows, inside)
    for (let r = both.row; r < both.row + both.rows; r++) {
      for (let c = both.column; c < both.column + both.columns; c++) at((r - io.row) * io.width + c - io.column, pieces.pieceOf(chunk, labels[(r - chunk.row) * chunk.columns + c - chunk.column]))
    }
  }
}
