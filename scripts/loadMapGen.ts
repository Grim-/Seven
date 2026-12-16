/** Loads Seven's map generator (materials, Biomes, nodes, recipes) outside Vite, for test scripts. */
import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '../src/shared/mapGen')

export async function loadMapGen(): Promise<void> {
  await import('../src/shared/mapGen/registerGenerators')
  await import('../src/shared/mapGen/mapPartWriter')
  await import('../src/shared/mapGen/recipeLibrary')
  for (const folder of ['materials', 'biomes', 'nodes/defs', 'recipes']) {
    for (const file of readdirSync(join(root, folder)).filter((f) => f.endsWith('.ts')).sort()) await import(pathToFileURL(join(root, folder, file)).href)
  }
}
