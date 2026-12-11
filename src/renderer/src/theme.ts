import { useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

const KEY = 'commandoffice-theme'

/** Hell oder dunkel. Die Wahl bleibt beim nächsten Start erhalten. */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'))

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem(KEY, theme)
  }, [theme])

  return [theme, setTheme]
}
