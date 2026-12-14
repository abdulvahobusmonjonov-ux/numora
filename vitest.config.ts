import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// On Windows a lowercase drive letter (e.g. VS Code's "c:\") makes Vitest load
// itself twice ("failed to find the runner"); normalise it to uppercase.
const root = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase())

export default defineConfig({
  root,
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
