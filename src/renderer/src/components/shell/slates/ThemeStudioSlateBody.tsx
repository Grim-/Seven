import { Layers, Palette } from 'lucide-react'
import { ElementSlateContent, LookSlateContent } from '../../themes/hud/LiveElementStudio'
import { registerSlateBody } from './registry'

registerSlateBody('theme-element', {
  tag: 'ELEMENT',
  icon: <Layers className="h-3.5 w-3.5" />,
  Body: () => <ElementSlateContent />
})

registerSlateBody('theme-look', {
  tag: 'LOOK',
  icon: <Palette className="h-3.5 w-3.5" />,
  Body: () => <LookSlateContent />
})

// Legacy alias for any persisted `theme-studio` slates
registerSlateBody('theme-studio', {
  tag: 'ELEMENT',
  icon: <Layers className="h-3.5 w-3.5" />,
  Body: () => <ElementSlateContent />
})
