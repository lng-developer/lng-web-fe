import react from '@vitejs/plugin-react'
import { createHash, randomUUID } from 'node:crypto'
import type { ClientRequest, IncomingMessage } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnv, type ProxyOptions } from 'vite'
import { defineConfig } from 'vitest/config'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, rootDir, '')
  const releaseId = command === 'build' ? randomUUID() : ''
  const devProxyTarget = env.DEV_API_PROXY_TARGET?.trim()
  const apiProxy: ProxyOptions = {
    target: devProxyTarget || env.VITE_API_BASE_URL || 'http://localhost:3000',
    changeOrigin: true,
  }
  if (devProxyTarget) {
    const upstreamOrigin = new URL(devProxyTarget).origin
    apiProxy.configure = (proxy) => {
      const forwardLocalOrigin = (outgoing: ClientRequest, incoming: IncomingMessage) => {
        const { host, origin } = incoming.headers
        if (
          host &&
          /^(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(host) &&
          (origin === `http://${host}` || origin === `https://${host}`)
        ) {
          outgoing.setHeader('origin', upstreamOrigin)
        }
      }
      proxy.on('proxyReq', forwardLocalOrigin)
      proxy.on('proxyReqWs', forwardLocalOrigin)
    }
  }
  const directChatSocket = Boolean(env.VITE_DEV_CHAT_SOCKET_URL?.trim().replace(/\/+$/, ''))

  return {
    define: { 'import.meta.env.VITE_RELEASE_ID': JSON.stringify(releaseId) },
    plugins: [
      react(),
      {
        name: 'release-marker',
        apply: 'build',
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: 'release.json',
            source: JSON.stringify({ releaseId }),
          })
        },
      },
    ],
    css: {
      modules: {
        generateScopedName:
          command === 'build'
            ? (name, filename) => {
                const file = path.relative(rootDir, filename).replaceAll('\\', '/')
                const scope = createHash('sha256').update(file).digest('base64url').slice(0, 8)
                return `_${name}_${scope}`
              }
            : undefined,
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(rootDir, 'src'),
      },
    },
    server: {
      port: 5173,
      open: true,
      proxy: {
        '/api': apiProxy,
        '/socket.io': {
          ...apiProxy,
          ws: true,
          // Reject stale clients on the old proxy when chat connects directly.
          bypass: directChatSocket ? () => false : undefined,
        },
      },
    },
    build: {
      cssMinify: 'lightningcss',
      rollupOptions: {
        input: {
          app: path.resolve(rootDir, 'index.html'),
          msalPopup: path.resolve(rootDir, 'msal-popup.html'),
        },
        output: {
          chunkFileNames: 'assets/[hash].js',
          manualChunks(id) {
            // Share compressed styles across pages while keeping Portal, HR and Auth separate.
            const feature = id.match(/\/src\/features\/([^/]+)\/.*\.module\.scss$/)
            if (feature) return `${feature[1]}-styles`

            // Share dashboard chart components and formatters across the two lazy dashboard routes.
            if (
              id.includes('/features/foundation/') ||
              id.endsWith('/system/pages/SystemDashboardPage.tsx')
            )
              return 'dashboard-pages'

            // Keep shared appearance controls in the shell and charts out of the startup path.
            if (id.endsWith('/src/app/layout/AppShell.tsx') || id.includes('/src/shared/theme/'))
              return 'app-shell'
            if (id.includes('/node_modules/recharts/')) return 'vendor-charts'

            // Share one lazy chunk between the Production workbench and scores.
            if (id.includes('/portal/production/pages/')) return 'production-pages'

            // Group the task and file views without importing the Production and Scores workbenches.
            if (/\/portal\/design\/pages\/(IdeaTasks|PsdTasks|PsdFileWorkspace)Page\.tsx$/.test(id))
              return 'design-tasks'

            if (id.includes('/portal/extensions/pages/')) return 'extension-pages'

            // Keep the vendor catalog, cost centers and their editors in one lazy chunk.
            if (/\/portal\/vendors\/pages\/.*\.tsx$/.test(id)) return 'vendor-pages'

            // Share one lazy chunk across finance and report pages, separate from the import modal.
            if (/\/portal\/(finance|reports)\/pages\/.*Page\.tsx$/.test(id)) return 'finance-pages'

            // Share one lazy chunk across Fulfillment, Shipment and vendor handoff tools.
            if (
              /\/portal\/(fulfillment|shipments|vendor-submissions)\/(pages|components)\/.*\.tsx$/.test(
                id,
              ) &&
              !id.endsWith('/FulfillmentBackLink.tsx')
            ) {
              return 'tracking-workbenches'
            }

            if (id.includes('node_modules')) {
              if (
                id.includes('react') ||
                id.includes('react-dom') ||
                id.includes('react-router-dom')
              ) {
                return 'vendor-react'
              }
              if (
                id.includes('antd') ||
                id.includes('@ant-design') ||
                id.includes('@rc-component')
              ) {
                return 'vendor-antd'
              }
              if (id.includes('@tanstack')) {
                return 'vendor-react'
              }
              if (id.includes('axios') || id.includes('dayjs') || id.includes('i18next')) {
                return 'vendor-react'
              }
              if (id.includes('@azure/msal-browser') || id.includes('@azure/msal-common')) {
                return 'vendor-msal'
              }
            }
          },
        },
      },
    },
    test: {
      projects: [
        {
          extends: true,
          test: {
            name: 'unit',
            environment: 'node',
            include: ['src/test/**/*.test.ts', 'src/test/server/**/*.test.js'],
            exclude: [
              'src/test/app/layout/coreRouteMemory.test.ts',
              'src/test/hr/api/hrApi.test.ts',
              'src/test/shared/api/client.test.ts',
            ],
          },
        },
        {
          extends: true,
          test: {
            name: 'ui',
            environment: 'jsdom',
            pool: 'forks',
            setupFiles: './src/test/setup.ts',
            include: [
              'src/test/**/*.test.tsx',
              'src/test/app/layout/coreRouteMemory.test.ts',
              'src/test/hr/api/hrApi.test.ts',
              'src/test/shared/api/client.test.ts',
            ],
          },
        },
      ],
    },
  }
})
