import { SVG_RENDERER, type Avatar } from '@shared/avatars'
import { frameMedia, frameText, type FrameEntry, type SettingValue } from '@shared/settingSpec'
import { SafeSvg } from '../../pictures/SafeSvg'
import { registerAvatarElement } from '../drawers'
import { ElementAvatar, type ElementView } from '../ElementAvatar'
import { asNumber, asText, posedValue } from '../posedValues'
import { ScanLine } from '../ScanLine'
import type { SignalSource } from '../signals'
import { useFrameIndex, useGlance } from '../useFrameCycle'

const USED_BY = 'An agent avatar'

const framesOf = (v: SettingValue | undefined): FrameEntry[] => (Array.isArray(v) ? v : [])

function SvgLook({ avatar, view }: { avatar: Avatar; view: ElementView }) {
  const read = (name: string) => posedValue(avatar.settings, avatar.poses, name, view.pose)
  const frames = framesOf(read('frames'))
  const index = useFrameIndex(frames.length, asNumber(read('speed')), view.pose ?? '')
  const blinks = view.pose ? [] : framesOf(avatar.settings.blinks)
  const glance = useGlance(blinks.length, asNumber(avatar.settings.blinkEvery), asNumber(avatar.settings.blinkFor), !view.pose)
  const entry = glance !== null ? blinks[glance] : (frames[index] ?? null)
  const media = (entry ? frameMedia(entry) : '') || asText(read('picture')) || asText(avatar.settings.picture)
  const caption = entry ? frameText(entry).trim() : ''
  const scan = asNumber(read('scan'))
  return (
    <div className="relative h-full w-full [container-type:size]">
      {media && <SafeSvg key={`${view.pose ?? ''}:${media}`} id={media} usedBy={USED_BY} className="pointer-events-none h-full w-full" />}
      {scan > 0 && <ScanLine amount={scan} />}
      {caption && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-center font-ui font-bold text-accent drop-shadow [font-size:max(9px,16cqmin)]">{caption}</span>}
    </div>
  )
}

function SvgAvatar({ avatar, source }: { avatar: Avatar; source: SignalSource }) {
  return <ElementAvatar avatar={avatar} source={source}>{(view) => <SvgLook avatar={avatar} view={view} />}</ElementAvatar>
}

registerAvatarElement(SVG_RENDERER, SvgAvatar)
