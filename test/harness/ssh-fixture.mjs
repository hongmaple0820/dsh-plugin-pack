import { EventEmitter } from 'node:events'
import { generateKeyPairSync } from 'node:crypto'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  rmdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join, posix, resolve } from 'node:path'
import { setSsh2LoaderForTest } from '../../packages/dsh-remote/lib/ssh.js'

const MODE_DIR = 0o040000
const MODE_FILE = 0o100000

function sftpErr(message, code = 2) {
  const err = new Error(message)
  err.code = code
  return err
}

function resolveVirtualPath(rootDir, remotePath) {
  const raw = String(remotePath ?? '/').replace(/\\/g, '/').trim() || '/'
  const norm = posix.normalize(raw.startsWith('/') ? raw : `/${raw}`)
  const parts = norm.split('/').filter((seg) => seg && seg !== '.' && seg !== '..')
  const full = resolve(rootDir, ...parts)
  const rootResolved = resolve(rootDir)
  if (full !== rootResolved && !full.startsWith(rootResolved + (process.platform === 'win32' ? '\\' : '/')) && !full.startsWith(rootResolved + '/')) {
    throw sftpErr(`Permission denied: ${remotePath}`, 3)
  }
  return { full, virtual: '/' + parts.join('/') }
}

function toSftpAttrs(st) {
  const isDir = st.isDirectory()
  return {
    mode: (isDir ? MODE_DIR : MODE_FILE) | (st.mode & 0o777),
    uid: st.uid || 1000,
    gid: st.gid || 1000,
    size: isDir ? 4096 : st.size,
    atime: Math.floor(st.atimeMs / 1000),
    mtime: Math.floor(st.mtimeMs / 1000),
  }
}

function createFakeSftp(rootDir) {
  return {
    readdir(remotePath, cb) {
      try {
        const { full } = resolveVirtualPath(rootDir, remotePath)
        const names = readdirSync(full)
        const list = names.map((filename) => {
          const st = statSync(join(full, filename))
          return { filename, longname: filename, attrs: toSftpAttrs(st) }
        })
        queueMicrotask(() => cb(null, list))
      } catch (err) {
        queueMicrotask(() => cb(sftpErr(err.message)))
      }
    },
    stat(remotePath, cb) {
      try {
        const { full } = resolveVirtualPath(rootDir, remotePath)
        const st = statSync(full)
        queueMicrotask(() => cb(null, toSftpAttrs(st)))
      } catch (err) {
        queueMicrotask(() => cb(sftpErr(err.message)))
      }
    },
    lstat(remotePath, cb) {
      this.stat(remotePath, cb)
    },
    realpath(remotePath, cb) {
      try {
        const { virtual } = resolveVirtualPath(rootDir, remotePath)
        queueMicrotask(() => cb(null, virtual))
      } catch (err) {
        queueMicrotask(() => cb(sftpErr(err.message)))
      }
    },
    mkdir(remotePath, cb) {
      try {
        const { full } = resolveVirtualPath(rootDir, remotePath)
        if (existsSync(full)) return queueMicrotask(() => cb(sftpErr(`File exists: ${remotePath}`, 4)))
        mkdirSync(full, { recursive: false })
        queueMicrotask(() => cb(null))
      } catch (err) {
        queueMicrotask(() => cb(sftpErr(err.message)))
      }
    },
    rmdir(remotePath, cb) {
      try {
        const { full } = resolveVirtualPath(rootDir, remotePath)
        rmdirSync(full)
        queueMicrotask(() => cb(null))
      } catch (err) {
        queueMicrotask(() => cb(sftpErr(err.message)))
      }
    },
    unlink(remotePath, cb) {
      try {
        const { full } = resolveVirtualPath(rootDir, remotePath)
        unlinkSync(full)
        queueMicrotask(() => cb(null))
      } catch (err) {
        queueMicrotask(() => cb(sftpErr(err.message)))
      }
    },
    rename(fromPath, toPath, cb) {
      try {
        const from = resolveVirtualPath(rootDir, fromPath)
        const to = resolveVirtualPath(rootDir, toPath)
        renameSync(from.full, to.full)
        queueMicrotask(() => cb(null))
      } catch (err) {
        queueMicrotask(() => cb(sftpErr(err.message)))
      }
    },
    chmod(remotePath, mode, cb) {
      try {
        const { full } = resolveVirtualPath(rootDir, remotePath)
        try { chmodSync(full, mode) } catch { /* windows partial support */ }
        queueMicrotask(() => cb(null))
      } catch (err) {
        queueMicrotask(() => cb(sftpErr(err.message)))
      }
    },
    chown(remotePath, _uid, _gid, cb) {
      try {
        resolveVirtualPath(rootDir, remotePath)
        queueMicrotask(() => cb(null))
      } catch (err) {
        queueMicrotask(() => cb(sftpErr(err.message)))
      }
    },
    createReadStream(remotePath, opts = {}) {
      const stream = new EventEmitter()
      queueMicrotask(() => {
        try {
          const { full } = resolveVirtualPath(rootDir, remotePath)
          const buf = readFileSync(full)
          const start = typeof opts.start === 'number' ? Math.max(0, opts.start) : 0
          const end = typeof opts.end === 'number' ? Math.min(buf.length - 1, opts.end) : buf.length - 1
          const slice = start <= end ? buf.subarray(start, end + 1) : Buffer.alloc(0)
          if (slice.length > 0) stream.emit('data', slice)
          stream.emit('close')
        } catch (err) {
          stream.emit('error', sftpErr(err.message))
        }
      })
      return stream
    },
    createWriteStream(remotePath, opts = {}) {
      const stream = new EventEmitter()
      const chunks = []
      const flags = opts.flags || 'w'
      let closed = false
      let targetFull = null
      try {
        targetFull = resolveVirtualPath(rootDir, remotePath).full
        if (flags === 'wx' && existsSync(targetFull)) {
          queueMicrotask(() => {
            closed = true
            stream.emit('error', sftpErr(`File already exists: ${remotePath}`, 4))
            stream.emit('close')
          })
        }
      } catch (err) {
        queueMicrotask(() => {
          closed = true
          stream.emit('error', err)
          stream.emit('close')
        })
      }

      stream.write = (chunk, cb) => {
        if (closed) {
          cb?.(new Error('Stream closed'))
          return false
        }
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk ?? ''), 'utf8'))
        queueMicrotask(() => cb?.(null))
        return true
      }
      stream.end = (chunk, cb) => {
        if (typeof chunk === 'function') {
          cb = chunk
          chunk = null
        }
        if (chunk !== undefined && chunk !== null) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8'))
        }
        queueMicrotask(() => {
          if (closed) return
          closed = true
          try {
            const payload = Buffer.concat(chunks)
            if (flags === 'a' && existsSync(targetFull)) {
              const prev = readFileSync(targetFull)
              writeFileSync(targetFull, Buffer.concat([prev, payload]))
            } else {
              writeFileSync(targetFull, payload)
            }
            stream.emit('finish')
            stream.emit('close')
            cb?.(null)
          } catch (err) {
            stream.emit('error', err)
            stream.emit('close')
            cb?.(err)
          }
        })
        return stream
      }
      return stream
    },
    end() {},
  }
}

function runFixtureExec(command, rootDir, stream) {
  const cmd = String(command || '').trim()
  if (cmd === 'echo __dsh_remote_ok__') {
    stream.emit('data', Buffer.from('__dsh_remote_ok__\n'))
    stream.emit('close', 0, null)
    return
  }
  if (cmd.startsWith('echo ')) {
    const out = cmd.slice(5).replace(/^['"]|['"]$/g, '') + '\n'
    stream.emit('data', Buffer.from(out))
    stream.emit('close', 0, null)
    return
  }
  if (cmd === 'pwd') {
    stream.emit('data', Buffer.from('/workspace\n'))
    stream.emit('close', 0, null)
    return
  }
  if (cmd === 'whoami') {
    stream.emit('data', Buffer.from('tester\n'))
    stream.emit('close', 0, null)
    return
  }
  if (cmd === 'uname' || cmd === 'uname -a') {
    stream.emit('data', Buffer.from('Linux dsh-fixture 6.8.0 x86_64 GNU/Linux\n'))
    stream.emit('close', 0, null)
    return
  }
  if (cmd === 'bigout') {
    stream.emit('data', Buffer.alloc(80 * 1024, 'A'))
    stream.emit('close', 0, null)
    return
  }
  if (cmd.startsWith('cat ')) {
    const target = cmd.slice(4).trim()
    try {
      const { full } = resolveVirtualPath(rootDir, target)
      stream.emit('data', readFileSync(full))
      stream.emit('close', 0, null)
    } catch (err) {
      stream.stderr.emit('data', Buffer.from(`cat: ${target}: ${err.message}\n`))
      stream.emit('close', 1, null)
    }
    return
  }
  if (cmd.startsWith('exit ')) {
    const code = Number.parseInt(cmd.slice(5).trim(), 10)
    stream.emit('close', Number.isFinite(code) ? code : 1, null)
    return
  }
  if (cmd.startsWith('sleep ')) {
    const sec = Math.max(0.05, Number(cmd.slice(6).trim()) || 1)
    const timer = setTimeout(() => stream.emit('close', 0, null), sec * 1000)
    stream._cancel = () => clearTimeout(timer)
    return
  }
  stream.emit('data', Buffer.from(`fixture-exec: ${cmd}\n`))
  stream.emit('close', 0, null)
}

/**
 * Starts a zero-dependency local SSH/SFTP/PTY/Forward test fixture with real TCP listeners.
 */
export async function startSshFixture({
  user = 'tester',
  password = 'testpass',
  rootDir: providedRootDir = null,
} = {}) {
  const rootDir = providedRootDir || mkdtempSync(join(tmpdir(), 'dsh-ssh-fixture-'))
  const ownedRoot = !providedRootDir
  const keyDir = mkdtempSync(join(tmpdir(), 'dsh-ssh-keys-'))
  const privateKeyPath = join(keyDir, 'id_rsa_fixture')
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  })
  writeFileSync(privateKeyPath, privateKey, { mode: 0o600 })
  const expectedKeyText = privateKey.trim()

  // Seed sample file for SFTP listing/read tests.
  if (!existsSync(join(rootDir, 'hello.txt'))) {
    writeFileSync(join(rootDir, 'hello.txt'), 'hello from ssh fixture\n', 'utf8')
  }

  // Real TCP server simulating the SSH port (so raw TCP reachability / Telnet / connect errors work).
  const sshTcpSockets = new Set()
  const sshServer = net.createServer((sock) => {
    sshTcpSockets.add(sock)
    sock.on('error', () => { /* ignore client-side destroy / ECONNRESET */ })
    sock.on('close', () => sshTcpSockets.delete(sock))
    try { sock.write('SSH-2.0-DSH_Fixture_1.0\r\n') } catch { /* ignore */ }
  })
  await new Promise((res, rej) => {
    sshServer.once('error', rej)
    sshServer.listen(0, '127.0.0.1', res)
  })
  const port = sshServer.address().port

  // Real TCP echo server for local port forwarding tests.
  const echoSockets = new Set()
  const echoServer = net.createServer((sock) => {
    echoSockets.add(sock)
    sock.on('error', () => { /* ignore client-side destroy / ECONNRESET */ })
    sock.on('close', () => echoSockets.delete(sock))
    sock.on('data', (chunk) => { try { sock.write(chunk) } catch { /* ignore */ } })
  })
  await new Promise((res, rej) => {
    echoServer.once('error', rej)
    echoServer.listen(0, '127.0.0.1', res)
  })
  const echoPort = echoServer.address().port

  const activeClients = new Set()

  class FixtureSshClient extends EventEmitter {
    constructor() {
      super()
      this._closed = false
      this._sock = null
      activeClients.add(this)
    }

    connect(opts = {}) {
      const targetHost = opts.host || '127.0.0.1'
      const targetPort = Number(opts.port || 22)

      const finishConnect = () => {
        const userOk = opts.username === user
        const passOk = typeof opts.password === 'string' && opts.password === password
        const keyStr = Buffer.isBuffer(opts.privateKey) ? opts.privateKey.toString('utf8').trim() : String(opts.privateKey || '').trim()
        const keyOk = Boolean(keyStr) && keyStr === expectedKeyText
        if (!userOk || (!passOk && !keyOk)) {
          queueMicrotask(() => {
            if (!this._closed) this.emit('error', new Error('All configured authentication methods failed'))
          })
          return
        }
        queueMicrotask(() => {
          if (!this._closed) this.emit('ready')
        })
      }

      if (opts.sock) {
        // Jump-host tunnelled socket
        this._sock = opts.sock
        queueMicrotask(finishConnect)
        return
      }

      if (targetPort !== port || !['127.0.0.1', 'localhost'].includes(targetHost)) {
        const probe = net.connect({ host: targetHost, port: targetPort })
        probe.setTimeout(Math.min(1500, opts.readyTimeout || 1500))
        probe.once('connect', () => {
          probe.destroy()
          this.emit('error', new Error('Unexpected non-fixture target'))
        })
        probe.once('timeout', () => {
          probe.destroy()
          this.emit('error', new Error(`Timed out while waiting for handshake (${targetHost}:${targetPort})`))
        })
        probe.once('error', (err) => {
          this.emit('error', err)
        })
        return
      }

      const tcp = net.connect({ host: '127.0.0.1', port })
      this._sock = tcp
      let connected = false
      tcp.once('connect', () => {
        connected = true
        finishConnect()
      })
      tcp.on('error', (err) => {
        if (!connected && !this._closed) this.emit('error', err)
      })
    }

    exec(command, cb) {
      const stream = new EventEmitter()
      stream.stderr = new EventEmitter()
      stream.signal = (sig) => {
        stream._cancel?.()
        stream.emit('close', null, sig || 'KILL')
      }
      stream.close = () => {
        stream._cancel?.()
        stream.emit('close', null, null)
      }
      queueMicrotask(() => {
        cb(null, stream)
        queueMicrotask(() => runFixtureExec(command, rootDir, stream))
      })
    }

    sftp(cb) {
      queueMicrotask(() => cb(null, createFakeSftp(rootDir)))
    }

    shell(opts, cb) {
      if (typeof opts === 'function') {
        cb = opts
        opts = {}
      }
      const stream = new EventEmitter()
      stream.cols = opts?.cols || 120
      stream.rows = opts?.rows || 40
      let lineBuf = ''
      stream.setWindow = (rows, cols) => {
        stream.rows = rows
        stream.cols = cols
      }
      stream.write = (chunk) => {
        const text = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk ?? '')
        lineBuf += text
        if (text.includes('\r') || text.includes('\n')) {
          const lines = lineBuf.split(/\r?\n|\r/)
          lineBuf = lines.pop() || ''
          for (const rawLine of lines) {
            const line = rawLine.replace(/\x1b\[200~|\x1b\[201~/g, '').trim()
            if (line === 'exit') {
              queueMicrotask(() => {
                stream.emit('data', 'logout\r\n')
                stream.emit('close')
              })
            } else if (line) {
              queueMicrotask(() => {
                stream.emit('data', `${line}\r\n$ `)
              })
            } else {
              queueMicrotask(() => stream.emit('data', '\r\n$ '))
            }
          }
        }
        return true
      }
      stream.end = () => {
        queueMicrotask(() => stream.emit('close'))
      }
      stream.close = stream.end
      queueMicrotask(() => {
        cb(null, stream)
        queueMicrotask(() => stream.emit('data', 'fixture-shell$ '))
      })
    }

    forwardOut(_srcIp, _srcPort, dstIp, dstPort, cb) {
      const target = net.connect({ host: dstIp, port: Number(dstPort) })
      target.once('connect', () => cb(null, target))
      target.once('error', (err) => cb(err))
    }

    end() {
      if (this._closed) return
      this._closed = true
      activeClients.delete(this)
      try { this._sock?.destroy?.() } catch { /* ignore */ }
      queueMicrotask(() => this.emit('close'))
    }

    destroy() {
      this.end()
    }
  }

  setSsh2LoaderForTest(async () => ({ Client: FixtureSshClient }))

  return {
    host: '127.0.0.1',
    port,
    user,
    password,
    privateKeyPath,
    rootDir,
    echoPort,
    async close() {
      setSsh2LoaderForTest(null)
      for (const c of [...activeClients]) {
        try { c.end() } catch { /* ignore */ }
      }
      for (const s of [...sshTcpSockets]) {
        try { s.destroy() } catch { /* ignore */ }
      }
      for (const s of [...echoSockets]) {
        try { s.destroy() } catch { /* ignore */ }
      }
      await Promise.all([
        new Promise((r) => sshServer.close(() => r())),
        new Promise((r) => echoServer.close(() => r())),
      ])
      rmSync(keyDir, { recursive: true, force: true })
      if (ownedRoot) rmSync(rootDir, { recursive: true, force: true })
    },
  }
}
