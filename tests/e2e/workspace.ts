import { execFileSync } from 'node:child_process'

const project = process.env.CHARMEET_TEST_PROJECT ?? 'charmeet-verification'
export const origin = process.env.CHARMEET_TEST_ORIGIN ?? 'http://localhost:8787'
export const csrf = { Origin: origin, 'X-CharMeet-CSRF': '1' }

function compose(args: string[], input?: string) {
  return execFileSync('docker', ['compose', '-p', project, ...args], { input, timeout: 45000 })
}

export function adminCommand(...args: string[]) {
  return compose(['exec', '-T', 'api', 'charmeet', 'admin', ...args])
}

export function prepareWorkspace(username: string, password: string) {
  if (!['charmeet-verification', 'charmeet-mcp-verification'].includes(project) || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname)) {
    throw new Error('Run against the local charmeet-verification Compose project.')
  }
  // The browser suites share the loopback source address. Give each its own
  // in-memory rate-limit window while keeping the database and credentials.
  compose(['restart', 'api'])
  compose(['up', '-d', '--no-deps', '--wait', '--wait-timeout', '30', 'api'])
  const script = 'umask 077; f=$(mktemp); trap \'rm -f "$f"\' EXIT; cat > "$f"; charmeet admin create --username "$1" --email "$2" --password-file "$f"'
  compose(['exec', '-T', 'api', 'sh', '-c', script, 'sh', username, `${username}@example.org`], password)
}
