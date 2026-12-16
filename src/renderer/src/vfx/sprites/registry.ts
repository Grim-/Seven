import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'

export interface VfxSpriteGeneratorDef extends RegisteredExtension {
  readonly label: string
  readonly category: string
  readonly draw: (ctx: CanvasRenderingContext2D, size: number) => void
}

export const vfxSpriteRegistry = new ExtensionRegistry<VfxSpriteGeneratorDef>('vfx.sprites')

export function registerVfxSprite(def: VfxSpriteGeneratorDef, ownerId?: string): () => void {
  return vfxSpriteRegistry.register(def, ownerId)
}

export function resolveVfxSprite(id: string): VfxSpriteGeneratorDef | null {
  return vfxSpriteRegistry.get(id) ?? null
}
