import { noteFailure } from '../../store/problems'
import { scriptSdkParts } from './scriptSdkParts'

import.meta.glob('./parts/*.ts', { eager: true })

/** What a Module's script is given: every part's names, registering under `ownerId`. */
export type ScriptSdk = Readonly<Record<string, unknown>> & { readonly ownerId: string }

export function scriptSdk(ownerId: string): ScriptSdk {
  const sdk: Record<string, unknown> = {}
  for (const part of scriptSdkParts.list()) {
    for (const [name, value] of Object.entries(part.offer(ownerId))) {
      if (name in sdk) noteFailure('extensions', `Script SDK part "${part.id}" offers "${name}" again`)(new Error(`"${name}" is already offered by another part.`))
      else sdk[name] = value
    }
  }
  return { ...sdk, ownerId }
}

/** Takes back everything `ownerId` registered through any part. */
export function clearScriptOwner(ownerId: string): void {
  for (const part of scriptSdkParts.list()) part.clear(ownerId)
}
