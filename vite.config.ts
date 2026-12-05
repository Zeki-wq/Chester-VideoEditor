import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command }) => ({
  base: './',
  plugins: [react()],
  define: {
    __DEV_MCP_PATH__: command === 'serve' ? JSON.stringify(path.resolve(__dirname, 'mcp/chester-mcp.mjs')) : '""',
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    target: 'chrome120',
  },
}))
