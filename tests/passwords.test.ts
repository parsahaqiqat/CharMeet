import { strict as assert } from 'node:assert'
import { scryptSync } from 'node:crypto'
import { test } from 'node:test'
import { hashPassword, verifyPassword } from '../apps/api/src/passwords'

test('Argon2id hashes use unique salts and verify without retaining the password', async () => {
  const password = 'A useful example passphrase'
  const [first, second] = await Promise.all([hashPassword(password), hashPassword(password)])
  assert.match(first, /^\$argon2id\$v=19\$/)
  assert.notEqual(first, second)
  assert(!first.includes(password))
  assert.deepEqual(await verifyPassword(password, first), { valid: true, needsUpgrade: false })
  assert.equal((await verifyPassword('different passphrase', first)).valid, false)
  assert.equal((await verifyPassword(password)).valid, false)
})

test('existing scrypt accounts can sign in and trigger an upgrade', async () => {
  const password = 'Example legacy passphrase'
  const salt = 'ab'.repeat(16)
  const saved = salt + ':' + scryptSync(password, salt, 64).toString('hex')
  assert.deepEqual(await verifyPassword(password, saved), { valid: true, needsUpgrade: true })
  assert.equal((await verifyPassword('wrong', saved)).valid, false)
})
