// لقطات الفيديوهات العامّة — المواطن، المهني، والشركة:
//   node demo-videos/capture-general.mjs <citoyen|pro|societe>
// نفس طريقة capture.mjs: الموقع المحلّي على 3300، عرض 390، كثافة 3. لا رقم هاتف حقيقي في اللقطات.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { createClient } from '@supabase/supabase-js'
import { clientOptions } from '../scripts/lib/auth-user.mjs'
import { CONTEXT, HIDE_ALWAYS, makeShooter } from './shoot-lib.mjs'

const TOOLS = process.env.VIDEO_TOOLS
if (!TOOLS) throw new Error('VIDEO_TOOLS: folder holding node_modules/playwright-core')
const { chromium } = createRequire(join(TOOLS, 'package.json'))('playwright-core')
const key = process.argv[2]
if (!['citoyen', 'pro', 'societe'].includes(key)) throw new Error('citoyen | pro | societe')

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
const manifest = { subject: key, shots: {} }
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

const SIM = `${BASE}/ar/simulateur?kind=construction&type=maison&area=120&floors=1&stage=semi_fini#sim-steps`

if (key === 'citoyen' || key === 'societe') {
  await page.goto(`${BASE}/ar`)
  await shoot('home', { marks: [['hero', 'section.hero'], ['projects', '#projects']] })
  await page.goto(`${BASE}/ar/simulateur`)
  // `/simulateur` بلا نوع يحوّل لـ`/commencer` (#project-kinds)
  await shoot('kinds', { marks: [['kinds', '#project-kinds'], ['house', 'main a, main button, main li', 'بناء دار']] })
  await page.goto(`${BASE}/ar/simulateur?kind=construction`)
  await shoot('form', { marks: [['form', '#sim-steps form, #sim-steps'], ['area', 'main .wz-field, main fieldset, main label, main div', 'المساحة']] })
  await page.goto(SIM)
  // الورقة الجديدة: المجموع بالأداء (`#sim-total-other`) في وسطها، والمدى في السوق تحتو
  await shoot('result', { marks: [['steps', '#sim-steps'], ['total', '#sim-total-other, #sim-total'], ['range', '#sim-range']] })
  await page.goto(`${BASE}/ar/modeles`)
  await shoot('models', { marks: [['list', '#models-list'], ['first', '#models-list li']] })
  await page.goto(`${BASE}/ar/modeles/villa-220`)
  await shoot('model', {})
  await page.goto(`${BASE}/ar/choix`)
  await shoot('choices', { marks: [['companies', '#brands']] })
  await page.goto(`${BASE}/ar/architectes`)
  // بالرابط لصفحتو: «مكتبك للعمارة» موجود زادة في «مكتبك للعمارة الداخلية»
  await shoot('architects', { marks: [['first', 'main li:has(a[href$="/partenaires/frn-0005"]), main li:has(a[href*="/partenaires/frn-0005#"])']] })
}

if (key === 'citoyen') {
  // اللوحة: دار 120 م²، أرضية ودهن من شركاء المثال، والمعماري المثال
  const citizen = must(await db.from('citizens').select('id').eq('phone', '29000001').single(), 'citizen')
  const draft = must(await db.from('client_projects').select('id').eq('citizen_id', citizen.id).eq('status', 'draft').maybeSingle(), 'draft')
  if (draft) {
    must(await db.from('client_project_choices').delete().eq('project_id', draft.id), 'reset choices')
    must(await db.from('client_projects').update({ work_kind: 'construction', space_kind: null, housing_type: 'maison', area_m2: 120, floors: 1, architect_id: null, model_id: null }).eq('id', draft.id), 'reset board')
  }
  await login('مواطن')
  const picks = must(await db.from('choice_catalogue').select('article_id, ref, name, category_code').in('category_code', ['revetement-sol', 'peinture', 'sanitaire']), 'catalogue')
  for (const cat of ['revetement-sol', 'peinture', 'sanitaire']) {
    const a = picks.find((p) => p.category_code === cat)
    if (!a) continue
    await page.goto(`${BASE}/ar/choix/${a.ref.toLowerCase()}`)
    await settle()
      await submitAndWait(page.locator('form:has(input[name="article_id"]) button[type=submit]').first())
  }
  // «اختارو لمشروعي» في رأس صفحة المعماري (ArchitectPick)
  await page.goto(`${BASE}/ar/partenaires/frn-0005`)
  await settle()
  await submitAndWait(page.locator('form:has(input[name="architect_id"]) button[type=submit]').first())
  await page.goto(`${BASE}/ar/citoyen/projet`)
  await shoot('board', { marks: [['categories', '#board-categories'], ['total', '#board-grand-total, #board-total'], ['architect', '#architecte']] })
  await page.goto(`${BASE}/ar/citoyen/demandes/nouvelle`)
  await shoot('request', { marks: [['kinds', '#nr-kinds']] })
  await page.goto(`${BASE}/ar/citoyen`)
  // فضاء الحريف الجديد: «دارك وصلت للمرحلة…» في الأعلى
  await shoot('space', { marks: [['first', '#client-news, main li, main article']] })
}

if (key === 'pro' || key === 'societe') {
  await context.clearCookies()
  await page.goto(`${BASE}/ar/professionnels`)
  await settle()
  if (key === 'pro') {
    await shoot('pros', { marks: [['form', '#form']] })
    await page.fill('#pro-name', 'اسمك ولقبك (مثال)')
    await page.fill('#pro-phone', '00000000')
    await page.selectOption('#pro-craft', 'macon').catch(() => {})
    await page.selectOption('#pro-gov', '61').catch(() => {})
    await page.fill('#pro-experience', '12').catch(() => {})
    await page.fill('#pro-about', 'بناء ديار وفيلات في صفاقس: بلوك، تبليط وتلييس. خدمت في أكثر من عشرين دار.')
    await shoot('pros-form', { marks: [['form', '#form'], ['about', '#pro-about']] })
    // الإرسال برقم المواطن التجريبي، ثمّ يُستبدل في القاعدة: لا رقم حقيقي يبقى
    await page.fill('#pro-phone', '29000001')
    await page.locator('#form button[type=submit], form:has(#pro-about) button[type=submit]').first().click()
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
    await page.waitForURL(/envoye=1/, { timeout: 20000 }).catch(() => console.log('note: no confirmation URL'))
    await shoot('pros-sent', { marks: [['recu', '#recu']] })
    const pros = await db.from('pro_applications').update({ phone: '00000000' }).eq('phone', '29000001').select('id')
    if (pros.error) console.log('note: pro applications table:', pros.error.message)
  } else {
    await shoot('pros', { marks: [['form', '#form']] })
    await page.goto(`${BASE}/ar/partenaires`)
    await shoot('partners', {})
    await page.goto(`${BASE}/ar/contact`)
    await shoot('contact', {})
  }
}

writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2))
await browser.close()
console.log(`→ ${out}`)
