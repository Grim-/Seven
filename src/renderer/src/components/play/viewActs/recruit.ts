import { bringHere } from '../bringHere'
import { noteMisfits } from '../misfits'
import { registerViewAct, spotBeside } from './registry'

/** Someone playing in another save: asks before moving them. */
registerViewAct('recruit', async (data, { host, token }) => {
  const sheet = String(data.sheet ?? '')
  if (sheet && (await bringHere(host.world, sheet))) await host.stand(sheet, spotBeside(host, token))
})

registerViewAct('recruited', (data) => noteMisfits(String(data.sheet ?? ''), String(data.name ?? '')))
