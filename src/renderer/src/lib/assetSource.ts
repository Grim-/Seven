import { parseSpriteRef } from '@shared/spriteAtlas'
import { noteFailure } from '../store/problems'
import { engine, main } from './ipc'
import { assetUrl, useData } from '../store/data'

export function assetUrlOf(id: string): Promise<string | null> {
  if (!id) return Promise.resolve(null)
  if (id.startsWith('data:')) return Promise.resolve(id)
  const { assetId } = parseSpriteRef(id)
  if (!assetId) return Promise.resolve(null)
  return engine('data.assets.find', { id: assetId }).then(
    (a) => {
      if (!a) return null
      useData.getState().onAsset(a.id, a)
      return assetUrl(a)
    },
    (err: unknown) => (noteFailure('files', `Could not look up file ${id}`)(err), null)
  )
}

const VECTOR = /svg/i
const VECTOR_SIZE = 1024
const VECTOR_MAX = 4096

function dataUrlOf(bytes: Uint8Array, mime: string): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return `data:${mime};base64,${btoa(binary)}`
}

async function drawToBitmap(src: string): Promise<ImageBitmap | null> {
  const img = new Image()
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('That picture could not be drawn.'))
    img.src = src
  })
  const natural = Math.max(img.naturalWidth, img.naturalHeight)
  const scale = natural > 0 ? Math.min(1, VECTOR_MAX / natural) : 0
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale) || VECTOR_SIZE)
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale) || VECTOR_SIZE)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return createImageBitmap(canvas)
}

async function bitmapOf(
  bytes: Uint8Array<ArrayBuffer>,
  mime: string,
): Promise<ImageBitmap | null> {
  if (!VECTOR.test(mime)) {
    try {
      return await createImageBitmap(new Blob([bytes], { type: mime }))
    } catch {
      // Drawn through an <img> below instead.
    }
  }
  return drawToBitmap(dataUrlOf(bytes, mime))
}

export async function readImage(id: string): Promise<ImageBitmap | null> {
  if (!id) return null
  if (id.startsWith('data:')) {
    try {
      if (VECTOR.test(id.slice(5, id.indexOf(';')))) return await drawToBitmap(id)
      const res = await fetch(id)
      return await createImageBitmap(await res.blob())
    } catch (err) {
      noteFailure('files', 'Could not read an embedded picture')(err)
      return null
    }
  }
  const { assetId } = parseSpriteRef(id)
  if (!assetId) return null
  const found = await main('assets.readImage', { id: assetId })
  if (!found) return null
  try {
    return await bitmapOf(found.bytes, found.mime)
  } catch (err) {
    noteFailure('files', 'Could not read a picture')(err)
    return null
  }
}
