import { avatarSizeOf, type TreatmentEntry } from '@shared/avatars'
import { asFlag, asNumber, asText, posedValue, themedColor } from '../posedValues'
import type { AvatarSignals } from '../signals'
import { treatmentStyle } from './styles'
import { treatmentDrive } from './treatmentMath'
import { poseFor, shownAt } from './TreatmentStack'
import './styles/register'

export function elementTreatments(entries: TreatmentEntry[], s: AvatarSignals, time: number, px: number, idPrefix: string): { filter: string; defs: string } {
  const size = avatarSizeOf(px)
  const filters: string[] = []
  const defs: string[] = []
  for (const entry of entries) {
    const style = treatmentStyle(entry.type)
    if (!style || !shownAt(entry, size)) continue
    const pose = poseFor(entry, s)
    const read = (name: string) => posedValue(entry.settings, entry.poses, name, pose)
    if (!asFlag(read('on'))) continue
    const mix = asNumber(read('mix'))
    if (mix <= 0) continue
    const out = style({
      id: `${idPrefix}-${entry.key}`,
      time,
      size: px,
      signals: s,
      mix,
      drive: treatmentDrive(asNumber(read('reacts')), s),
      num: (name) => asNumber(read(name)),
      flag: (name) => asFlag(read(name)),
      color: (name) => themedColor(asText(read(name)), s.colors)
    })
    if (out.filter) filters.push(out.filter)
    if (out.defs) defs.push(out.defs)
  }
  return { filter: filters.join(' '), defs: defs.join('') }
}
