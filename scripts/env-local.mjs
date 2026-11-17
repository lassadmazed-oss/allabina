// يكتب .env.local من القاعدة المحلّية الجارية — بلا عرض أيّ مفتاح على الشاشة.
//   npm run db:start   ثمّ   node scripts/env-local.mjs
import { execSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

let out = ''
try {
  out = execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
} catch {
  console.error('القاعدة المحلّية لا تردّ. شغّل: npm run db:start')
  process.exit(1)
}

const env = Object.fromEntries(
  out
    .split(/\r?\n/)
    .map((line) => line.match(/^([A-Z0-9_]+)="?(.*?)"?$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2]])
)

if (!env.API_URL || !env.PUBLISHABLE_KEY || !env.SECRET_KEY) {
  console.error('مخرجات supabase status ناقصة (API_URL / PUBLISHABLE_KEY / SECRET_KEY).')
  process.exit(1)
}

const example = existsSync('.env.example') ? readFileSync('.env.example', 'utf8') : ''
const demoPassword = example.match(/^DEMO_PASSWORD=(.*)$/m)?.[1]?.trim() ?? ''

writeFileSync(
  '.env.local',
  [
    '# مولَّد بـ scripts/env-local.mjs — محلّي فقط، لا يُرفع',
    `SUPABASE_URL=${env.API_URL}`,
    `SUPABASE_PUBLISHABLE_KEY=${env.PUBLISHABLE_KEY}`,
    `SUPABASE_SECRET_KEY=${env.SECRET_KEY}`,
    'SITE_URL=http://localhost:3300',
    `DEMO_PASSWORD=${demoPassword}`,
    '',
  ].join('\n')
)

console.log('.env.local كُتب (المفاتيح لا تُعرض).')
