import { defineConfig } from 'vitest/config'

// GitHub Pages serves the site under /epiclock/
export default defineConfig({
  base: '/epiclock/',
  test: { environment: 'node', passWithNoTests: true },
})
