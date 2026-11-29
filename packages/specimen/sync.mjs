import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { brands, checkCss, readSnapshot, sha256 } from './validate.mjs'

const credential = process.env.SPECIMEN_API_KEY ?? (process.env.SPECIMEN_API_KEY_FILE
  ? (await readFile(process.env.SPECIMEN_API_KEY_FILE, 'utf8')).trim()
  : '')
if (!credential) throw new Error('Provide SPECIMEN_API_KEY or SPECIMEN_API_KEY_FILE.')

// CharMeet's own tokens, a sub-brand of Chartaab in Specimen. Set SPECIMEN_BRAND=chartaab to take the parent's instead.
const brand = process.env.SPECIMEN_BRAND ?? 'charmeet'
if (!Object.hasOwn(brands, brand)) throw new Error(`Unknown brand: ${brand}`)
const base = `https://specimen.ariaashrafi.com/api/v1/brands/${brand}`
const fetchSpecimen = (path, etag) => fetch(base + path, {
  headers: { Authorization: `Bearer ${credential}`, ...(etag ? { 'If-None-Match': etag } : {}) },
  redirect: 'error',
  signal: AbortSignal.timeout(15000),
})
async function publishedVersion() {
  const response = await fetchSpecimen('/token-versions')
  if (!response.ok || !response.headers.get('content-type')?.startsWith('application/json')) throw new Error(`Version lookup failed (${response.status}).`)
  const { data } = await response.json()
  if (!Array.isArray(data)) throw new Error('Unexpected token version response.')
  const active = data.filter(record => record.status === 'published' && record.brand === brand &&
    Number.isInteger(record.number) && record.modes?.includes('light') && record.modes?.includes('dark'))
    .sort((left, right) => right.number - left.number)[0]?.number
  if (!active) throw new Error(`Missing published ${brands[brand]} version.`)
  return active
}
const [version, cached] = await Promise.all([publishedVersion(), readSnapshot().catch(error => {
  if (error.code !== 'ENOENT') throw error
  return null
})])
const response = await fetchSpecimen('/tokens.css', cached?.manifest.version === version ? cached.manifest.etag : undefined)
if (response.status === 304) {
  if (!cached || cached.manifest.version !== version) throw new Error('Unexpected conditional response.')
  console.log(`The verified ${brands[brand]} v${version} snapshot is current.`)
} else {
  if (!response.ok || !response.headers.get('content-type')?.startsWith('text/css')) throw new Error(`CSS export failed (${response.status}).`)
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let css = ''
  for await (const part of response.body) {
    size += part.byteLength
    if (size > 250000) throw new Error('CSS export exceeds the size limit.')
    css += decoder.decode(part, { stream: true })
  }
  css += decoder.decode()
  checkCss(css, version, brand)
  if (version !== await publishedVersion()) throw new Error('Specimen published a new version during the export. Retry the sync.')
  const manifest = {
    brand, version, source: base + '/tokens.css', etag: response.headers.get('etag'),
    contentVersion: response.headers.get('x-content-version'), sha256: sha256(css),
  }
  if ([css, JSON.stringify(manifest)].some(value => value.includes(credential))) {
    throw new Error('Specimen returned credential material. The export was not staged.')
  }
  if (cached?.manifest.version === version && cached.manifest.sha256 === manifest.sha256 &&
      cached.manifest.etag === manifest.etag && cached.manifest.contentVersion === manifest.contentVersion) {
    console.log(`The verified ${brands[brand]} v${version} snapshot is current.`)
    process.exit(0)
  }
  const stage = await mkdtemp(resolve('.specimen-staging-'))
  await Promise.all([
    writeFile(resolve(stage, 'tokens.css'), css, { mode: 0o600 }),
    writeFile(resolve(stage, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { mode: 0o600 }),
  ])
  console.log(`Staged ${brands[brand]} v${version} snapshot for review at ${stage}`)
}
