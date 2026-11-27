import { parseArgs } from 'node:util'
import { readFile, stat } from 'node:fs/promises'
import { stdin, stdout } from 'node:process'
import { createAccount, recoverAdminMfa, resetAccountPassword } from './auth'
import { db, transaction, audit } from './db'
import { userInput, username, password } from '../../../packages/contracts/meetings'

function prompt(label: string) {
  if (!stdin.isTTY || !stdout.isTTY) throw new Error('Use an interactive TTY or --password-file.')
  return new Promise<string>((resolve, reject) => {
    const chunks: string[] = []
    const finish = () => {
      stdin.off('data', read)
      stdin.setRawMode(false)
      stdin.pause()
      stdout.write('\n')
    }
    const read = (input: Buffer) => {
      for (const character of input.toString('utf8')) {
        if (character === '\u0003') { finish(); reject(new Error('Canceled')); return }
        if (character === '\r' || character === '\n') { finish(); resolve(chunks.join('')); return }
        if (character === '\u007f' || character === '\b') chunks.pop()
        else if (character >= ' ' && chunks.length < 128) chunks.push(character)
      }
    }
    stdout.write(label)
    stdin.setRawMode(true)
    stdin.on('data', read)
    stdin.resume()
  })
}

async function getPassword(filename?: string) {
  if (filename) {
    const attributes = await stat(filename)
    if (!attributes.isFile() || (attributes.mode & 0o077) !== 0 || attributes.size > 1024) {
      throw new Error('Use a private password file with mode 0400 or 0600.')
    }
    return password.parse((await readFile(filename, 'utf8')).replace(/\r?\n$/, ''))
  }
  const value = await prompt('Password: ')
  if (await prompt('Confirm password: ') !== value) throw new Error('Passwords do not match.')
  return password.parse(value)
}

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { username: { type: 'string' }, email: { type: 'string' }, 'display-name': { type: 'string' }, 'password-file': { type: 'string' }, format: { type: 'string' }, confirm: { type: 'string' } },
  })
  switch (positionals.join(' ')) {
    case 'admin create': {
      const account = userInput.parse({
        username: values.username, email: values.email, displayName: values['display-name'] ?? values.username,
        role: 'admin', password: await getPassword(values['password-file']),
      })
      const created = await createAccount(account, null, true)
      console.log(`Administrator created: ${created.username}`)
      break
    }
    case 'admin list': {
      const { rows } = await db.query("SELECT username,status FROM users WHERE role='admin' ORDER BY username")
      for (const row of rows) console.log(`${row.username}\t${row.status}`)
      break
    }
    case 'admin reset-password':
    case 'admin recover-mfa':
    case 'admin revoke-sessions': {
      const account = username.parse(values.username)
      const { rows: [row] } = await db.query<{ id: string }>("SELECT id FROM users WHERE role='admin' AND username=$1", [account])
      if (!row) throw new Error('Administrator not found.')
      if (positionals[1] === 'reset-password') {
        await resetAccountPassword(null, row.id, await getPassword(values['password-file']))
      } else if (positionals[1] === 'recover-mfa') {
        if (values.confirm !== account) throw new Error('Repeat the username with --confirm to clear this administrator’s MFA and revoke all sessions.')
        await recoverAdminMfa(row.id)
      } else {
        await transaction(async connection => {
          await connection.query('UPDATE users SET policy_version=policy_version+1 WHERE id=$1', [row.id])
          await connection.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [row.id])
          await audit(connection, null, 'operator.sessions-revoke', row.id)
        })
      }
      console.log(`Updated administrator: ${account}`)
      break
    }
    case 'doctor': {
      const { rows } = await db.query('SELECT version FROM schema_migrations ORDER BY version')
      console.log(values.format === 'json' ? JSON.stringify({ database: 'ready', migrations: rows.map(row => row.version), conferencingAvailable: false }) : 'Database ready. Live conferencing unavailable.')
      break
    }
    default: throw new Error('Use admin create, admin list, admin reset-password, admin recover-mfa, admin revoke-sessions, or doctor.')
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'The command failed.')
  process.exitCode = 1
} finally {
  await db.end()
}
