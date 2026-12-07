import {defineConfig, devices} from '@playwright/test'

const development='http://127.0.0.1:5178'
const production='http://127.0.0.1:5179'
const database='http://127.0.0.1:55321'

export default defineConfig({
  testDir:'e2e',
  timeout:90000,
  expect:{timeout:10000},
  workers:1,
  reporter:'list',
  use:{locale:'tr-TR',reducedMotion:'reduce',baseURL:development,trace:'off'},
  projects:[
    {name:'Chromium',use:{...devices['Pixel 7'],browserName:'chromium'}},
    {name:'iPhone WebKit',use:{...devices['iPhone 13'],browserName:'webkit'}},
  ],
  webServer:[
    {name:'Yerel üyelik ve PostgreSQL',command:'node tests/support/auth-server.mjs',url:database+'/health',timeout:60000},
    {name:'Masa',command:'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5178 --strictPort',url:development,
      env:{VITE_SUPABASE_URL:database,VITE_SUPABASE_PUBLISHABLE_KEY:'local-publishable-test-only',
        SUPABASE_URL:database,SUPABASE_SERVICE_ROLE_KEY:'local-service-test-only'}},
    {name:'Üretim kabuğu',command:'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 5179 --strictPort',url:production},
  ],
})

