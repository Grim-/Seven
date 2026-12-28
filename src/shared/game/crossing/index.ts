// Every file in destinations/ registers one kind of destination.
import.meta.glob('./destinations/*.ts', { eager: true })

export { CrossingError, Destination, cleanDestination, destinationClass, destinationClasses, destinationOf, repointDestination, type DestinationClass, type DestinationContext, type DestinationRecord, type Landing } from './Destination'
export { cleanCameFrom, placeInPlay, visitOf, wayAfter, wayBack, whereIs, type CameFrom } from './cameFrom'
export type { Crossed, CrossedPerson, Crossing, CrossingEnd, CrossingResult, Held, Refused } from './Crossing'
