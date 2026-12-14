import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'

// Browser-only setup; skipped for server tests that run in the Node environment.
const isBrowser = typeof window !== 'undefined'

// jsdom does not implement scrolling.
if (isBrowser) window.scrollTo = () => {}

beforeEach(() => {
  if (isBrowser) localStorage.clear()
})
afterEach(() => {
  if (isBrowser) cleanup()
})
