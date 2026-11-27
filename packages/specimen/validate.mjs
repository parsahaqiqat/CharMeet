import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import postcss from 'postcss'

export const sha256 = value => createHash('sha256').update(value).digest('hex')
const base = new URL('./snapshot/', import.meta.url)
const selectors = new Set([':root', '[data-theme="light"]', '[data-theme="dark"]', ':root:not([data-theme])'])
const importantTokens = [
  'color-bg', 'color-surface', 'color-raised', 'color-sunken', 'color-line', 'color-text', 'color-muted',
  'color-accent', 'color-on-accent', 'color-accent-soft', 'color-link', 'color-focus',
  'color-status-bad-text', 'color-status-bad-bg', 'color-status-ok-text', 'color-status-ok-bg',
  'color-status-info-text', 'color-status-info-bg', 'color-status-wait-text', 'color-status-wait-bg',
  'font-display', 'font-text', 'size-body', 'space-4', 'radius-large', 'motion-base',
]

export function checkCss(css, version) {
  if (Buffer.byteLength(css) > 250000 || !css.includes(`Chartaab design tokens, version ${version}, from Specimen.`)) {
    throw new Error('Unexpected Specimen CSS export.')
  }
  const root = postcss.parse(css)
  const rules = new Map()
  root.walkAtRules(rule => {
    if (rule.name !== 'media' || rule.params !== '(prefers-color-scheme: dark)' || rule.parent?.type !== 'root') {
      throw new Error('Unexpected CSS at-rule.')
    }
  })
  root.walkRules(rule => {
    if (!selectors.has(rule.selector) || rules.has(rule.selector) ||
        (rule.selector === ':root:not([data-theme])' ? rule.parent?.type !== 'atrule' : rule.parent?.type !== 'root')) {
      throw new Error('Unexpected CSS selector.')
    }
    const declarations = new Map()
    for (const declaration of rule.nodes) {
      if (declaration.type === 'comment') continue
      if (declaration.type !== 'decl' || !/^--[a-z0-9-]+$/.test(declaration.prop) ||
          !/^[\w\s#.,()%'"-]+$/.test(declaration.value) || /(?:url|image|expression|attr)\s*\(/i.test(declaration.value) ||
          declaration.important || declarations.has(declaration.prop)) throw new Error('Unexpected CSS declaration.')
      declarations.set(declaration.prop, declaration.value)
    }
    rules.set(rule.selector, declarations)
  })
  for (const selector of selectors) {
    if (!rules.has(selector)) throw new Error(`Missing theme selector: ${selector}`)
    for (const name of importantTokens) {
      if (!rules.get(selector).has(`--${name}`) && !rules.get(':root')?.has(`--${name}`)) throw new Error(`Missing token: ${name}`)
    }
  }
  return rules
}

export async function readSnapshot() {
  const [css, metadata] = await Promise.all([readFile(new URL('tokens.css', base), 'utf8'), readFile(new URL('manifest.json', base), 'utf8')])
  const manifest = JSON.parse(metadata)
  if (manifest.brand !== 'chartaab' || !Number.isInteger(manifest.version) || manifest.sha256 !== sha256(css)) throw new Error('Specimen snapshot checksum mismatch.')
  checkCss(css, manifest.version)
  return { css, manifest }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { manifest } = await readSnapshot()
  console.log(`Chartaab v${manifest.version} snapshot verified.`)
}
