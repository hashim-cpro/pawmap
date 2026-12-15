// Read a design token for map paint (MapLibre needs a real colour value, not a CSS variable).
// The web reads `--pm-*` CSS variables; here the same names resolve against the
// theme colours from `useTheme().c`, so `token(c, '--pm-accent-strong')` → `c.accentStrong`
// and `token(c, '--pm-status-found-solid')` → `c.status.found.solid`.
import { palette } from '../../theme'

const camel = (s) => s.replace(/-([a-z0-9])/g, (_, ch) => ch.toUpperCase())

/** @param {object} c theme colours from useTheme().c  @param {string} name e.g. '--pm-accent' */
export function token(c, name) {
  const key = name.replace(/^--pm-/, '')
  const status = key.match(/^status-([a-z]+)-(bg|fg|solid)$/)
  if (status) return c.status[status[1]]?.[status[2]]
  const k = camel(key)
  if (c[k] != null) return c[k]
  // Fixed brand colours (--pm-sun-200, --pm-teal-600, --pm-ink…)
  return palette[k]
}
