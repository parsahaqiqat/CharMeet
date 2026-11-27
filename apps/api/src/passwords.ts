import { argon2, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const deriveArgon = promisify(argon2)
const deriveLegacy = promisify(scrypt)
const defaults = { memory: 65536, passes: 3, parallelism: 1, tagLength: 32 }
const hexLegacy = /^([a-f0-9]{32}):([a-f0-9]{128})$/
const argonFormat = /^\$argon2id\$v=19\$m=(\d{1,6}),t=(\d),p=(\d)\$([a-zA-Z0-9+/]{22})\$([a-zA-Z0-9+/]{43})$/
const encode = (data: Buffer) => data.toString('base64').replace(/=+$/, '')

export async function hashPassword(message: string) {
  const nonce = randomBytes(16)
  const tag = await deriveArgon('argon2id', { ...defaults, message, nonce })
  const { memory, passes, parallelism } = defaults
  return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${encode(nonce)}$${encode(tag)}`
}

export async function verifyPassword(message: string, saved?: string) {
  const legacy = saved && hexLegacy.exec(saved)
  if (legacy) {
    const actual = await deriveLegacy(message, legacy[1]!, 64) as Buffer
    return { valid: timingSafeEqual(actual, Buffer.from(legacy[2]!, 'hex')), needsUpgrade: true }
  }
  const encoded = saved && argonFormat.exec(saved)
  if (encoded) {
    const memory = Number(encoded[1])
    const passes = Number(encoded[2])
    const parallelism = Number(encoded[3])
    if (memory >= 19456 && memory <= 262144 && passes >= 1 && passes <= 8 && parallelism >= 1 && parallelism <= 4) {
      const nonce = Buffer.from(encoded[4]!, 'base64')
      const expected = Buffer.from(encoded[5]!, 'base64')
      const actual = await deriveArgon('argon2id', { memory, passes, parallelism, tagLength: defaults.tagLength, message, nonce })
      return {
        valid: timingSafeEqual(actual, expected),
        needsUpgrade: memory < defaults.memory || passes < defaults.passes,
      }
    }
  }
  await deriveArgon('argon2id', { ...defaults, message, nonce: Buffer.alloc(16) })
  return { valid: false, needsUpgrade: false }
}
