import type { ModuleFactory } from '../../engine/modules/sdk'

/**
 * The VFX Studio and Sprite Library live behind this module so they can be turned off. It adds no
 * agent tools of its own; what it carries is the views.
 */
const factory: ModuleFactory = (sdk) =>
  class extends sdk.ToolModule {
    define(): void {}
  }

export default factory
