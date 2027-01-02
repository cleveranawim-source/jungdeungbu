/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Firebase Hosting(mjuc1416.web.app) 뿌리에서 연다. 예전 GitHub Pages 주소는 redirect/ 가 새 주소로 넘긴다.
  base: '/',
  plugins: [react()],
  // 화면 수정으로 Firebase SDK 청크가 바뀌지 않게 분리한다.
  // 누구나 보는 화면은 정적 import, 선생님·관리 화면만 그 주소로 들어올 때 따로 받는다(app/App.tsx).
  build: {
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'firebase', test: /node_modules[\\/](?:@firebase|firebase)[\\/]/ }],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 20000,
  },
})
