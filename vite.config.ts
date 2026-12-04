import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { handleBoxSpec } from './server/boxSpec'
import { handleBoxStructure } from './server/boxStructure'
import { handleAiArtwork } from './server/aiArtwork'
import { createViteApiMiddleware } from './server/entrypoints/vite'

// endpoint ฝั่ง server สำหรับ AI แปลง prompt → สเปกกล่อง
// อยู่ใน dev server เพื่อเก็บ ANTHROPIC_API_KEY ไว้ฝั่ง server (ห้ามหลุดไป client)
function boxSpecApi(env: Record<string, string | undefined>): Plugin {
  return {
    name: 'box-spec-api',
    configureServer(server) {
      server.middlewares.use('/api/box-spec', (req, res) => {
        void handleBoxSpec(req, res, env)
      })
      // ทดลอง: AI ประกอบโครงสร้างกล่องจาก "ภาษาแผง" (local dev เท่านั้น — ดู server/boxStructure.ts)
      server.middlewares.use('/api/box-structure', (req, res) => {
        void handleBoxStructure(req, res, env)
      })
      // AI ออกแบบหน้าตาบน template ที่มี (local dev เท่านั้น — ดู server/aiArtwork.ts)
      server.middlewares.use('/api/ai-artwork', (req, res) => {
        void handleAiArtwork(req, res, env)
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/box-spec', (req, res) => {
        void handleBoxSpec(req, res, env)
      })
      server.middlewares.use('/api/box-structure', (req, res) => {
        void handleBoxStructure(req, res, env)
      })
      server.middlewares.use('/api/ai-artwork', (req, res) => {
        void handleAiArtwork(req, res, env)
      })
    },
  }
}

// build โหมด cloud: index.html ขอ chunk ของ CloudRoot (+ import แบบ static ของมันและ CSS) พร้อม entry เลย
// เดิม entry ต้องโหลด+รันเสร็จก่อนค่อยเริ่มขอ CloudRoot (~350 KB) ต่อคิวอีกรอบ — ทุกหน้า cloud ต้องผ่าน CloudRoot อยู่แล้ว
// (local-demo ไม่ใช้ CloudRoot จึงไม่ใส่); Editor ยังโหลดเมื่อเข้าใช้จริงเท่านั้น
function preloadCloudRoot(enabled: boolean): Plugin {
  return {
    name: 'packit-preload-cloud-root',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!enabled || !ctx.bundle) return html
        const bundle = ctx.bundle
        const root = Object.values(bundle).find((chunk) => chunk.type === 'chunk' && chunk.isDynamicEntry && chunk.moduleIds.some((id) => id.replaceAll('\\', '/').endsWith('/src/CloudRoot.tsx')))
        if (!root || root.type !== 'chunk') return html
        const entry = Object.values(bundle).find((chunk) => chunk.type === 'chunk' && chunk.isEntry)
        const skip = new Set(entry && entry.type === 'chunk' ? [entry.fileName, ...entry.imports] : [])
        const files = [root.fileName, ...root.imports].filter((file) => !skip.has(file))
        const css = [...(root.viteMetadata?.importedCss ?? [])]
        const tags = [
          ...files.map((file) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${file}` }, injectTo: 'head' as const })),
          ...css.map((file) => ({ tag: 'link', attrs: { rel: 'stylesheet', crossorigin: true, href: `/${file}` }, injectTo: 'head' as const })),
        ]
        return { html, tags }
      },
    },
  }
}

export default defineConfig(({ mode }) => {
  // Explicit opt-in sandbox: ignore both .env files and inherited public keys.
  // Normal dev/build continue using the team's existing cloud configuration.
  const localDemo = mode === 'local-demo'
  const env = localDemo
    ? { APP_ENV: 'development', VITE_APP_MODE: 'local', BOX_SPEC_BACKEND: 'mock' }
    : loadEnv(mode, process.cwd(), '')
  return {
    ...(localDemo ? {
      envDir: false as const,
      envPrefix: [],
      define: {
        'import.meta.env.VITE_APP_MODE': JSON.stringify('local'),
        'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api/v1'),
      },
    } : {}),
    plugins: [
      react(),
      {
        name: 'packit-api-v1',
        configureServer(server) {
          server.middlewares.use(createViteApiMiddleware(env))
        },
        configurePreviewServer(server) {
          server.middlewares.use(createViteApiMiddleware(env))
        },
      },
      boxSpecApi(env),
      preloadCloudRoot(env.VITE_APP_MODE?.trim() === 'cloud'),
    ],
    server: { port: 5173, strictPort: true },
  }
})
