import os from 'node:os'
import path from 'node:path'

export const dataRoot = process.env.SEVEN_HOME || path.join(os.homedir(), '.seven')

export const paths = {
  root: dataRoot,
  models: path.join(dataRoot, 'models.json'),
  agents: path.join(dataRoot, 'agents'),
  sessions: path.join(dataRoot, 'sessions'),
  caches: path.join(dataRoot, 'caches'),
  data: path.join(dataRoot, 'data')
}
