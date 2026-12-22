/** A class offered by a clutch trigger, waiting for the player or agent to accept or dismiss it. */
export interface PendingClassUnlock {
  classId: string
  label: string
  signal: string
  prompt: string
  triggeredAt: number
}
