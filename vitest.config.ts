import {defineConfig} from 'vitest/config'
export default defineConfig({test:{include:['game/**/*.test.ts','server/**/*.test.ts','tests/**/*.test.ts'],testTimeout:30000}})
