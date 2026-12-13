import type { MapData } from '@shared/maps'
import { engine, main } from '../../lib/ipc'

export async function chooseMapFile(): Promise<string | null> {
  const readers = await engine('maps.readers')
  return main('dialog.openFile', { filters: readers.map((r) => ({ name: r.label, extensions: r.extensions })) })
}

export async function importMapFile(into: string | null, file?: string): Promise<MapData | null> {
  const path = file ?? await chooseMapFile()
  return path ? engine('maps.import', { path, map: into }) : null
}
