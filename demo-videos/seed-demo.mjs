// بيانات فيديوهات الديمو — على القاعدة المحلّية فقط، ولا تُرفع أبداً على الموقع الحيّ.
//   node demo-videos/seed-demo.mjs
//
// «نحبّوا نعملوا لهم فيديو كديمونستراسيون … كلّ مزوّد وحده: اللي يزوّد بالبارتير، بالدهن،
// بالفايونس، بالسانيتير … وكيف للأرشيتكت» (صاحب المشروع، 20/11/2026).
//
// لكلّ مهنة شريكٌ اسمه «شركتك … (مثال)»: هكذا يرى المزوّد نفسه في مكان الشركة. الأسوام أمثلة
// للفيديو وحده، ويُكتب ذلك في آخر كلّ فيديو. يُعاد تشغيله بلا تكرار (الشريك يُعرف باسمه).
import { readFileSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { clientOptions } from '../scripts/lib/auth-user.mjs'
import { SUBJECTS } from './subjects.mjs'

process.loadEnvFile('.env.local')
const url = process.env.SUPABASE_URL ?? ''
if (!/127\.0\.0\.1|localhost/.test(url)) {
  console.error('demo data is local only')
  process.exit(1)
}
const sb = createClient(url, process.env.SUPABASE_SECRET_KEY, clientOptions())
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}

const IMG = (name) => {
  for (const p of [join('demo-videos', 'assets', 'images', `${name}.webp`), join('content', 'publicite', `${name}.webp`), join('content', 'modeles', name)]) {
    if (existsSync(p)) return p
  }
  throw new Error(`image missing: ${name}`)
}

async function upload(file) {
  const bytes = readFileSync(file)
  const path = `${randomUUID()}.webp`
  must(await sb.storage.from('partner-photos').upload(path, bytes, { contentType: 'image/webp', upsert: false }), `upload ${file}`)
  return { storage_path: path, mime: 'image/webp', size_bytes: bytes.length }
}

// صنف الفايونس يأتي من الترحيل 20261201090000_faience.sql (منذ 20/11/2026، في الكاتالوج الحيّ أيضاً)
must(await sb.from('choice_categories').select('code').eq('code', 'faience').single(), 'faience category (npm run db:migrate)')

// شركاء التجربة القديمة («(تجربة)») يُعلَّقون محلّياً أثناء التصوير، وتُحفظ حالتهم لتُرجَع:
//   node demo-videos/seed-demo.mjs --restore
const STATE = join('demo-videos', '.local-state.json')
if (process.argv.includes('--restore')) {
  const saved = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : []
  for (const r of saved) must(await sb.from('suppliers').update({ status: r.status, banner_status: r.banner_status, banner_text: r.banner_text }).eq('id', r.id), 'restore')
  const ADS = join('demo-videos', '.local-state-ads.json')
  const ads = existsSync(ADS) ? JSON.parse(readFileSync(ADS, 'utf8')) : []
  if (ads.length) must(await sb.from('ads').update({ is_active: true }).in('id', ads), 'show test ads')
  const ARTS = join('demo-videos', '.local-state-articles.json')
  const arts = existsSync(ARTS) ? JSON.parse(readFileSync(ARTS, 'utf8')) : []
  if (arts.length) must(await sb.from('partner_articles').update({ status: 'published' }).in('ref', arts), 'republish test articles')
  console.log('restored partners:', saved.length, '+ test ads shown again')
  process.exit(0)
}
const old = must(await sb.from('suppliers').select('id, status, banner_status, banner_text').like('company_name', '%(تجربة%'), 'old partners')
if (!existsSync(STATE)) writeFileSync(STATE, JSON.stringify(old))
must(await sb.from('suppliers').update({ status: 'suspended' }).like('company_name', '%(تجربة%'), 'suspend old')

// بانييرات شركاء التجربة القديمة («(تجربة)») تُطفأ محلّياً، فيدور الشريط بشركاء المثال
must(await sb.from('suppliers').update({ banner_status: 'none', banner_text: null }).like('company_name', '%(تجربة%'), 'old banners')

// إعلانات التجربة («تجربة · TEST») تُخفى محلّياً: الشريط يدور بإعلانات الشركاء المثال
// تُحفظ الإعلانات الظاهرة وحدها، فلا يُظهر الإرجاع ما كان مخفيّاً قبل
const ADS = join('demo-videos', '.local-state-ads.json')
const shownAds = must(await sb.from('ads').select('id').eq('is_test', true).eq('is_active', true), 'shown ads').map((r) => r.id)
if (!existsSync(ADS)) writeFileSync(ADS, JSON.stringify(shownAds))
must(await sb.from('ads').update({ is_active: false }).eq('is_test', true), 'hide test ads')

const today = new Date().toISOString().slice(0, 10)
const premium = must(await sb.from('packs').select('code, monthly_price').eq('code', 'premium').single(), 'premium pack')
const demoIds = []

const only = process.argv.slice(2)
for (const [key, s] of Object.entries(SUBJECTS)) {
  if (only.length && !only.includes(key)) continue
  // المعماري: مكتب التجربة FRN-0005 نفسه (له حساب cabinet@labina.test للدخول إلى فضائه)
  let row = s.ref
    ? must(await sb.from('suppliers').select('id, ref').eq('ref', s.ref).maybeSingle(), `find ${key}`)
    : must(await sb.from('suppliers').select('id, ref').eq('company_name', s.company).maybeSingle(), `find ${key}`)
  const fields = {
    company_name: s.company,
    trade: s.trade,
    presentation: s.presentation,
    phone: '00000000',
    governorate_code: '61',
    status: 'active',
    specialties: s.specialties ?? [],
    experience_years: s.experience ?? null,
    banner_text: s.banner,
    banner_status: 'published',
  }
  if (!row) row = must(await sb.from('suppliers').insert(fields).select('id, ref').single(), `insert ${key}`)
  else must(await sb.from('suppliers').update(fields).eq('id', row.id), `update ${key}`)
  demoIds.push(row.id)

  const subs = must(await sb.from('partner_subscriptions').select('id').eq('supplier_id', row.id).eq('status', 'active'), 'subs')
  if (subs.length === 0) {
    const ends = new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10)
    const start = new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10)
    must(
      await sb.from('partner_subscriptions').insert({ supplier_id: row.id, pack_code: 'premium', starts_on: start, months: 12, ends_on: ends, monthly_price: premium.monthly_price, status: 'active' }),
      'subscription'
    )
  }

  // القطع وصورها
  for (const [name, image, price, description] of s.articles ?? []) {
    let art = must(await sb.from('partner_articles').select('id').eq('supplier_id', row.id).eq('name', name).maybeSingle(), 'article?')
    if (!art) {
      art = must(
        await sb.from('partner_articles').insert({ supplier_id: row.id, category_code: s.category, name, description, price, status: 'published', decided_at: new Date().toISOString() }).select('id').single(),
        `article ${name}`
      )
      const media = await upload(IMG(image))
      must(await sb.from('partner_media').insert({ supplier_id: row.id, article_id: art.id, ...media, caption: name, sort: 0 }), 'article photo')
    } else {
      must(await sb.from('partner_articles').update({ price, description, status: 'published', category_code: s.category }).eq('id', art.id), 'article update')
    }
  }

  // صور الأعمال (المعماري الداخلي)
  if (s.photos) {
    const have = must(await sb.from('partner_media').select('id', { count: 'exact' }).eq('supplier_id', row.id).is('article_id', null).eq('is_logo', false), 'photos?')
    if (have.length === 0) {
      for (const [i, slug] of s.photos.entries()) {
        const media = await upload(IMG(slug))
        must(await sb.from('partner_media').insert({ supplier_id: row.id, ...media, caption: 'من أعمالك (مثال)', sort: i }), 'work photo')
      }
    }
  }

  // تصاميم المعماري: نماذج من المعرض تُنسب إليه محلّياً
  if (s.designs) must(await sb.from('house_models').update({ architect_id: row.id }).in('slug', s.designs), 'designs')

  console.log(`${key}: ${row.ref} ${s.company}`)
}

// قطع الشركاء الآخرين (بيانات تجربة قديمة) تُؤرشف محلّياً حتّى لا تظهر في الفيديو
const names = Object.values(SUBJECTS).map((x) => x.company)
const allDemo = must(await sb.from('suppliers').select('id, company_name, ref'), 'suppliers')
  .filter((r) => names.includes(r.company_name) || r.ref === 'FRN-0005')
  .map((r) => r.id)
must(await sb.from('partner_articles').update({ status: 'archived' }).not('supplier_id', 'in', `(${allDemo.join(',')})`).eq('status', 'published'), 'archive others')
console.log('done', today)
