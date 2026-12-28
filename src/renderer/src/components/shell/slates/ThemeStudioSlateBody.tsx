import { useEffect } from 'react'
import { Palette } from 'lucide-react'
import { useScreenSlates } from '../../../store/screenSlates'
import { useThemeStudioHud } from '../../../store/themeStudioHud'
import { registerSlateBody, type SlateBodyProps } from './registry'

/**
 * Legacy persisted `theme-studio` ScreenSlate hand-off: closes the old monolithic
 * window and opens the Storyboard-style floating Theme Studio HUD instead.
 */
function ThemeStudioSlateBody({ slate }: SlateBodyProps) {
  const themeId = typeof slate.body.themeId === 'string' ? slate.body.themeId : null
  useEffect(() => {
    useThemeStudioHud.getState().openHud(themeId)
    useScreenSlates.getState().close(slate.id)
  }, [slate.id, themeId])
  return null
}

registerSlateBody('theme-studio', {
  tag: 'THEME',
  icon: <Palette className="h-3.5 w-3.5" />,
  Body: ThemeStudioSlateBody
})
