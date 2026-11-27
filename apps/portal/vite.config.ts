import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

const developmentOrigin = 'http://127.0.0.1:5173'
const gatewayOrigin = 'http://localhost:8787'

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  esbuild: { jsx: 'automatic' },
  build: {
    outDir: fileURLToPath(new URL('../../dist/portal', import.meta.url)),
    emptyOutDir: true,
    license: { fileName: 'licenses/third-party.md' },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: gatewayOrigin,
        changeOrigin: true,
        configure(proxy) {
          proxy.on('proxyReq', (outgoing, incoming) => {
            if (incoming.headers.origin === developmentOrigin) outgoing.setHeader('Origin', gatewayOrigin)
          })
        },
      },
    },
  },
})
