import { spawn } from 'node:child_process'
import net from 'node:net'

const requestedPort = Number(process.env.VITE_PORT || 5174)

function canListen(port) {
  return new Promise((resolve) => {
    const probe = net.createServer()
    probe.once('error', () => resolve(false))
    probe.once('listening', () => probe.close(() => resolve(true)))
    probe.listen(port)
  })
}

let PORT = requestedPort
for (let offset = 0; offset < 20; offset += 1) {
  if (await canListen(requestedPort + offset)) {
    PORT = requestedPort + offset
    break
  }
}
const url = `http://localhost:${PORT}`

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], {
  shell: true,
  stdio: 'inherit',
})

async function waitForServer() {
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(url)
      if (res.ok) return true
    } catch {}
    await new Promise((r) => setTimeout(r, 500))
  }
  return false
}

function killTree(child) {
  if (!child || !child.pid) return
  if (process.platform === 'win32') {
    spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  } else {
    try {
      child.kill('SIGTERM')
    } catch {}
  }
}

const ok = await waitForServer()
if (!ok) {
  console.error('Vite sunucusu başlatılamadı.')
  killTree(vite)
  process.exit(1)
}

const electron = spawn('npx', ['electron', '.'], {
  shell: true,
  stdio: 'inherit',
  env: { ...process.env, VITE_DEV_SERVER_URL: url },
})

electron.on('close', () => {
  killTree(vite)
  process.exit(0)
})

process.on('SIGINT', () => {
  killTree(vite)
  killTree(electron)
  process.exit(0)
})
