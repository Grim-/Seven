import { registerVfxSprite, vfxSpriteRegistry, type VfxSpriteGeneratorDef } from '../../../vfx/sprites/registry'
import { VfxTextureCache } from '../../../vfx/VfxTextureCache'
import { scriptSdkParts } from '../scriptSdkParts'

scriptSdkParts.register(
  {
    id: 'vfxSprites',
    offer: (ownerId) => ({
      registerVfxSprite: (def: VfxSpriteGeneratorDef) => {
        const dispose = registerVfxSprite(def, ownerId)
        VfxTextureCache.invalidateProcedural(def.id)
        return () => {
          dispose()
          VfxTextureCache.invalidateProcedural(def.id)
        }
      }
    }),
    clear: (ownerId) => void vfxSpriteRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
