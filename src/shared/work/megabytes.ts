/** What work that moves bytes counts in: megabytes, to a tenth. */
export const MEGABYTES = 'MB'

/** `bytes` in megabytes, to a tenth (the count work that moves bytes reports). */
export const megabytes = (bytes: number): number => Math.round(bytes / 104857.6) / 10
