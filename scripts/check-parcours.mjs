// فحص مسار الحريف على الموقع المحلّي — بحساب مواطن التجربة (كلمة سرّ التجربة من .env.local، لا تُطبع).
// node scripts/check-parcours.mjs
import { createServerClient } from '@supabase/ssr'

process.loadEnvFile('.env.local')
const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DEMO_PASSWORD } = process.env
const SITE = process.env.SITE_URL ?? 'http://localhost:3300'
const COOKIE = 'labina-session' // lib/session-cookie.ts
for (const url of [SUPABASE_URL, SITE]) {
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url ?? '')) throw new Error('local only')
}

async function cookiesFor(email) {
  const jar = new Map()
  const client = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: { name: COOKIE },
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => {
        for (const { name, value } of list) value ? jar.set(name, value) : jar.delete(name)
      },
    },
  })
  const { error } = await client.auth.signInWithPassword({ email, password: DEMO_PASSWORD })
  if (error) throw new Error(`${email}: ${error.message}`)
  return [...jar].map(([name, value]) => `${name}=${value}`).join('; ')
}

async function get(path, cookie) {
  const res = await fetch(SITE + path, { redirect: 'manual', headers: cookie ? { cookie } : {} })
  const html = res.status === 200 ? await res.text() : ''
  return { status: res.status, location: res.headers.get('location'), html }
}

let failures = 0
const check = (label, ok) => {
  if (!ok) failures++
  console.log(ok ? '✓' : '✗', label)
}

// 1. الصفحة العمومية: الأنواع، المعطيات، الملخّص — بلا حساب
const start = await get('/ar/commencer')
check('ابدأ مشروعك: الأنواع المحسوبة إلى المحاكي، والتي على البلان إلى الخطوة الثانية', start.status === 200 && start.html.includes('/ar/simulateur?kind=construction') && start.html.includes('/ar/commencer?type=immeuble') && start.html.includes('/ar/commencer?type=existant'))
const details = await get('/ar/commencer?type=immeuble')
check('عمارة: الولاية، المدينة، المساحة، الطوابق، قدّاش عندك، عندك بلان؟', details.status === 200 && ['name="gov"', 'name="ville"', 'name="surface"', 'name="etages"', 'name="budget"', 'name="plan"'].every((x) => details.html.includes(x)))
const usine = await get('/ar/commencer?type=usine')
check('مصنع: بلا سؤال الطوابق', usine.status === 200 && !usine.html.includes('name="etages"'))
const recap = await get('/ar/commencer?type=immeuble&etape=recap&gov=61&ville=Sakiet&surface=400&etages=4&budget=250000&plan=non')
const target = '/ar/citoyen/demandes/nouvelle?travaux=immeuble&gov=61&ville=Sakiet&surface=400&etages=4&budget=250000&plan=non'
check('الملخّص: «ابعثلنا» يمرّ بالتسجيل ويرجع للنموذج معمّراً', recap.status === 200 && recap.html.includes(`/ar/citoyen/inscription?next=${encodeURIComponent(target).replace(/&/g, '&amp;')}`))
check('الملخّص: بلا بلان ← رابط المعماريين', recap.html.includes('/ar/architectes'))
const home = await get('/ar')
check('الصفحة الأولى: «ابدأ مشروعك»', home.status === 200 && home.html.includes('id="hero-start"') && home.html.includes('href="/ar/commencer"'))

// 2. النموذج في فضاء الحريف: يطلب الحساب، ثمّ معمّر
const anon = await get(target)
check('النموذج بلا حساب ← الدخول', anon.status >= 300 && anon.status < 400 && (anon.location ?? '').includes('/connexion'))
const citizen = await cookiesFor('tn29000001@citoyen.labina.invalid')
const form = await get(target, citizen)
check('النموذج للحريف: 200', form.status === 200)
// React يكتب الاختيار الافتراضي «selected» على الخيار، والقيم الافتراضية «value»
const selectedGov = /<option[^>]*value="61"[^>]*selected|<option[^>]*selected[^>]*value="61"/.test(form.html)
const filled = ['value="Sakiet"', 'value="400"', 'value="4"', 'value="250000"'].every((x) => form.html.includes(x))
const planNo = /value="non"[^>]*checked|checked[^>]*value="non"/.test(form.html)
check('معمّر: الولاية صفاقس، المدينة، المساحة، الطوابق، قدّاش عندك، بلا بلان', selectedGov && filled && planNo)
check('حقول على البلان: البلان، المعماري، عندك بلان؟، قدّاش عندك', ['name="plan_file"', 'name="architect_id"', 'name="has_plan"', 'name="budget_amount"', 'name="work_kind"', 'value="immeuble"'].every((x) => form.html.includes(x)))
const house = await get('/ar/citoyen/demandes/nouvelle?travaux=construction', citizen)
check('بناء دار: «قدّاش عندك» زادة', house.status === 200 && house.html.includes('name="budget_amount"'))
const kinds = await get('/ar/citoyen/demandes/nouvelle', citizen)
check('شاشة الأنواع: المحسوبة والتي على البلان', kinds.status === 200 && kinds.html.includes('?travaux=cloture') && kinds.html.includes('?travaux=extension'))

console.log(failures === 0 ? 'ALL OK' : `${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)
