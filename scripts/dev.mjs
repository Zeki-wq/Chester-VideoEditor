import { spawn } from 'node:child_process'

const PORT = 5173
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

const ok = await waitForServer()
if (!ok) {
  console.error('Vite sunucusu başlatılamadı.')
  vite.kill()
  process.exit(1)
}

const electron = spawn('npx', ['electron', '.'], {
  shell: true,
  stdio: 'inherit',
  env: { ...process.env, VITE_DEV_SERVER_URL: url },
})

electron.on('close', () => {
  vite.kill()
  process.exit(0)
})

process.on('SIGINT', () => {
  vite.kill()
  electron.kill()
  process.exit(0)
})
