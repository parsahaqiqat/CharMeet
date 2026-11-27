import { strict as assert } from 'node:assert'
import { createHmac, randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { setTimeout as wait } from 'node:timers/promises'
import https from 'node:https'
import { chromium } from '@playwright/test'

const origin = 'https://localhost:8791'
const withBridge = process.argv.includes('--with-bridge')
const room = 'occ-' + randomBytes(16).toString('hex')
const project = 'charmeet-conference-proof-' + randomBytes(4).toString('hex')
const secret = () => randomBytes(32).toString('hex')
const environment = {
  ...process.env,
  CHARMEET_PROOF_ROOM: room,
  CHARMEET_PROOF_JWT_SECRET: secret(),
  CHARMEET_PROOF_FOCUS_PASSWORD: secret(),
  CHARMEET_PROOF_BRIDGE_PASSWORD: secret(),
}

function docker(args, { silent = false, capture = false } = {}) {
  return new Promise((resolve, reject) => {
    const process = spawn('docker', ['compose', '--progress', 'quiet', '-f', 'conferencing/proof/compose.yaml', '-p', project, ...args], {
      env: environment, stdio: capture ? ['ignore', 'pipe', 'ignore'] : silent ? 'ignore' : 'inherit',
    })
    let stdout = ''
    process.stdout?.on('data', chunk => { stdout += chunk })
    process.on('error', reject)
    process.on('close', code => {
      if (code === 0) resolve(stdout)
      else reject(new Error(`conferencing proof Compose command failed with status ${code}: ${args[0]}`))
    })
  })
}

function token(id, claims = {}) {
  const now = Math.floor(Date.now() / 1000)
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const header = encode({ alg: 'HS256', typ: 'JWT' })
  const payload = encode({
    iss: 'charmeet-proof', aud: 'charmeet-proof', sub: 'meet.jitsi', room,
    iat: now, nbf: now - 5, exp: now + 120,
    context: { user: { id, name: id === 'proof-owner' ? 'Proof organizer' : 'Proof participant' } },
    ...claims,
  })
  const body = `${header}.${payload}`
  const signature = createHmac('sha256', environment.CHARMEET_PROOF_JWT_SECRET).update(body).digest('base64url')
  return body + '.' + signature
}

function localReady(path) {
  return new Promise(resolve => {
    const request = https.get(origin + path, { rejectUnauthorized: false, signal: AbortSignal.timeout(1500) }, response => {
      response.resume()
      resolve(response.statusCode === 200)
    })
    request.on('error', () => resolve(false))
  })
}

async function ready() {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await localReady('/config.js') && await localReady('/http-bind')) return
    await wait(750)
  }
  throw new Error('conference web or BOSH did not become ready.')
}

async function conference(browser, { jwt, roomName = room } = {}) {
  const page = await browser.newPage({ ignoreHTTPSErrors: true })
  if (withBridge) {
    await page.addInitScript(() => {
      const connections = new Set()
      const PeerConnection = window.RTCPeerConnection
      window.proofConnections = connections
      window.RTCPeerConnection = class extends PeerConnection {
        constructor(...options) {
          super(...options)
          connections.add(this)
        }
      }
      if (!navigator.mediaDevices) return
      navigator.mediaDevices.enumerateDevices = async () => [
        { kind: 'videoinput', deviceId: 'proof-camera', label: 'Proof camera', groupId: 'proof' },
        { kind: 'audioinput', deviceId: 'proof-microphone', label: 'Proof microphone', groupId: 'proof' },
      ]
      navigator.mediaDevices.getUserMedia = async ({ video, audio }) => {
        const media = new MediaStream()
        if (video) {
          const canvas = document.createElement('canvas')
          canvas.width = 320
          canvas.height = 180
          const context = canvas.getContext('2d')
          const track = canvas.captureStream(15).getVideoTracks()[0]
          let phase = 0
          const drawing = setInterval(() => {
            if (track.readyState === 'ended') return clearInterval(drawing)
            context.fillStyle = phase++ % 2 === 0 ? 'navy' : 'gold'
            context.fillRect(0, 0, 320, 180)
          }, 100)
          media.addTrack(track)
        }
        if (audio) {
          const context = new AudioContext()
          const oscillator = context.createOscillator()
          const gain = context.createGain()
          const destination = context.createMediaStreamDestination()
          gain.gain.value = .05
          oscillator.connect(gain).connect(destination)
          oscillator.start()
          await context.resume()
          media.addTrack(destination.stream.getAudioTracks()[0])
        }
        return media
      }
    })
  }
  if (process.env.CHARMEET_PROOF_DIAGNOSTICS === '1') {
    page.on('console', message => {
      if (message.type() === 'warning' || message.type() === 'error') {
        console.log('Browser diagnostic:', message.text().replace(/[A-Za-z0-9_-]{30,}(?:\.[A-Za-z0-9_-]+){1,2}/g, '[redacted]').slice(0, 220))
      }
    })
  }
  try {
    await page.goto(origin + '/static/404.html', { waitUntil: 'domcontentloaded', timeout: 15000 })
    await page.addScriptTag({ url: origin + '/external_api.js' })
    await page.evaluate(({ jwt, roomName }) => {
      document.body.replaceChildren()
      window.proof = { joined: false, role: null, errors: [] }
      const api = new window.JitsiMeetExternalAPI(location.host, {
        roomName, jwt, parentNode: document.body, width: 960, height: 640,
        configOverwrite: {
          prejoinConfig: { enabled: false }, startWithAudioMuted: true, startWithVideoMuted: true,
          disableDeepLinking: true, disableThirdPartyRequests: true,
        },
      })
      window.proofApi = api
      api.on('videoConferenceJoined', () => { window.proof.joined = true })
      api.on('participantRoleChanged', ({ role }) => { window.proof.role = role })
      api.on('errorOccurred', ({ name, type }) => { window.proof.errors.push(name ?? type ?? 'conference error') })
    }, { jwt, roomName })
    return page
  } catch (error) {
    await page.close()
    throw error
  }
}

async function assertJoined(page, role) {
  try {
    await page.waitForFunction(() => window.proof.joined && window.proof.role, undefined, { timeout: 25000 })
  } catch {
    const state = await page.evaluate(() => window.proof)
    throw new Error(`Conference client did not join as ${role}: ${JSON.stringify(state)}`)
  }
  assert.equal(await page.evaluate(() => window.proof.role), role)
}

async function assertRejected(browser, options, reason) {
  const page = await conference(browser, options)
  try {
    for (let attempt = 0; attempt < 30; attempt++) {
      if (await page.evaluate(() => window.proof.joined)) throw new Error('Unexpected conference join.')
      const logs = await docker(['logs', '--no-color', 'prosody'], { capture: true })
      if (logs.includes('CharMeet proof denied: ' + reason)) return
      await wait(350)
    }
    if (process.env.CHARMEET_PROOF_DIAGNOSTICS === '1') {
      const logs = await docker(['logs', '--no-color', '--tail', '80', 'prosody'], { capture: true })
      console.log(logs.split('\n').filter(line => /error|charmeet|warn|auth/i.test(line))
        .map(line => line.replace(/[A-Za-z0-9_-]{30,}(?:\.[A-Za-z0-9_-]+){1,2}/g, '[redacted]')).join('\n'))
      console.log(await page.evaluate(() => window.proof))
    }
    throw new Error(`Expected admission denial was absent: ${reason}`)
  } finally {
    await page.close()
  }
}

async function assertBridgeMedia(host, invitee) {
  const receivingFrame = invitee.frames().find(frame => frame !== invitee.mainFrame())
  assert(receivingFrame, 'The receiving conference iframe is missing.')
  assert.equal(await receivingFrame.evaluate(() => window.config.p2p.enabled), false, 'The proof requires bridge mode.')
  await host.evaluate(() => {
    window.proofApi.executeCommand('toggleVideo')
    window.proofApi.executeCommand('toggleAudio')
  })
  await receivingFrame.waitForFunction(async () => {
    let video = false
    let audio = false
    for (const connection of window.proofConnections) {
      if (connection.connectionState !== 'connected') continue
      for (const report of (await connection.getStats()).values()) {
        if (report.type !== 'inbound-rtp') continue
        if (report.kind === 'video' && report.framesDecoded > 1) video = true
        if (report.kind === 'audio' && report.packetsReceived > 10) audio = true
      }
    }
    return audio && video
  }, undefined, { timeout: 30000 })
}

let browser
try {
  await docker(withBridge ? ['up', '-d'] : ['up', '-d', 'web', 'prosody'])
  await ready()
  browser = await chromium.launch({
    executablePath: process.env.CHARMEET_TEST_BROWSER,
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  })
  await assertRejected(browser, { jwt: token('proof-invitee') }, 'waiting-for-owner')
  await assertRejected(browser, { jwt: token('proof-owner'), roomName: 'occ-' + randomBytes(16).toString('hex') }, 'invalid-focus-request')
  console.log('Conference admission passed: invitee waits for organizer and the room scope is enforced.')
  if (withBridge) {
    const host = await conference(browser, { jwt: token('proof-owner') })
    await assertJoined(host, 'moderator')
    const invitee = await conference(browser, { jwt: token('proof-invitee') })
    await assertJoined(invitee, 'participant')
    await invitee.waitForFunction(() => window.proofApi.getNumberOfParticipants() === 2)
    console.log('Two independent conference clients joined with distinct organizer and participant roles.')
    await assertBridgeMedia(host, invitee)
    console.log('The participant received synthetic audio and decoded video through the media bridge.')
  }
} catch (error) {
  console.error(error.message)
  await docker(['ps', '-a']).catch(() => {})
  process.exitCode = 1
} finally {
  await browser?.close()
  await docker(['down', '--volumes'], { silent: true }).catch(() => { process.exitCode = 1 })
}
