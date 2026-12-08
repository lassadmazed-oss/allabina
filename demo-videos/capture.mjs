// يصوّر شاشات الموقع الحقيقي (المحلّي، ببيانات المثال) لفيديو واحد:
//   node demo-videos/capture.mjs <sol|peinture|faience|sanitaire|architecte|interieur>
// عرض الهاتف 390، وكثافة 3 (صور حادّة في فيديو 1080). يحتاج الموقع المحلّي على 3300،
// و`node demo-videos/seed-demo.mjs` قبله. لا يكتب شيئاً خارج القاعدة المحلّية.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { createClient } from '@supabase/supabase-js'
import { clientOptions } from '../scripts/lib/auth-user.mjs'
import { SUBJECTS } from './subjects.mjs'
import { CONTEXT, HIDE_ALWAYS, makeShooter } from './shoot-lib.mjs'

const TOOLS = process.env.VIDEO_TOOLS
if (!TOOLS) throw new Error('VIDEO_TOOLS: folder holding node_modules/playwright-core')
const { chromium } = createRequire(join(TOOLS, 'package.json'))('playwright-core')

const key = process.argv[2]
const s = SUBJECTS[key]
if (!s) throw new Error(`subject? ${Object.keys(SUBJECTS).join(' | ')}`)

process.loadEnvFile('.env.local')
if (!/127\.0\.0\.1|localhost/.test(process.env.SUPABASE_URL ?? '')) throw new Error('local only')
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, clientOptions())
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}

const BASE = 'http://localhost:3300'
const out = join('demo-videos', 'shots', key)
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

const partner = must(await db.from('suppliers').select('id, ref').eq('company_name', s.company).single(), 'partner')
const slug = partner.ref.toLowerCase()
// الأحدث أوّلاً، كيما الكاتالوج («ما تجيش من القدام»، 29/11/2026): القطعة الأولى هي اللي تظهر فوق
const articles = must(await db.from('partner_articles').select('id, ref, name').eq('supplier_id', partner.id).eq('status', 'published').order('created_at', { ascending: false }), 'articles')

// لوحة المواطن التجريبي: دار 120 م²، بلا اختيارات ولا معماري — كلّ فيديو يبدأ من نفس الحالة
const citizen = must(await db.from('citizens').select('id').eq('phone', '29000001').single(), 'citizen')
const draft = must(await db.from('client_projects').select('id').eq('citizen_id', citizen.id).eq('status', 'draft').maybeSingle(), 'draft')
if (draft) {
  must(await db.from('client_project_choices').delete().eq('project_id', draft.id), 'reset choices')
  must(await db.from('client_projects').update({ work_kind: 'construction', space_kind: null, housing_type: 'maison', area_m2: 120, floors: 1, architect_id: null, model_id: null }).eq('id', draft.id), 'reset board')
}
// طلبات الاتّصال السابقة لهذا الشريك تُمحى: فضاؤه يُظهر طلب الفيديو وحده
must(await db.from('partner_leads').delete().eq('supplier_id', partner.id), 'reset leads')

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--lang=ar'] })
const context = await browser.newContext(CONTEXT)
await context.addInitScript((css) => {
  document.addEventListener('DOMContentLoaded', () => {
    const st = document.createElement('style')
    st.textContent = css
    document.head.append(st)
  })
}, HIDE_ALWAYS)
const page = await context.newPage()
const manifest = { subject: key, partner: partner.ref, shots: {} }
const { settle, shoot } = makeShooter(page, out, manifest)

// الضغطة على «زيد لمشروعي» / «اختارو لمشروعي» تبعث server action: نستنّاو جوابو قبل ما نمشيو لصفحة أخرى
// (07/12/2026: لقطة «مشروعي» متاع الفايونس طلعت فارغة كي التنقّل سبق الجواب)
async function submitAndWait(button) {
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
  const posted = page.waitForResponse((r) => r.request().method() === 'POST', { timeout: 20000 }).catch(() => null)
  await button.click()
  if (!(await posted)) console.log('WARNING: no POST after the click')
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
  await page.waitForTimeout(600)
}

async function login(label) {
  await context.clearCookies()
  await page.goto(`${BASE}/ar/connexion`)
  await page.locator('form button[type=submit]', { hasText: label }).first().click()
  await page.waitForURL((u) => !u.pathname.endsWith('/connexion'), { timeout: 20000 })
}

// ─── 1. الحريف يحسب كلفة داره (عموميّ)
await page.goto(`${BASE}/ar/simulateur?kind=construction&type=maison&area=120&floors=1&stage=semi_fini#sim-steps`)
await shoot('sim', { marks: [['steps', '#sim-steps']] })

// التصميم الجديد يكتب الاسم بلا «(مثال)» ويحطّ «مثال» في شارة وحدها: نلوّجو على الاسم بلاها
const shown = s.company.replace(/\s*\(مثال\)\s*$/, '')
const isArchitect = s.trade === 'architecte'
const isInterior = s.trade === 'architecteinterieur'

if (s.category) {
  // ─── 2. الكاتالوج: الصنف يفتح على شركاته
  await page.goto(`${BASE}/ar/choix?categorie=${s.category}`)
  // شريط الشركات ما يظهرش كي تكون شركة وحدة في الصنف (02/12/2026): البطاقة اللي فيها اسمها
  await shoot('category', { marks: [['company', 'main a, main li, main article', shown]] })
  // ─── 3. كاتالوج الشركة
  await page.goto(`${BASE}/ar/choix?categorie=${s.category}&partenaire=${slug}`)
  await shoot('catalogue', { marks: [['first', 'main li', articles[0].name]] })
} else {
  // ─── 2. «اختر معماريك»
  await page.goto(`${BASE}/ar/architectes${isInterior ? '?type=interieur' : ''}`)
  // بالرابط لصفحتو: «مكتبك للعمارة» موجود زادة في «مكتبك للعمارة الداخلية»
  await shoot('architects', { marks: [['company', `main li:has(a[href$="/partenaires/${slug}"]), main li:has(a[href*="/partenaires/${slug}#"])`]] })
}

// ─── 4. صفحة الشريك
await page.goto(`${BASE}/ar/partenaires/${slug}`)
// التصميم الجديد (07/12/2026): صور الأعمال في `#works` (غلاف المزوّد، قسم «من خدمتو» عند المعماري)
await shoot('partner', { marks: [['contact', '#contact'], ['designs', '#architect-designs'], ['photos', '#works, #partner-photos'], ['articles', '#partner-articles']] })

// ─── 5. المواطن: يختار، ويطلب أن يتّصلوا به
await login('مواطن')
if (s.category) {
  const art = articles[0]
  await page.goto(`${BASE}/ar/choix/${art.ref.toLowerCase()}`)
  await shoot('article', { marks: [['choose', '#article-actions form button[type=submit], form:has(input[name="article_id"]) button[type=submit]'], ['price', '#article-price, #article-company']] })
  await submitAndWait(page.locator('form:has(input[name="article_id"]) button[type=submit]').first())
} else if (isArchitect) {
  // «اختارو لمشروعي» في رأس صفحة المعماري (ArchitectPick، للحريف برك)
  await page.goto(`${BASE}/ar/partenaires/${slug}`)
  await submitAndWait(page.locator('form:has(input[name="architect_id"]) button[type=submit]').first())
}
await page.goto(`${BASE}/ar/citoyen/projet`)
// المعماري المختار في «مشروعي» سطر وحدو (اسمو، 20 بكسل): أقلّ ارتفاع 16
await shoot('board', { marks: [['company', s.category ? 'main li, main section' : '#architecte p, main li, main section', s.category ? articles[0].name : shown, s.category ? 30 : 16], ['total', '#board-total, [id*=total]']] })

await page.goto(`${BASE}/ar/partenaires/${slug}#contact`)
await settle()
const message = s.category ? 'نحبّ نعرف السوم والآجال للدار متاعي، 120 متر.' : 'عندي أرض في صفاقس ونحبّ نعمل دار. وقتاش نجّمو نتلاقاو؟'
// لا رقم هاتف حقيقي في الفيديو: اللقطة بـ00 000 000، والإرسال برقم المواطن التجريبي ثمّ يُستبدل في القاعدة.
// التصميم الجديد: فورم المزوّد `#pv-f-name/tel/msg`، فورم المعماري `#lead-name/phone/message`
const supplierForm = (await page.locator('#pv-f-msg').count()) > 0
const F = supplierForm ? { name: '#pv-f-name', tel: '#pv-f-tel', msg: '#pv-f-msg' } : { name: '#lead-name', tel: '#lead-phone', msg: '#lead-message' }
const LEAD_NAME = 'حريف (مثال)'
await page.fill(F.name, LEAD_NAME).catch(() => {})
await page.fill(F.tel, '00000000')
await page.fill(F.msg, message)
await shoot('lead-form', { marks: [['contact', '#contact']] })
await page.fill(F.tel, '29000001')
await page.locator(`form:has(${F.msg}) button[type=submit]`).first().click()
await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
await shoot('lead-sent', { marks: [['contact', '#contact']] })
const sent = must(await db.from('partner_leads').update({ phone: '00000000', full_name: LEAD_NAME }).eq('supplier_id', partner.id).in('phone', ['29000001', '+21629000001', '21629000001']).select('id'), 'mask lead phone')
if (sent.length === 0) console.log('WARNING: no lead recorded')

// ─── 6. الشريك في فضائه: الطلب وصله
// حساب التجربة «مزوّد» يُربط مؤقّتاً بشركة المثال (المعماري له حسابه cabinet@)
let restore = null
if (!isArchitect) {
  const login = must(await db.from('suppliers').select('id, user_id').eq('ref', 'FRN-0001').single(), 'demo supplier user')
  restore = login
  must(await db.from('suppliers').update({ user_id: null }).eq('id', login.id), 'detach')
  must(await db.from('suppliers').update({ user_id: login.user_id }).eq('id', partner.id), 'attach')
}
try {
  await login(isArchitect ? 'مكتب معماري' : 'مزوّد')
  await page.goto(`${BASE}/ar/fournisseur/contacts`)
  // البطاقة تُعرف بالرسالة (02/12/2026): رقم الهاتف ما عادش يظهر في قائمة الطلبات
  await shoot('portal-leads', { marks: [['lead', 'main li, main article, main div', message.slice(0, 14)]] })
  await page.goto(`${BASE}/ar/fournisseur`)
  await shoot('portal-home', {})
} finally {
  if (restore) {
    must(await db.from('suppliers').update({ user_id: null }).eq('id', partner.id), 'detach demo')
    must(await db.from('suppliers').update({ user_id: restore.user_id }).eq('id', restore.id), 'restore')
  }
}

// ─── 7. معرض النماذج باسم المعماري
if (isArchitect) {
  await context.clearCookies()
  await page.goto(`${BASE}/ar/modeles/villa-220`)
  await shoot('model', { marks: [['architect', 'main a, main div, main p', shown]] })
}

writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2))
await browser.close()
console.log(`→ ${out}`)
