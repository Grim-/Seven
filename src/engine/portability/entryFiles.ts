import crypto from 'node:crypto'
import zlib from 'node:zlib'
import { isEntryFileName, type CarriedFiles, type EntryFiles } from '../library/packing'
import type { ZipReader, ZipWriter } from './archive'

const IV = 12
const TAG = 16

/** Where an entry's file is kept in a bundle: under its entry's place in the list, sealed or as JSON. */
const entryFilePath = (index: number, name: string, sealed: boolean) => `entries/${index}/${name}${sealed ? '.s7' : '.json'}`

/** A key that seals each entry file of a locked bundle; it travels only inside the bundle's sealed payload. */
export const newFileKey = (): Buffer => crypto.randomBytes(32)

function sealFile(key: Buffer, plain: Buffer): Buffer {
  const iv = crypto.randomBytes(IV)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const body = Buffer.concat([cipher.update(plain), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body])
}

function unsealFile(key: Buffer, sealed: Buffer, what: string): Buffer {
  if (sealed.length < IV + TAG) throw new Error(`${what} in the bundle is damaged.`)
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, sealed.subarray(0, IV))
  decipher.setAuthTag(sealed.subarray(IV, IV + TAG))
  return Buffer.concat([decipher.update(sealed.subarray(IV + TAG)), decipher.final()])
}

/**
 * Writes each entry's files into a bundle a file at a time (each read from its entry only as it is written, then let
 * go); with `key` (a locked bundle) each is sealed with it.
 */
export function writeEntryFiles(zip: ZipWriter, files: ReadonlyMap<number, EntryFiles>, key: Buffer | null): void {
  for (const [index, entry] of files) {
    for (const name of entry.names()) {
      if (!isEntryFileName(name)) throw new Error(`An entry's file can't be named ${name}.`)
      const json = Buffer.from(JSON.stringify(entry.read(name) ?? null), 'utf8')
      if (key) zip.add(entryFilePath(index, name, true), sealFile(key, zlib.deflateRawSync(json)), false)
      else zip.add(entryFilePath(index, name, false), json)
    }
  }
}

/** The files each entry of a bundle came with, each read from the bundle (and unsealed with `key`) only when asked for. */
export function entryFilesIn(zip: ZipReader, key: Buffer | null): (index: number) => CarriedFiles {
  return (index) => (name) => {
    if (!isEntryFileName(name)) return undefined
    const raw = zip.read(entryFilePath(index, name, Boolean(key)))
    if (!raw) return undefined
    if (!key) return JSON.parse(raw.toString('utf8')) as unknown
    const json = zlib.inflateRawSync(unsealFile(key, raw, name), { maxOutputLength: Math.max(1, zip.left()) })
    zip.spend(json.length)
    return JSON.parse(json.toString('utf8')) as unknown
  }
}
