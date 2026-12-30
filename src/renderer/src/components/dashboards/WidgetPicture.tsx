import { widgetUi, type WidgetOnShow } from '../../registries/widgets'
import { useEntryPreview } from '../entries/entryPreview'
import { AssetMedia } from '../pictures/AssetMedia'
import { LivePreview } from '../ui'
import { WidgetBody } from './WidgetBody'

const saveNothing = async () => undefined

/** A widget at a glance: the picture of what it shows (a character, a deck), or itself live in miniature. */
export function WidgetPicture({ widget }: { widget: WidgetOnShow }) {
  const entry = widgetUi(widget.source).entry?.(widget.source)
  const preview = useEntryPreview(entry ? `@${entry.replace('/', ':')}` : '')
  if (entry && !preview) return null
  if (preview && 'image' in preview && preview.image) return <AssetMedia id={preview.image} thumb={320} className="h-full w-full object-cover object-top" />
  return (
    <LivePreview className="p-1.5">
      <WidgetBody dashboard={null} save={saveNothing} widget={widget} compact />
    </LivePreview>
  )
}
