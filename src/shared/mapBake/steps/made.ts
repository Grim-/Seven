import { MadeStream } from '../../mapGen/storedMap'
import { withCompletePart } from '../../mapLayers/storedChunks'
import { changeBakedLayer, generatorInput, registerBakeStep, type BakeInput, type BakeState } from '../registry'

/** Per bake, what the generator made, kept by chunk as the chunks are baked. */
const streams = new WeakMap<BakeInput, MadeStream>()

function streamOf(state: BakeState): MadeStream {
  const stream = streams.get(generatorInput(state))
  if (!stream) throw new Error(`The made map of ${state.map.name} is baked before its outline.`)
  return stream
}

/**
 * What the generator made, kept exactly with the map layer it was baked into, a chunk at a time; the old one goes. The
 * outline as made so far goes with every chunk (each batch is saved with it, and its chunks must fit it), whole once
 * every chunk is.
 */
registerBakeStep({
  id: 'made',
  label: 'Made map',
  reads: ['generated'],
  makes: ['made'],
  outline: (state) => {
    const input = generatorInput(state)
    streams.set(input, new MadeStream({ width: input.generated.width, height: input.generated.height }))
    return changeBakedLayer(state, ({ made: _old, ...rest }) => rest)
  },
  chunk: (state, layer, chunk) => {
    const part = chunk.generated()
    const stream = streamOf(state)
    chunk.put(layer.id, withCompletePart(chunk.part(layer.id), 'made', stream.chunk({ column: part.column, row: part.row, made: part.result }, chunk.key)))
    const outline = stream.outline()
    return outline && layer.made !== outline ? changeBakedLayer(state, (l) => ({ ...l, made: outline })) : state
  },
  finish: (state) => {
    const input = generatorInput(state)
    const outline = streamOf(state).outline()
    streams.delete(input)
    return outline ? changeBakedLayer(state, (layer) => ({ ...layer, made: outline })) : state
  }
})
