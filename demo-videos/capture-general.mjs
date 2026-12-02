// لقطات الفيديوهات العامّة — المواطن، المهني، والشركة:
//   node demo-videos/capture-general.mjs <citoyen|pro|societe>
// نفس طريقة capture.mjs: الموقع المحلّي على 3300، عرض 390، كثافة 3. لا رقم هاتف حقيقي في اللقطات.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { createClient } from '@supabase/supabase-js'
import { clientOptions } from '../scripts/lib/auth-user.mjs'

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
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'ar-TN' })
await context.addInitScript(() => {
  document.addEventListener('DOMContentLoaded', () => {
    const st = document.createElement('style')
    st.textContent = 'nextjs-portal{display:none!important}'
    document.head.append(st)
  })
})
const page = await context.newPage()
const manifest = { subject: key, shots: {} }

async function settle() {
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
  await page.evaluate(async () => {
    await document.fonts.ready
    for (const i of document.images) i.loading = 'eager'
    const all = Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((r) => { i.addEventListener('load', r); i.addEventListener('error', r) }))))
    await Promise.race([all, new Promise((r) => setTimeout(r, 8000))])
  })
  await page.waitForTimeout(400)
}

async function shoot(name, { marks = [] } = {}) {
  await settle()
  const meta = await page.evaluate((marks) => {
    const header = document.querySelector('header.app-bar')
    const tab = document.querySelector('[data-tabbar]')
    const find = (sel, text) =>
      [...document.querySelectorAll(sel)]
        .filter((el) => (!text || el.textContent.includes(text)) && el.getBoundingClientRect().height >= 30)
        .sort((a, b) => a.getBoundingClientRect().width * a.getBoundingClientRect().height - b.getBoundingClientRect().width * b.getBoundingClientRect().height)[0]
    const rect = (el) => {
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y + window.scrollY, w: r.width, h: r.height }
    }
    const out = {}
    for (const [k, sel, text] of marks) {
      const el = find(sel, text)
      out[k] = el ? rect(el) : null
    }
    return {
      top: header ? header.getBoundingClientRect().height : 0,
      bottom: tab && getComputedStyle(tab).display !== 'none' ? tab.getBoundingClientRect().height : 0,
      docHeight: document.documentElement.scrollHeight,
      marks: out,
    }
  }, marks)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(250)
  const vp = `${name}-vp.png`
  await page.screenshot({ path: join(out, vp), animations: 'disabled' })
  const style = await page.addStyleTag({ content: '[data-tabbar]{display:none!important}' })
  const file = `${name}.png`
  await page.screenshot({ path: join(out, file), fullPage: true, animations: 'disabled' })
  await style.evaluate((el) => el.remove())
  manifest.shots[name] = { file, vp, ...meta }
  const missing = Object.entries(meta.marks).filter(([, v]) => !v).map(([k]) => k)
  console.log(`${name}: ${Math.round(meta.docHeight)}px${missing.length ? ` — missing marks: ${missing.join(', ')}` : ''}`)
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
  await shoot('home', { marks: [['hero', '#hero-actions'], ['quick', '#home-quick'], ['models', '#home-models'], ['architects', '#architects']] })
  await page.goto(`${BASE}/ar/simulateur`)
  await shoot('kinds', { marks: [['kinds', '#sim-kinds, #project-kinds'], ['house', 'main a', 'بناء دار']] })
  await page.goto(`${BASE}/ar/simulateur?kind=construction`)
  await shoot('form', { marks: [['form', '#sim-form'], ['area', '#sim-area']] })
  await page.goto(SIM)
  await shoot('result', { marks: [['steps', '#sim-steps'], ['range', '#sim-range'], ['stages', '#sim-stages']] })
  await page.goto(`${BASE}/ar/modeles`)
  await shoot('models', { marks: [['list', '#models-list'], ['first', '#models-list a, #models-list li']] })
  await page.goto(`${BASE}/ar/modeles/villa-220`)
  await shoot('model', {})
  await page.goto(`${BASE}/ar/choix`)
  await shoot('choices', { marks: [['companies', 'main section', 'الشركات']] })
  await page.goto(`${BASE}/ar/architectes`)
  await shoot('architects', { marks: [['first', 'main li, main article', 'مكتبك للعمارة']] })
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
    await page.locator('form:has(input[name="article_id"]) button[type=submit]').first().click()
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
  }
  await page.goto(`${BASE}/ar/partenaires/frn-0005#contact`)
  await settle()
  await page.locator('form:has(input[name="architect_id"]) button[type=submit]').first().click()
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
  await page.goto(`${BASE}/ar/citoyen/projet`)
  await shoot('board', { marks: [['categories', '#board-categories'], ['total', '#board-grand-total, #board-total'], ['architect', '#architecte']] })
  await page.goto(`${BASE}/ar/citoyen/demandes/nouvelle`)
  await shoot('request', { marks: [['kinds', '#nr-kinds']] })
  await page.goto(`${BASE}/ar/citoyen`)
  await shoot('space', { marks: [['first', 'main li, main article', 'DEM-']] })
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
