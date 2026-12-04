// شركات «مثال» وسلعتها — لكلّ مهنة تبيع سلعة شركتان، ولكلّ شركة ثلاث أو أربع قطع بصورها.
//
// «تمشي لجيميناي وتصنع لنا كلّ نوع متاع خدمة، تصنع لنا منها زوز ثلاثة: شركة تبيع البوازوري، تصنع لنا
// ثلاثة أربعة بيبان في سلعتها وتصنع لنا الشركة هذيك … كدي زيكزامبل موجودين، باش نفهمو أكثر الحريف
// اللي مش يدخل كيفاش يكون» (صاحب المشروع، 21/11/2026).
//
//   node scripts/seed-examples.mjs                      (القاعدة المحلّية)
//   ALLOW_REMOTE_SEED=1 node scripts/seed-examples.mjs .env.production.local   (بكلمته وحدها)
//   … --retirer   يوقف شركات المثال ويؤرشف قطعها (لا يمحو شيئاً)
//
// · المحتوى في content/exemples/exemples.json، والصور مولَّدة (Gemini) في content/exemples/<slug>/.
// · كلّ شركة اسمها ينتهي بـ«(مثال)» وتقديمها يبدأ بـ«شركة مثال من صنع اللَّبنة، ليست شركة حقيقية»:
//   لا يُحمَّل اسم بلا هذه العلامة. الأسوام أمثلة من عندي، لا أسوام سوق.
// · بلا حساب دخول، والهاتف أصفار: لا أحد يُتّصل به.
// · يُعاد تشغيله بلا تكرار: الشركة تُعرف باسمها، والقطعة باسمها داخل شركتها.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { clientOptions, ensureAuthUser } from './lib/auth-user.mjs'

const args = process.argv.slice(2)
const hide = args.includes('--retirer')
process.loadEnvFile(args.find((a) => !a.startsWith('--')) ?? '.env.local')
const url = process.env.SUPABASE_URL ?? ''
const local = /127\.0\.0\.1|localhost/.test(url)
if (!local && process.env.ALLOW_REMOTE_SEED !== '1') {
  console.error('القاعدة ليست محلّية. لتحميل شركات المثال عليها عمداً: ALLOW_REMOTE_SEED=1')
  process.exit(1)
}

const sb = createClient(url, process.env.SUPABASE_SECRET_KEY, clientOptions())
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}

const MARK = '(مثال)'
const MARK_FR = '(exemple)'
const DIRECT_TRADES = ['architecte', 'architecteinterieur'] // lib/partners.ts DIRECT_CONTACT_TRADES، بلا البنك
const TEAM_INBOX = 'contact@allabina.site' // lib/company.ts
const ROOT = join('content', 'exemples')
const BUCKET = 'partner-photos' // lib/storage.ts
const companies = JSON.parse(readFileSync(join(ROOT, 'exemples.json'), 'utf8'))
// التقديم يبدأ بالتنبيه: شركة (مزوّد) أو مكتب (معماري، معماري داخلي)
const DISCLAIMERS = ['شركة مثال من صنع اللَّبنة، ليست شركة حقيقية.', 'مكتب مثال من صنع اللَّبنة، ليس مكتباً حقيقياً.']
const DISCLAIMERS_FR = ["Entreprise fictive créée par AL LABINA, ce n'est pas une vraie entreprise.", "Bureau fictif créé par AL LABINA, ce n'est pas un vrai bureau."]
for (const c of companies) {
  if (!c.company.endsWith(MARK) || !DISCLAIMERS.some((d) => c.presentation.startsWith(d))) throw new Error(`${c.slug}: اسم أو تقديم بلا علامة المثال`)
  // النسخة الفرنسية (04/12/2026): نفس العلامة بالفرنسية — «(exemple)» والتنبيه في أوّل التقديم
  if (c.company_fr && (!c.company_fr.endsWith(MARK_FR) || !DISCLAIMERS_FR.some((d) => (c.presentation_fr ?? '').startsWith(d)))) throw new Error(`${c.slug}: nom ou présentation sans la marque d’exemple`)
}
const names = companies.map((c) => c.company)

if (hide) {
  const rows = must(await sb.from('suppliers').update({ status: 'suspended', banner_status: 'none' }).in('company_name', names).select('id'), 'suspend examples')
  const ids = rows.map((r) => r.id)
  const arts = ids.length ? must(await sb.from('partner_articles').update({ status: 'archived' }).in('supplier_id', ids).eq('status', 'published').select('id'), 'archive articles') : []
  // التصاميم المنسوبة لمعماري مثال ترجع بلا معماري («المعماري X»)
  const designs = ids.length ? must(await sb.from('house_models').update({ architect_id: null }).in('architect_id', ids).select('id'), 'release designs') : []
  console.log(`أُوقفت شركات المثال: ${rows.length} — أُرشفت قطعها: ${arts.length} — ورجعت تصاميمها بلا معماري: ${designs.length}`)
  process.exit(0)
}

// حسابات التجربة (ليدخل صاحب المشروع بحساب المعماري المثال ويرى فضاءه): على القاعدة المحلّية وحدها،
// بكلمة سرّ التجربة DEMO_PASSWORD وبريد ‎.test — لا حساب دخول يُنشأ من هنا على قاعدة حقيقية.
const demoPassword = local ? (process.env.DEMO_PASSWORD ?? '') : ''
const supplierRole = demoPassword ? must(await sb.from('roles').select('id').eq('code', 'fournisseur').single(), 'role fournisseur').id : null
async function ensureAccount(account, supplierId) {
  if (!/@labina\.test$/.test(account.email)) throw new Error(`بريد حساب التجربة يجب أن ينتهي بـ@labina.test: ${account.email}`)
  let user = must(await sb.from('users').select('id').eq('email', account.email).maybeSingle(), 'find user')
  if (!user) {
    const { id } = await ensureAuthUser(sb, account.email, demoPassword)
    must(await sb.from('users').insert({ id, kind: 'supplier', full_name: account.contact, email: account.email }), `profile ${account.email}`)
    must(await sb.from('user_roles').insert({ user_id: id, role_id: supplierRole }), `role ${account.email}`)
    user = { id }
  }
  must(await sb.from('suppliers').update({ user_id: user.id, email: account.email, contact_name: account.contact }).eq('id', supplierId), `link ${account.email}`)
}

// السلّة موجودة على كلّ قاعدة فيها شريك رفع صورة؛ على قاعدة جديدة تُنشأ بنفس قواعد lib/storage.ts
const { error: bucketError } = await sb.storage.createBucket(BUCKET, { public: false, fileSizeLimit: 5 * 1024 * 1024, allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'] })
if (bucketError && !/exist|duplicate/i.test(bucketError.message)) throw new Error(`bucket: ${bucketError.message}`)

async function upload(file) {
  if (!existsSync(file)) throw new Error(`صورة ناقصة: ${file}`)
  const bytes = readFileSync(file)
  const path = `${randomUUID()}.webp`
  must(await sb.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/webp', upsert: false }), `upload ${file}`)
  return { storage_path: path, mime: 'image/webp', size_bytes: bytes.length }
}

const premium = must(await sb.from('packs').select('code, monthly_price').eq('code', 'premium').single(), 'premium pack')
const categories = new Set(must(await sb.from('choice_categories').select('code'), 'categories').map((r) => r.code))
const day = (offset) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10)

let created = 0
let articles = 0
for (const c of companies) {
  const fields = {
    company_name: c.company,
    trade: c.trade,
    presentation: c.presentation,
    phone: '00000000',
    governorate_code: c.gov,
    status: 'active',
    banner_text: c.banner ?? null,
    banner_status: c.banner ? 'published' : 'none',
    // المعماري والمعماري الداخلي: اختصاصاته وسنوات خبرته (رقم التسجيل في الهيئة لا يُختلق)
    specialties: c.specialties ?? [],
    experience_years: c.experience ?? null,
    // صفحة الشركة (23/11/2026): سطرها، كلماتها، أوقاتها، وعنوان «(مثال)» — لا شارع حقيقي لشركة غير موجودة
    tagline: c.tagline ?? null,
    tags: c.tags ?? [],
    opening_hours: c.opening_hours ?? null,
    address: c.address ?? null,
    // الصفحة الفرنسية (04/12/2026)
    company_name_fr: c.company_fr ?? null,
    tagline_fr: c.tagline_fr ?? null,
    presentation_fr: c.presentation_fr ?? null,
  }
  // حريفٌ حقيقي قد يطلب معمارياً مثالاً. طلب المعماري يذهب إليه مباشرة باسم الحريف ورقمه، والفريق
  // لا يُشعَر به (on_partner_lead): على قاعدة حقيقية بريد المكتب المثال هو صندوق الفريق، فيصل
  // الطلب إلى من يتّصل بالحريف فعلاً ولا يضيع عند مكتب غير موجود.
  if (!local && DIRECT_TRADES.includes(c.trade)) fields.email = TEAM_INBOX
  let row = must(await sb.from('suppliers').select('id, ref').eq('company_name', c.company).maybeSingle(), `find ${c.slug}`)
  if (!row) {
    row = must(await sb.from('suppliers').insert(fields).select('id, ref').single(), `insert ${c.slug}`)
    created++
  } else must(await sb.from('suppliers').update(fields).eq('id', row.id), `update ${c.slug}`)

  // باك جارٍ: به تظهر الشركة في الدليل والكاتالوج (القاعدة نفسها لكلّ شريك).
  // ثمنه صفر وبلا فاتورة: شركة المثال لم تدفع شيئاً، فلا تدخل في مداخيل الباكات ولا في شاشة الفواتير.
  const subs = must(await sb.from('partner_subscriptions').select('id, monthly_price').eq('supplier_id', row.id).eq('status', 'active'), 'subs')
  if (subs.length === 0) {
    must(
      await sb.from('partner_subscriptions').insert({ supplier_id: row.id, pack_code: premium.code, starts_on: day(-10), months: 12, ends_on: day(355), monthly_price: 0, status: 'active' }),
      `subscription ${c.slug}`
    )
  } else if (subs.some((x) => Number(x.monthly_price) !== 0)) {
    must(await sb.from('partner_subscriptions').update({ monthly_price: 0 }).eq('supplier_id', row.id).eq('status', 'active'), `subscription price ${c.slug}`)
  }

  const media = must(await sb.from('partner_media').select('id, article_id, is_logo, caption').eq('supplier_id', row.id), `media ${c.slug}`)

  if (c.account && demoPassword) await ensureAccount(c.account, row.id)

  // تصاميم المعماري: نماذج من المعرض لا معماري لها تُنسب إليه — «تصميم: مكتب … (مثال)» بشعاره
  if (c.designs?.length) {
    must(await sb.from('house_models').update({ architect_id: row.id }).in('slug', c.designs).is('architect_id', null), `designs ${c.slug}`)
  }

  if (c.logo && !media.some((m) => m.is_logo)) {
    // رقم ← ورقة الشعارات الأولى (logos/)؛ نصّ ← مسار داخل content/exemples (logos-archi/6)
    const file = await upload(typeof c.logo === 'number' ? join(ROOT, 'logos', `${c.logo}.webp`) : join(ROOT, `${c.logo}.webp`))
    must(await sb.from('partner_media').insert({ supplier_id: row.id, ...file, caption: c.company, sort: 0, is_logo: true }), `logo ${c.slug}`)
  }

  for (const [i, a] of (c.articles ?? []).entries()) {
    if (!categories.has(a.cat)) throw new Error(`${c.slug}: صنف غير موجود ${a.cat}`)
    let art = must(await sb.from('partner_articles').select('id').eq('supplier_id', row.id).eq('name', a.name).maybeSingle(), 'article?')
    if (!art) {
      art = must(
        await sb
          .from('partner_articles')
          .insert({ supplier_id: row.id, category_code: a.cat, name: a.name, description: a.desc, name_fr: a.name_fr ?? null, description_fr: a.desc_fr ?? null, price: a.price, status: 'published', decided_at: new Date().toISOString() })
          .select('id')
          .single(),
        `article ${a.name}`
      )
      articles++
    } else {
      must(await sb.from('partner_articles').update({ category_code: a.cat, description: a.desc, name_fr: a.name_fr ?? null, description_fr: a.desc_fr ?? null, price: a.price, status: 'published' }).eq('id', art.id), `article update ${a.name}`)
    }
    if (!media.some((m) => m.article_id === art.id)) {
      const file = await upload(join(ROOT, c.slug, `${a.img}.webp`))
      must(await sb.from('partner_media').insert({ supplier_id: row.id, article_id: art.id, ...file, caption: a.name, sort: i }), `photo ${a.name}`)
    }
  }

  // فروعها (صفحة الشركة): تُضاف بالاسم، ولا يُمحى فرعٌ موجود
  if (c.branches?.length) {
    const have = new Set(must(await sb.from('partner_branches').select('label').eq('supplier_id', row.id), `branches ${c.slug}`).map((b) => b.label))
    for (const [i, b] of c.branches.entries()) {
      if (!b.label.endsWith(MARK)) throw new Error(`${c.slug}: فرع بلا علامة المثال`)
      if (have.has(b.label)) continue
      must(await sb.from('partner_branches').insert({ supplier_id: row.id, label: b.label, governorate_code: b.gov ?? null, address: b.address ?? null, opening_hours: b.opening_hours ?? null, sort: i }), `branch ${c.slug}`)
    }
  }

  // صور من السلعة أو الأعمال، خارج كاتالوج الاختيارات (موادّ البناء لا تُختار؛ الدرابزين ليس صنفاً)
  for (const [i, p] of (c.photos ?? []).entries()) {
    if (media.some((m) => !m.article_id && !m.is_logo && m.caption === p.caption)) continue
    const file = await upload(join(ROOT, c.slug, `${p.img}.webp`))
    must(await sb.from('partner_media').insert({ supplier_id: row.id, ...file, caption: p.caption, sort: i }), `work photo ${c.slug}`)
  }

  console.log(`${row.ref}  ${c.trade.padEnd(12)} ${c.company}  — ${(c.articles ?? []).length} قطع، ${(c.photos ?? []).length} صور`)
}
// إضافة مزوّد تُشعر الفريق «شريك جديد سجّل» (trigger في القاعدة). شركات المثال لم تسجّل: إشعاراتها
// تُمحى حتّى لا يجد المدير عشرين إشعاراً كاذباً في جرسه. لا يُمحى غير هذا النوع، ولهذه الأسماء وحدها.
const noise = must(await sb.from('notifications').delete().eq('kind', 'staff.partner_signup').in('payload->>name', names).select('id'), 'clean signup notifications')

console.log(`\nتمّ: ${companies.length} شركة مثال (${created} جديدة)، ${articles} قطعة جديدة. إشعارات «شريك جديد» الممحوّة: ${noise.length}.`)
