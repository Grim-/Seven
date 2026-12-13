import { reportError } from '../util/report'

/** Surface rejected writes in Problems and propagate the same failure to the caller. */
export function validateMapWrite<T>(what: string, validate: () => T): T {
  try {
    return validate()
  } catch (error) {
    reportError('error', 'maps', error, what)
    throw error
  }
}
