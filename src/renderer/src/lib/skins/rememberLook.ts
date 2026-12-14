import type { StartColors } from '@shared/startColors'
import { SEVEN_THEME, type Theme } from '@shared/theme'
import { widgetLookKey, type WidgetLook } from '@shared/widgetLook'
import { hasCapability } from '../transport'
import { useApp } from '../../store/app'
import { useThemes } from '../../store/themes'
import { noteFailure } from '../../store/problems'
import { ROLE_FONTS } from '@shared/roles'
import { solid, type Roles } from './roles'

const LOCK_SURFACES = new Set([
  'app',
  'top-bar',
  'lock-screen',
  'lock-card',
  'button',
  'button-primary',
  'button-ghost',
  'button-badge',
  'button-danger'
])

function startColorsOf({ colours }: Roles): StartColors {
  return { ground: solid(colours.bg), ink: solid(colours.ink), dim: solid(colours.dim), accent: solid(colours.accent) }
}

function widgetLookOf(roles: Roles): WidgetLook {
  const fonts = Object.fromEntries(ROLE_FONTS.map((f) => [`font-${f}`, roles.fonts[f]]))
  return { ...roles.colours, ...fonts, 'label-case': roles.label.case, 'label-tracking': roles.label.tracking, 'label-variant': roles.label.variant }
}

/**
 * Safe visual snapshot of the active theme stored in unencrypted `settings.json`
 * so the real Lock Screen renders in the user's chosen theme even while the vault is sealed.
 */
function lockThemeOf(theme: Theme): Theme {
  const surfaces = Object.fromEntries(
    Object.entries(theme.surfaces ?? {}).filter(([k]) => LOCK_SURFACES.has(k))
  )
  return {
    ...theme,
    backdrop: null,
    light: null,
    sky: 'off',
    skies: SEVEN_THEME.skies,
    sounds: SEVEN_THEME.sounds,
    music: [],
    images: {},
    surfaces,
    createdAt: 0,
    updatedAt: 0
  }
}

export function rememberLook(roles: Roles, theme: Theme): void {
  if (!hasCapability('startColors') || useThemes.getState().preview) return
  const app = useApp.getState()
  if (!app.settings) return
  const startColors = startColorsOf(roles)
  const widgetLook = widgetLookOf(roles)
  const lockTheme = lockThemeOf(theme)
  const same =
    JSON.stringify(app.settings.startColors) === JSON.stringify(startColors) &&
    widgetLookKey(app.settings.widgetLook) === widgetLookKey(widgetLook) &&
    JSON.stringify(app.settings.lockTheme) === JSON.stringify(lockTheme)
  if (same) return
  void app.updateSettings({ startColors, widgetLook, lockTheme }).catch(noteFailure('themes', 'Could not remember the look'))
}
