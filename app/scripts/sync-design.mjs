// Copies the PawMap design system (built in ../frontend by the design work)
// into the app, so the app always follows the latest tokens, components,
// motion and icons. Runs before `dev` and `build`.
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..')
const out = join(here, '..', 'public', 'design')
mkdirSync(join(out, 'css'), { recursive: true })
mkdirSync(join(out, 'assets'), { recursive: true })

for (const f of ['pawmap-tokens.css', 'pawmap-components.css', 'pawmap-motion.css']) {
  cpSync(join(root, 'frontend', 'css', f), join(out, 'css', f))
}
cpSync(join(root, 'frontend', 'js', 'pawmap-motion.js'), join(out, 'pawmap-motion.js'))
for (const f of ['logo.svg', 'favicon.svg', 'Caveat-VariableFont_wght.ttf']) {
  cpSync(join(root, 'frontend', 'assets', f), join(out, 'assets', f))
}

// One icon sprite: the core set plus the extra brand icons.
const symbols = (file) => (existsSync(file) ? readFileSync(file, 'utf8').match(/<symbol[\s\S]*?<\/symbol>/g) ?? [] : [])
const all = [
  ...symbols(join(root, 'frontend', 'assets', 'pawmap-icons.svg')),
  ...symbols(join(root, 'brand', 'icons-extra.svg')),
]
writeFileSync(
  join(out, 'icons.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg">\n${all.join('\n')}\n</svg>\n`,
)
console.log(`design synced: ${all.length} icons`)
