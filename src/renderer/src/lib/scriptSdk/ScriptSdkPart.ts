import type { RegisteredExtension } from '@shared/extensions/registry'

/** One piece of what a Module's script gets: the names it offers, registering under the script's owner. */
export interface ScriptSdkPart extends RegisteredExtension {
  readonly id: string
  /** The classes and `register…` functions a script calls, each registering under `ownerId`. */
  offer(ownerId: string): Readonly<Record<string, unknown>>
  /** Takes back everything `ownerId` registered through this part. */
  clear(ownerId: string): void
}
