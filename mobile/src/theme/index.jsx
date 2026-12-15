import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useColorScheme } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { themes } from './tokens'

export * from './tokens'

const ThemeContext = createContext(null)
const KEY = 'pm-theme'

/**
 * Day / night theme. Like the web app: follows the phone until the person
 * flips the day/night switch, then remembers their choice.
 */
export function ThemeProvider({ children }) {
  const system = useColorScheme()
  const [chosen, setChosen] = useState(null)

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => (v === 'day' || v === 'night') && setChosen(v))
  }, [])

  const name = chosen ?? (system === 'dark' ? 'night' : 'day')
  const setTheme = useCallback((next) => {
    setChosen(next)
    AsyncStorage.setItem(KEY, next)
  }, [])

  const value = useMemo(
    () => ({ name, isNight: name === 'night', c: themes[name], setTheme, toggle: () => setTheme(name === 'night' ? 'day' : 'night') }),
    [name, setTheme],
  )
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

/** `{ name, isNight, c, setTheme, toggle }` where `c` holds the semantic colours. */
export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>')
  return ctx
}

/** Memoised styles that depend on the theme: `const s = useStyles((c) => ({ ... }))`. */
export function useStyles(factory) {
  const t = useTheme()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => factory(t.c, t), [t.name])
}
