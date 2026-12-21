import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const entry = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  base: '/line-boil-studio/',
  plugins: [react()],
  build: {
    rollupOptions: {
      // 한국어(/)와 영어(/en/) 두 페이지 — 같은 앱, <html lang>으로 언어 결정
      input: { main: entry('./index.html'), en: entry('./en/index.html') },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: true,
  },
})
