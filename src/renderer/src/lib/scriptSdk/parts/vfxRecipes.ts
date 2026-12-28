import { registerVfxRecipe, VfxRecipeDef, vfxRecipeRegistry } from '@shared/extensions/vfx/recipes'
import { scriptSdkParts } from '../scriptSdkParts'

/** Ready-made VFX prefabs, written as their graph; listed in the VFX Studio's Recipes and played by id. */
scriptSdkParts.register(
  {
    id: 'vfxRecipes',
    offer: (ownerId) => ({ VfxRecipeDef, registerVfxRecipe: (def: VfxRecipeDef) => registerVfxRecipe(def, ownerId) }),
    clear: (ownerId) => void vfxRecipeRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
