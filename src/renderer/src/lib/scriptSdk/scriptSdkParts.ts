import { ExtensionRegistry } from '@shared/extensions/registry'
import type { ScriptSdkPart } from './ScriptSdkPart'

/** Every registry a Module's script can add to; each is one file in `parts/`. */
export const scriptSdkParts = new ExtensionRegistry<ScriptSdkPart>('scriptSdkParts')
