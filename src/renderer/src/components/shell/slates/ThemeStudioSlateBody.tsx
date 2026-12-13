import { Palette } from 'lucide-react'
import { registerSlateBody, type SlateBodyProps } from './registry'
import { ThemeStudioContent } from '../../themes/Themes'

function ThemeStudioSlateBody({ slate }: SlateBodyProps) {
  const themeId = typeof slate.body.themeId === 'string' ? slate.body.themeId : null
  return (
    <div className="flex h-full min-h-0 flex-col p-3">
      <ThemeStudioContent initial={themeId} floating />
    </div>
  )
}

registerSlateBody('theme-studio', {
  tag: 'THEME',
  icon: <Palette className="h-3.5 w-3.5" />,
  Body: ThemeStudioSlateBody
})
