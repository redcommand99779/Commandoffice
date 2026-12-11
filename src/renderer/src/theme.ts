import { isDark, updateSettings, useSettings } from './settings'

export type Theme = 'light' | 'dark'

/** Hell oder dunkel. „Wie Windows“ wählt man in den Einstellungen. */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const settings = useSettings()
  return [isDark(settings) ? 'dark' : 'light', (theme) => updateSettings({ theme })]
}
