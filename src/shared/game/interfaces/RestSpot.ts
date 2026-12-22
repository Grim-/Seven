import { hasMethods } from './hasMethods'

/** What resting at a spot costs and gives. */
export interface RestTerms {
  allowLong: boolean
  costGold: number
  setsRespawn: boolean
  wellRestedBuff: string
  safe: boolean
}

/** Somewhere to rest, on its own terms (a camp site, a safe inn). */
export interface RestSpot {
  restTerms(): RestTerms
}

export const isRestSpot = <T>(value: T): value is T & RestSpot => hasMethods(value, 'restTerms')

/** Resting with no spot to set terms: free, safe, long rests allowed, and it becomes the respawn point. */
export const OPEN_REST: RestTerms = { allowLong: true, costGold: 0, setsRespawn: true, wellRestedBuff: '', safe: true }
