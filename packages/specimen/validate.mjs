import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import postcss from 'postcss'

export const sha256 = value => createHash('sha256').update(value).digest('hex')
// Brands whose Specimen export this portal accepts, and the name each export's header uses.
export const brands = { chartaab: 'Chartaab', charmeet: 'CharMeet' }
const base = new URL('./snapshot/', import.meta.url)
const selectors = new Set([':root', '[data-theme="light"]', '[data-theme="dark"]', ':root:not([data-theme])'])
const importantTokens = [
  'color-bg', 'color-surface', 'color-raised', 'color-sunken', 'color-line', 'color-text', 'color-muted',
  'color-accent', 'color-on-accent', 'color-accent-soft', 'color-link', 'color-focus',
  'color-status-bad-text', 'color-status-bad-bg', 'color-status-ok-text', 'color-status-ok-bg',
  'color-status-info-text', 'color-status-info-bg', 'color-status-wait-text', 'color-status-wait-bg',
  'font-display', 'font-text', 'size-body', 'space-4', 'radius-large', 'motion-base',
]

export function checkCss(css, version, brand = 'chartaab') {
  if (!Object.hasOwn(brands, brand) || Buffer.byteLength(css) > 250000 || !css.includes(`${brands[brand]} design tokens, version ${version}, from Specimen.`)) {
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
  root.walkDecls(declaration => {
    if (declaration.parent?.type !== 'rule') throw new Error('Token declarations require a theme selector.')
  })
  return rules
}

function luminance(color) {
  if (!/^#[a-f0-9]{6}$/i.test(color)) throw new Error('Expected a six-digit sRGB token.')
  const channels = color.slice(1).match(/../g).map(value => {
    const channel = Number.parseInt(value, 16) / 255
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4
  })
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722
}

async function checkPortal(rules) {
  const style = await readFile(new URL('../../apps/portal/src/styles.css', import.meta.url), 'utf8')
  const alias = new Set()
  postcss.parse(style).walkDecls(/^--/, declaration => alias.add(declaration.prop))
  for (const [, name] of style.matchAll(/var\(\s*(--[a-z0-9-]+)/g)) {
    if (!alias.has(name) && !rules.get(':root').has(name)) throw new Error(`Portal references a missing token: ${name}`)
  }
  const pairs = [
    ['text', 'bg', 4.5], ['muted', 'surface', 4.5], ['on-accent', 'accent', 4.5],
    ['link', 'surface', 4.5], ['link', 'accent-soft', 4.5], ['focus', 'surface', 3],
    ['status-info-text', 'status-info-bg', 4.5], ['status-bad-text', 'status-bad-bg', 4.5],
    ['status-ok-text', 'status-ok-bg', 4.5],
  ]
  for (const mode of ['[data-theme="light"]', '[data-theme="dark"]', ':root:not([data-theme])']) {
    const value = name => rules.get(mode).get(`--color-${name}`) ?? rules.get(':root').get(`--color-${name}`)
    for (const [foreground, background, ratio] of pairs) {
      const colors = [luminance(value(foreground)), luminance(value(background))].sort((a, b) => b - a)
      if ((colors[0] + .05) / (colors[1] + .05) < ratio) {
        throw new Error(`Insufficient contrast in ${mode}: ${foreground} on ${background}`)
      }
    }
  }
}

export async function readSnapshot() {
  const [css, metadata] = await Promise.all([readFile(new URL('tokens.css', base), 'utf8'), readFile(new URL('manifest.json', base), 'utf8')])
  const manifest = JSON.parse(metadata)
  if (!Object.hasOwn(brands, manifest.brand) || !Number.isInteger(manifest.version) || manifest.sha256 !== sha256(css)) throw new Error('Specimen snapshot checksum mismatch.')
  checkCss(css, manifest.version, manifest.brand)
  return { css, manifest }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { css, manifest } = await readSnapshot()
  await checkPortal(checkCss(css, manifest.version, manifest.brand))
  console.log(`${brands[manifest.brand]} v${manifest.version} snapshot verified.`)
}
