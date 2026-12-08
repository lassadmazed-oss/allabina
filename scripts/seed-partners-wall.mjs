// شركاء «تجربة» لجدار الشعارات في «شركاؤنا» (الصفحة الرئيسية) — على القاعدة المحلّية وحدها.
//
// «fill it with more logo data and add animations» (صاحب المشروع، 08/12/2026): الجدار يقرا الشركاء
// المنشورين فقط (partner_directory) ويخبّي شركات «(مثال)». على القاعدة المحلّية ما فماش إلّا شريكين
// «(تجربة)» بلا شعار، فالجدار ما يتشافش. السكريبت هذا يزيد عشرة شركاء «(تجربة)» بشعاراتهم، باش نحكمو
// على التصميم محلّياً.
//
//   node scripts/seed-partners-wall.mjs              (يزيد العشرة، أو يحدّثهم إذا موجودين)
//   node scripts/seed-partners-wall.mjs --retirer    (يمحيهم الكلّ مع شعاراتهم واشتراكاتهم)
//
// · القاعدة المحلّية وحدها (127.0.0.1 / localhost)، وبلا أيّ طريقة للتجاوز: هذه أسماء مصنوعة.
// · كلّ اسم ينتهي بـ«(تجربة)» / «(test)»، والتقديم يقول إنّها ليست شركة حقيقية. الهاتف أصفار، بلا حساب دخول.
// · الشعارات من content/exemples/logos (رسوم الشركات «مثال» نفسها)، تُرفع نسخاً جديدة في partner-photos.
// · الاشتراك بثمن صفر (لا يدخل في المداخيل): ثلاثة premium (في الأوّل)، أربعة pro، ثلاثة essentiel.
// · يُعاد تشغيله بلا تكرار: الشركة تُعرف باسمها.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { clientOptions } from './lib/auth-user.mjs'

const args = process.argv.slice(2)
const remove = args.includes('--retirer')
process.loadEnvFile('.env.local')
const url = process.env.SUPABASE_URL ?? ''
let host = ''
try {
  host = new URL(url).hostname
} catch {}
if (host !== '127.0.0.1' && host !== 'localhost') {
  console.error('القاعدة ليست محلّية: هذا السكريبت للقاعدة المحلّية وحدها.')
  process.exit(1)
}

const sb = createClient(url, process.env.SUPABASE_SECRET_KEY, clientOptions())
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}

const MARK = '(تجربة)'
const MARK_FR = '(test)'
const BUCKET = 'partner-photos' // lib/storage.ts
const LOGOS = join('content', 'exemples')
const NOTE = 'شركة تجربة على القاعدة المحلّية لجدار الشعارات، ليست شركة حقيقية.'
const NOTE_FR = "Entreprise de test sur la base locale pour le mur de logos, ce n'est pas une vraie entreprise."

// [الاسم، الاسم بالفرنسية، المهنة، الولاية، الباك، الشعار]
const PARTNERS = [
  ['زليج المدينة', 'Zellige Médina', 'revetement', '11', 'premium', 'logos/10'],
  ['مرايا قرطاج', 'Miroirs de Carthage', 'vitrerie', '12', 'premium', 'logos/6'],
  ['مكتب المسطرة للعمارة', "Bureau L'Équerre", 'architecte', '51', 'premium', 'logos-archi/2'],
  ['حمّامات الياسمين', 'Bains Jasmin', 'sanitaire', '21', 'pro', 'logos/16'],
  ['ضوء الشمال', 'Lumière du Nord', 'eclairage', '61', 'pro', 'logos/12'],
  ['كراسي الراحة', 'Fauteuils Confort', 'mobilier', '11', 'pro', 'logos/18'],
  ['ألوان النسمة', 'Nuancier Nesma', 'peinture', '51', 'pro', 'logos-archi/8'],
  ['مسطرين البنّاء', 'La Truelle', 'materiaux', '21', 'essentiel', 'logos/22'],
  ['ورشة المنشار', 'Atelier Scie & Marteau', 'menuiserie', '61', 'essentiel', 'logos/2'],
  ['شبابيك الأطلس', 'Fenêtres Atlas', 'aluminium', '12', 'essentiel', 'logos/4'],
].map(([name, nameFr, trade, gov, pack, logo]) => ({ name: `${name} ${MARK}`, nameFr: `${nameFr} ${MARK_FR}`, trade, gov, pack, logo }))
const names = PARTNERS.map((p) => p.name)

if (remove) {
  const rows = must(await sb.from('suppliers').select('id').in('company_name', names), 'find')
  const ids = rows.map((r) => r.id)
  if (ids.length) {
    const media = must(await sb.from('partner_media').select('storage_path').in('supplier_id', ids), 'media')
    if (media.length) must(await sb.storage.from(BUCKET).remove(media.map((m) => m.storage_path)), 'remove files')
    must(await sb.from('partner_media').delete().in('supplier_id', ids), 'delete media')
    must(await sb.from('partner_subscriptions').delete().in('supplier_id', ids), 'delete subscriptions')
    must(await sb.from('suppliers').delete().in('id', ids), 'delete suppliers')
  }
  console.log(`مُحيت شركات التجربة: ${ids.length}`)
  process.exit(0)
}

const day = (offset) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10)
let created = 0
for (const p of PARTNERS) {
  const fields = {
    company_name: p.name,
    company_name_fr: p.nameFr,
    trade: p.trade,
    presentation: NOTE,
    presentation_fr: NOTE_FR,
    phone: '00000000',
    governorate_code: p.gov,
    status: 'active',
  }
  let row = must(await sb.from('suppliers').select('id, ref').eq('company_name', p.name).maybeSingle(), `find ${p.name}`)
  if (!row) {
    row = must(await sb.from('suppliers').insert(fields).select('id, ref').single(), `insert ${p.name}`)
    created++
  } else must(await sb.from('suppliers').update(fields).eq('id', row.id), `update ${p.name}`)

  // اشتراك جارٍ بثمن صفر: به يظهر الشريك في الدليل (الباك المجاني للمزوّد موقوف)
  must(await sb.from('partner_subscriptions').delete().eq('supplier_id', row.id), `reset subscription ${p.name}`)
  must(
    await sb.from('partner_subscriptions').insert({ supplier_id: row.id, pack_code: p.pack, starts_on: day(-10), months: 12, ends_on: day(355), monthly_price: 0, status: 'active' }),
    `subscription ${p.name}`
  )

  const logo = must(await sb.from('partner_media').select('id').eq('supplier_id', row.id).eq('is_logo', true).maybeSingle(), `logo? ${p.name}`)
  if (!logo) {
    const file = join(LOGOS, `${p.logo}.webp`)
    if (!existsSync(file)) throw new Error(`شعار ناقص: ${file}`)
    const bytes = readFileSync(file)
    const path = `${randomUUID()}.webp`
    must(await sb.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/webp', upsert: false }), `upload ${file}`)
    must(await sb.from('partner_media').insert({ supplier_id: row.id, storage_path: path, mime: 'image/webp', size_bytes: bytes.length, caption: p.name, sort: 0, is_logo: true }), `logo ${p.name}`)
  }
  console.log(`${row.ref}  ${p.pack.padEnd(9)} ${p.trade.padEnd(11)} ${p.name}`)
}

// إضافة مزوّد تُشعر الفريق «شريك جديد سجّل»: هذه الشركات لم تسجّل، فإشعاراتها تُمحى (لهذه الأسماء وحدها)
const noise = must(await sb.from('notifications').delete().eq('kind', 'staff.partner_signup').in('payload->>name', names).select('id'), 'clean signup notifications')
console.log(`\nتمّ: ${PARTNERS.length} شركة تجربة (${created} جديدة). إشعارات «شريك جديد» الممحوّة: ${noise.length}.`)
