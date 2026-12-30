import type { AssetMeta } from '@shared/types'

const MOST = 3

/** The first few pictures inside each folder, however deep, so a folder can show what it holds. `foldersOver` gives a folder and those it is in. */
export function folderPictures(files: AssetMeta[], foldersOver: (folder: string) => string[]): Map<string, string[]> {
  const out = new Map<string, string[]>()
  const chains = new Map<string, string[]>()
  for (const file of files) {
    if (file.kind !== 'image' || !file.parent) continue
    let chain = chains.get(file.parent)
    if (!chain) chains.set(file.parent, (chain = foldersOver(file.parent)))
    for (const folder of chain) {
      const held = out.get(folder)
      if (!held) out.set(folder, [file.id])
      else if (held.length < MOST) held.push(file.id)
    }
  }
  return out
}
