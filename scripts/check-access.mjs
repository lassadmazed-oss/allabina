// فحص الفصل بين الفضاءات — السيناريو 15 من كرّاس الشروط:
// «Les droits d'accès sont respectés entre les trois espaces.»
//
//   npm run check:access        (القاعدة المحلّية والموقع المحلّي شغّالان، بعد seed:demo)
//
// يدخل بكلّ حساب تجربة، ويطلب كلّ صفحة، ويقارن بما تقوله مصفوفة الأدوار.
// محلّي فقط: يرفض أن يشتغل على عنوان غير 127.0.0.1 / localhost.
import { createServerClient } from '@supabase/ssr'

process.loadEnvFile('.env.local')
const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DEMO_PASSWORD } = process.env
const SITE = process.env.SITE_URL ?? 'http://localhost:3300'
const COOKIE = 'labina-session' // lib/session-cookie.ts

for (const url of [SUPABASE_URL, SITE]) {
  const host = new URL(url).hostname
  if (host !== '127.0.0.1' && host !== 'localhost') {
    console.error(`فحص محلّي فقط — العنوان ${host} ليس محلّياً.`)
    process.exit(1)
  }
}
if (!DEMO_PASSWORD) {
  console.error('DEMO_PASSWORD غير معرَّف في .env.local')
  process.exit(1)
}

/** كعكات جلسةٍ لحساب — بنفس المكتبة التي يستعملها الموقع */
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

async function visit(path, cookie) {
  const res = await fetch(SITE + path, { redirect: 'manual', headers: cookie ? { cookie } : {} })
  if (res.status >= 300 && res.status < 400) {
    const to = new URL(res.headers.get('location'), SITE).pathname
    return { outcome: to.endsWith('/connexion') ? 'login' : to.endsWith('/interdit') ? 'forbidden' : `→ ${to}`, html: '' }
  }
  const html = await res.text()
  // في وضع التطوير قد يصل التحويل داخل الصفحة لا في الرأس
  const soft = html.match(/NEXT_REDIRECT;(?:replace|push);([^;]+);/)
  if (soft) return { outcome: soft[1].endsWith('/connexion') ? 'login' : soft[1].endsWith('/interdit') ? 'forbidden' : `→ ${soft[1]}`, html: '' }
  return { outcome: res.status === 200 ? 'ok' : String(res.status), html }
}

/** هل الحقل داخل نموذج يُرسَل؟ البطاقة تُعرض للقراءة خارج أيّ <form> */
const inForm = (html, needle) => html.split('<form').slice(1).some((chunk) => chunk.split('</form>')[0].includes(needle))

const STAFF = ['direction', 'admin', 'technique', 'achats', 'finance', 'ingenieur', 'commercial']
const ALL_STAFF = Object.fromEntries(STAFF.map((s) => [s, 'ok']))
const only = (...who) => Object.fromEntries(STAFF.map((s) => [s, who.includes(s) ? 'ok' : 'forbidden']))

// الصفحة ← ما ينتظر كلّ حساب. «fournisseur» و«anonyme» في كلّ سطر.
const PAGES = [
  ['/ar/admin', { ...ALL_STAFF, fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/categories', { ...ALL_STAFF, fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/materiaux', { ...ALL_STAFF, fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/materiaux/nouveau', { ...only('direction', 'admin', 'technique'), fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/prix', { ...only('direction', 'admin', 'technique', 'achats', 'finance', 'ingenieur'), fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/fournisseurs', { ...ALL_STAFF, fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/utilisateurs', { ...only('direction'), fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/journal', { ...only('direction', 'admin', 'finance'), fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/fournisseur', { ...only(), fournisseur: 'ok', anonyme: 'login' }],
  ['/ar/fournisseur/produits', { ...only(), fournisseur: 'ok', anonyme: 'login' }],
  ['/ar/fournisseur/entreprise', { ...only(), fournisseur: 'ok', anonyme: 'login' }],
]

const sessions = { anonyme: '' }
for (const who of [...STAFF, 'fournisseur']) sessions[who] = await cookiesFor(`${who}@labina.test`)

let failures = 0
for (const [path, expected] of PAGES) {
  const got = {}
  for (const who of Object.keys(expected)) got[who] = (await visit(path, sessions[who])).outcome
  const wrong = Object.keys(expected).filter((who) => got[who] !== expected[who])
  failures += wrong.length
  console.log(`${wrong.length ? '✗' : '✓'} ${path}`)
  for (const who of wrong) console.log(`    ${who}: انتظرنا ${expected[who]} فجاء ${got[who]}`)
}

// ما لا يكفيه رمز الحالة: ماذا في الصفحة نفسها؟
const cement = await visit('/ar/admin/materiaux?q=CEM', sessions.direction)
const id = cement.html.match(/\/ar\/admin\/materiaux\/([0-9a-f-]{36})/)?.[1]
if (!id) {
  console.log('✗ لم أجد مادّة الإسمنت — هل زُرعت بيانات التجربة؟')
  failures++
} else {
  const fiche = `/ar/admin/materiaux/${id}`
  const checks = [
    ['المهندس يرى السعر ولا يجد نموذجاً يبدّله', 'ingenieur', (h) => h.includes('TTC') && !h.includes('name="amount"') && !h.includes('name="decision"')],
    ['العون التجاري لا يرى أيّ سعر في بطاقة المادّة', 'commercial', (h) => !h.includes('TTC') && !h.includes('name="amount"')],
    ['المسؤول المالي يرى الأسعار ولا يثبّت مرجعياً', 'finance', (h) => h.includes('TTC') && !h.includes('name="amount"')],
    ['مسؤول الشراءات يثبّت المرجعي ولا يعدّل بطاقة المادّة', 'achats', (h) => h.includes('name="amount"') && !inForm(h, 'name="name_fr"')],
    ['المسؤول التقني يعدّل البطاقة ولا يصادق على عرض', 'technique', (h) => inForm(h, 'name="name_fr"') && !h.includes('name="decision"') && !h.includes('name="derived_from"')],
  ]
  for (const [label, who, test] of checks) {
    const { outcome, html } = await visit(fiche, sessions[who])
    const pass = outcome === 'ok' && test(html)
    if (!pass) failures++
    console.log(`${pass ? '✓' : '✗'} ${label}${pass ? '' : ` (${outcome})`}`)
  }

  // المزوّد: لا سعر مرجعي ولا عرض مزوّدٍ آخر في أيّ صفحة من فضائه
  const supplierPages = await Promise.all(['/ar/fournisseur', '/ar/fournisseur/produits'].map((p) => visit(p, sessions.fournisseur)))
  const leak = supplierPages.some(({ html }) => /is_reference|reference_amount|مرجعي الجاري/.test(html))
  if (leak) failures++
  console.log(`${leak ? '✗' : '✓'} فضاء المزوّد بلا سعر مرجعي`)
}

console.log(failures ? `\n${failures} خلل في الفصل بين الفضاءات.` : '\nالفصل بين الفضاءات سليم.')
process.exit(failures ? 1 : 0)
