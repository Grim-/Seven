import { recipeFileKinds } from '../recipeFiles'
import { scriptFileKinds } from '../scriptFiles'

/** Every contribution kind declares itself in one file of `defs/`. */
import.meta.glob('./defs/*.ts', { eager: true })

/** Every key a manifest may list: the script kinds, then each recipe format. */
export const contributionKinds = (): string[] => [...scriptFileKinds.list().map((k) => k.id), ...recipeFileKinds.list().map((k) => k.id)]
