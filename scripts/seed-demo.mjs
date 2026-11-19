// بيانات التجربة — للقاعدة المحلّية فقط (كرّاس الشروط §17: «Comptes et rôles de démonstration»).
//   node scripts/seed-demo.mjs
// يُعاد تشغيله بلا تكرار: الحساب أو المادّة الموجودة تُترك كما هي.
// كلمة سرّ حسابات التجربة: DEMO_PASSWORD في .env.local (قيمتها الافتراضية في .env.example).
import { createClient } from '@supabase/supabase-js'
import { clientOptions, ensureAuthUser } from './lib/auth-user.mjs'

process.loadEnvFile('.env.local')

const url = process.env.SUPABASE_URL ?? ''
const password = process.env.DEMO_PASSWORD ?? ''
if (!/127\.0\.0\.1|localhost/.test(url)) {
  console.error('seed-demo يرفض العمل على قاعدة غير محلّية:', url)
  process.exit(1)
}
if (password.length < 8) {
  console.error('DEMO_PASSWORD ناقصة في .env.local (8 حروف على الأقلّ).')
  process.exit(1)
}

const sb = createClient(url, process.env.SUPABASE_SECRET_KEY, clientOptions())

const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}

// ── الحسابات ────────────────────────────────────────────────
const STAFF = [
  ['direction@labina.test', 'مدير المنصّة (تجربة)', ['super_admin']],
  ['admin@labina.test', 'مدير (تجربة)', ['admin']],
  ['technique@labina.test', 'مسؤول تقني (تجربة)', ['resp_technique']],
  ['achats@labina.test', 'مسؤول مشتريات (تجربة)', ['resp_achats']],
  ['finance@labina.test', 'مسؤول مالي (تجربة)', ['resp_financier']],
  ['ingenieur@labina.test', 'مهندس (تجربة)', ['ingenieur']],
  ['commercial@labina.test', 'عون تجاري (تجربة)', ['agent_commercial']],
  // أدوار الميدان (متابعة الحضيرة): لا تدخل إلّا الحضائر التي هي في فريقها
  ['chefprojet@labina.test', 'رئيس مشروع (تجربة)', ['chef_projet']],
  ['chantier@labina.test', 'رئيس حضيرة (تجربة)', ['chef_chantier']],
  ['architecte@labina.test', 'معمارية (تجربة)', ['architecte']],
]

const roles = new Map(must(await sb.from('roles').select('id, code'), 'roles').map((r) => [r.code, r.id]))

async function ensureUser(email, fullName, kind, roleCodes) {
  const existing = must(await sb.from('users').select('id').eq('email', email).maybeSingle(), 'find user')
  if (existing) return existing.id

  const { id } = await ensureAuthUser(sb, email, password)
  must(await sb.from('users').insert({ id, kind, full_name: fullName, email }), `profile ${email}`)
  must(
    await sb.from('user_roles').insert(roleCodes.map((code) => ({ user_id: id, role_id: roles.get(code) }))),
    `roles ${email}`
  )
  console.log('  +', email)
  return id
}

console.log('الحسابات:')
const staffIds = {}
for (const [email, name, roleCodes] of STAFF) staffIds[email] = await ensureUser(email, name, 'staff', roleCodes)
const adminId = staffIds['admin@labina.test']

// ── المزوّدون ───────────────────────────────────────────────
async function ensureSupplier(email, contact, company, governorate, status) {
  const userId = await ensureUser(email, contact, 'supplier', ['fournisseur'])
  const existing = must(await sb.from('suppliers').select('id').eq('user_id', userId).maybeSingle(), 'find supplier')
  if (existing) return existing.id
  const row = must(
    await sb
      .from('suppliers')
      .insert({
        user_id: userId,
        company_name: company,
        contact_name: contact,
        email,
        phone: '74 000 000',
        governorate_code: governorate,
        payment_terms: '30 يوماً من تاريخ الفاتورة',
        status,
      })
      .select('id')
      .single(),
    `supplier ${company}`
  )
  return row.id
}

console.log('المزوّدون:')
const supplierA = await ensureSupplier('fournisseur@labina.test', 'مسؤول المبيعات (تجربة)', 'شركة موادّ الجنوب (تجربة)', '61', 'active')
await ensureSupplier('fournisseur2@labina.test', 'مسؤول المبيعات 2 (تجربة)', 'مؤسّسة البناء الحديث (تجربة)', '11', 'pending')

// ── الموادّ وأسعارها الاسترشادية ────────────────────────────
// الأسعار من مسح مواقع تجارية تونسية (نوفمبر 2026): استرشادية، لا رسمية.
const categories = new Map(
  must(await sb.from('material_categories').select('id, code'), 'categories').map((c) => [c.code, c.id])
)
const source = must(await sb.from('price_sources').select('id').eq('code', 'marche').single(), 'source').id

const MATERIALS = [
  ['ciment', 'إسمنت CEM I 42,5 — كيس 50 كغ', 'Ciment CEM I 42,5 — sac 50 kg', 'SAC', [29.5, 27, 32]],
  ['acier', 'حديد تسليح HA 12', 'Fer à béton HA 12', 'T', [4350, 4000, 4700]],
  ['briques', 'آجرّ 12 ثقبة', 'Brique 12 trous', 'U', [0.8, 0.75, 0.85]],
  ['sable', 'رمل مغسول 0/2', 'Sable lavé 0/2', 'M3', [35, 30, 40]],
  ['gravier', 'حصى 8/15', 'Gravier 8/15', 'M3', [40, 35, 45]],
  ['blocs', 'بلوك مجوّف 20×20×40', 'Parpaing creux 20×20×40', 'U', [1.5, 1.2, 1.8]],
  ['beton-pret', 'خرسانة جاهزة — جرعة 350', 'Béton prêt à l’emploi — dosé à 350', 'M3', [150, 120, 180]],
  ['carrelage', 'جليز غرانيتي 60×60', 'Carrelage grès 60×60', 'M2', null],
]

console.log('الموادّ:')
const materialIds = {}
for (const [categoryCode, nameAr, nameFr, unit, price] of MATERIALS) {
  let row = must(await sb.from('materials').select('id').eq('name_fr', nameFr).maybeSingle(), 'find material')
  if (!row) {
    row = must(
      await sb
        .from('materials')
        .insert({ name_ar: nameAr, name_fr: nameFr, category_id: categories.get(categoryCode), unit_code: unit, created_by: adminId })
        .select('id')
        .single(),
      `material ${nameFr}`
    )
    console.log('  +', nameFr)
    if (price) {
      must(
        await sb.rpc('set_indicative_price', {
          p_material: row.id,
          p_gov: null,
          p_amount: price[0],
          p_min: price[1],
          p_max: price[2],
          p_unit: unit,
          p_tax: 'TTC',
          p_source: source,
          p_note: 'مسح مواقع تجارية — نوفمبر 2026 (استرشادي)',
          p_actor: adminId,
        }),
        `indicative ${nameFr}`
      )
    }
  }
  materialIds[categoryCode] = row.id
}

// تحويل خاصّ بالمادّة: كيس الإسمنت = 50 كغ (مصادَق عليه)
const cement = materialIds['ciment']
const hasConversion = must(
  await sb.from('unit_conversions').select('id').eq('material_id', cement).eq('from_unit', 'SAC').eq('to_unit', 'KG').maybeSingle(),
  'find conversion'
)
if (!hasConversion) {
  must(
    await sb.from('unit_conversions').insert({
      material_id: cement,
      from_unit: 'SAC',
      to_unit: 'KG',
      factor: 50,
      note: 'كيس إسمنت قياسي',
      validated_by: adminId,
      validated_at: new Date().toISOString(),
    }),
    'conversion'
  )
}

// المزوّد المفعَّل يبيع الإسمنت والآجرّ (بلا سعر مقترح: يُقترح من الواجهة)
for (const code of ['ciment', 'briques']) {
  const exists = must(
    await sb.from('supplier_products').select('id').eq('supplier_id', supplierA).eq('material_id', materialIds[code]).maybeSingle(),
    'find product'
  )
  if (!exists) {
    must(
      await sb.from('supplier_products').insert({ supplier_id: supplierA, material_id: materialIds[code], availability: 'in_stock', lead_time_days: 2 }),
      'product'
    )
  }
}

// ── تعريفات اليد العاملة والمعدّات (المرحلة 2) ───────────────
// أرقام تجربة قريبة من السوق (نوفمبر 2026)، ليست تعريفات اللَّبنة: تُراجَع قبل أيّ ديفي حقيقي.
const technique = staffIds['technique@labina.test']
const laborIds = new Map(must(await sb.from('labor_categories').select('id, code'), 'labor categories').map((c) => [c.code, c.id]))

// البنّاء والعامل: رقما صاحب المشروع يوم 18/11/2026 — «الخدّام ما بين 50 و70،
// والأسطى ما بين 80 و100» في اليوم. الجدول يحمل رقماً واحداً: منتصف المدى،
// والمدى نفسه في الملاحظة. («290 د/يوم» في الكرّاس القديم ليست أجرة بنّاء واحد.)
const OWNER_NOTE = (min, max) => `بين ${min} و${max} دينار في اليوم حسب صاحب المشروع (18/11/2026)؛ المكتوب منتصف المدى`

const LABOR_RATES = [
  ['chef-chantier', 'jour', 80],
  ['macon', 'jour', 90, OWNER_NOTE(80, 100)],
  ['manoeuvre', 'jour', 60, OWNER_NOTE(50, 70)],
  ['ferrailleur', 'jour', 55],
  ['coffreur', 'jour', 55],
  ['electricien', 'jour', 60],
  ['plombier', 'jour', 60],
  ['menuisier', 'jour', 60],
  ['etancheur', 'm2', 8],
  ['platrier', 'm2', 9],
  ['carreleur', 'm2', 14],
  ['peintre', 'm2', 6],
]

console.log('تعريفات اليد العاملة:')
for (const [code, unit, amount, note = 'تعريفة تجربة'] of LABOR_RATES) {
  const category = laborIds.get(code)
  const existing = must(
    await sb.from('labor_rates').select('id').eq('labor_category_id', category).eq('unit', unit).is('governorate_code', null).eq('is_current', true).maybeSingle(),
    'find labor rate'
  )
  if (existing) continue
  must(
    await sb.rpc('set_labor_rate', { p_category: category, p_unit: unit, p_gov: null, p_amount: amount, p_note: note, p_actor: technique }),
    `labor rate ${code}`
  )
  console.log('  +', code, unit)
}

const EQUIPMENT = [
  ['betonniere', 'خلّاطة خرسانة', 'Bétonnière', 'jour', 40],
  ['vibreur', 'هزّاز خرسانة', 'Vibreur à béton', 'jour', 25],
  ['echafaudage', 'سقالة', 'Échafaudage', 'mois', 180],
  ['pompe-beton', 'مضخّة خرسانة', 'Pompe à béton', 'forfait', 450],
  ['mini-pelle', 'حفّارة صغيرة', 'Mini-pelle', 'jour', 320],
]

console.log('المعدّات:')
for (const [code, nameAr, nameFr, unit, amount] of EQUIPMENT) {
  const existing = must(await sb.from('equipment_rates').select('id').eq('code', code).eq('is_current', true).maybeSingle(), 'find equipment')
  if (existing) continue
  must(
    await sb.rpc('set_equipment_rate', { p_code: code, p_name_ar: nameAr, p_name_fr: nameFr, p_unit: unit, p_amount: amount, p_note: 'تعريفة تجربة', p_actor: technique }),
    `equipment ${code}`
  )
  console.log('  +', code)
}

// ── المواطنون (المرحلة 4): يدخلون برقم الهاتف، بنفس كلمة سرّ التجربة ──
// العنوان الداخلي = lib/citizens.ts → phoneAlias
async function ensureCitizen(phone, fullName, governorate) {
  const existing = must(await sb.from('citizens').select('id, user_id').eq('phone', phone).maybeSingle(), 'find citizen')
  if (existing?.user_id) return existing.id
  const { id } = await ensureAuthUser(sb, `tn${phone}@citoyen.labina.invalid`, password)
  must(await sb.from('users').insert({ id, kind: 'citizen', full_name: fullName, phone }), `profile ${phone}`)
  must(await sb.from('user_roles').insert({ user_id: id, role_id: roles.get('citoyen') }), `role ${phone}`)
  console.log('  +', phone)
  if (existing) {
    must(await sb.from('citizens').update({ user_id: id }).eq('id', existing.id), `link ${phone}`)
    return existing.id
  }
  return must(
    await sb.from('citizens').insert({ user_id: id, full_name: fullName, phone, governorate_code: governorate, created_by: id }).select('id').single(),
    `citizen ${phone}`
  ).id
}

console.log('المواطنون:')
const citizenA = await ensureCitizen('29000001', 'مواطن (تجربة)', '61')
await ensureCitizen('29000002', 'مواطنة (تجربة)', '11')
const hasRequest = must(await sb.from('housing_requests').select('id').eq('citizen_id', citizenA).limit(1).maybeSingle(), 'find request')
if (!hasRequest) {
  must(
    await sb.rpc('create_housing_request', { p_citizen: citizenA, p_type: 'maison', p_gov: '61', p_area: 120, p_level: 'standard', p_description: 'مطلب تجربة', p_actor: null }),
    'demo request'
  )
  console.log('  + مطلب تجربة')
}
// وثيقة تجربة على مطلبه (صورة PNG من نقطة واحدة): يُفحص بها من يفتح ماذا
const demoRequest = must(await sb.from('housing_requests').select('id').eq('citizen_id', citizenA).order('created_at').limit(1).single(), 'demo request id')
const hasDocument = must(await sb.from('application_documents').select('id').eq('request_id', demoRequest.id).limit(1).maybeSingle(), 'find demo document')
if (!hasDocument) {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
  await sb.storage.createBucket('citizen-docs', { public: false }) // موجودة؟ الخطأ يُهمَل
  const path = `${crypto.randomUUID()}.png`
  must(await sb.storage.from('citizen-docs').upload(path, png, { contentType: 'image/png' }), 'demo document upload')
  must(
    await sb.from('application_documents').insert({ request_id: demoRequest.id, kind: 'identite', title: 'وثيقة هويّة (تجربة)', storage_path: path, mime: 'image/png', size_bytes: png.length }),
    'demo document row'
  )
  console.log('  + وثيقة تجربة')
}

// ── العروض السكنية (تجربة): واحد منشور وواحد مسودّة، لتُجرَّب الصفحة ──
// الترحيل لا يزرع عروضاً: في الإنتاج الصفحة لا تعرض إلّا ما كتبته الإدارة ونشرته.
async function ensureOffer(status, titleAr, titleFr) {
  const existing = must(await sb.from('housing_offers').select('id').eq('status', status).limit(1).maybeSingle(), 'find offer')
  if (existing) return
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
  await sb.storage.createBucket('offer-photos', { public: false }) // موجودة؟ الخطأ يُهمَل
  const path = `${crypto.randomUUID()}.png`
  must(await sb.storage.from('offer-photos').upload(path, png, { contentType: 'image/png' }), 'offer photo')
  must(
    await sb.from('housing_offers').insert({
      title_ar: titleAr,
      title_fr: titleFr,
      housing_type: 'maison',
      governorate_code: '61',
      area_m2: 120,
      rooms: 3,
      finishing_level_code: 'standard',
      status,
      photo_path: path,
      photo_mime: 'image/png',
      published_at: status === 'published' ? new Date().toISOString() : null,
    }),
    `offer ${status}`
  )
  console.log('  + عرض', status)
}
console.log('العروض السكنية:')
await ensureOffer('published', 'منزل فردي بثلاث غرف (تجربة)', 'Maison individuelle de trois chambres (essai)')
await ensureOffer('draft', 'شقّة بغرفتين (تجربة، مسودّة)', 'Appartement de deux chambres (essai, brouillon)')

// ── المحاكي: أرقامه من قائمة صاحب المشروع (ترحيل prix_reference) ──
// هنا يُنشر محلّياً فقط، ليُجرَّب. في الإنتاج يبقى غير منشور حتّى تراجع الإدارة أرقامه وتنشره.
// منذ 18/11/2026: ثلاثة أسعار للمتر (أشغال كبرى، ثانوية، تشطيبات) في الإعدادات نفسها
const simSettings = must(await sb.from('simulator_settings').select('published, gros_oeuvre_m2, second_oeuvre_m2, finitions_m2').single(), 'simulator settings')
if (!simSettings.published && [simSettings.gros_oeuvre_m2, simSettings.second_oeuvre_m2, simSettings.finitions_m2].every((v) => Number(v) > 0)) {
  must(await sb.from('simulator_settings').update({ published: true, updated_at: new Date().toISOString() }).eq('id', true), 'publish simulator')
  console.log('المحاكي: منشور محلّياً')
}

// ── شركاء للعرض: مكتب معماري وبنك (المعماري في الصدارة، البنوك شريكاً — 19/11/2026) ──
// لكلٍّ باك جارٍ حتّى يظهر في الدليل. المعماري: اختصاصاته وخبرته، وتصميمٌ من النماذج المنشورة باسمه.
const architectId = await ensureSupplier('cabinet@labina.test', 'مهندسة معمارية (تجربة)', 'مكتب العمارة المتوسّطية (تجربة)', '61', 'active')
const bankId = await ensureSupplier('banque@labina.test', 'مكلَّف بالحرفاء (تجربة)', 'بنك السكن الأهلي (تجربة)', '11', 'active')
must(
  await sb
    .from('suppliers')
    .update({
      trade: 'architecte',
      specialties: ['villa', 'maison', 'interieur'],
      experience_years: 12,
      presentation: 'مكتب دراسات معمارية: ديار فردية وفيلات، من المخطّط إلى رخصة البناء، مع تصميم الداخل. (بيانات تجربة)',
    })
    .eq('id', architectId),
  'architect profile'
)
must(
  await sb
    .from('suppliers')
    .update({ trade: 'banque', presentation: 'قروض بناء السكن واقتنائه: دراسة الملفّ عند البنك، والجواب بعد استكمال الوثائق. (بيانات تجربة)' })
    .eq('id', bankId),
  'bank profile'
)
for (const [supplier, pack] of [
  [architectId, 'pro'],
  [bankId, 'premium'],
]) {
  const running = must(await sb.from('partner_directory').select('supplier_id').eq('supplier_id', supplier).maybeSingle(), 'directory')
  if (!running) must(await sb.rpc('subscribe_partner', { p_supplier: supplier, p_pack: pack, p_start: new Date().toISOString().slice(0, 10), p_months: 12, p_actor: adminId }), `subscribe ${pack}`)
}
// تصميمان من النماذج المنشورة يُنسبان إلى المكتب: «هذا من تصميم المعماري فلان»
const { data: unowned } = await sb.from('house_models').select('id').eq('status', 'published').is('architect_id', null).order('area_m2', { ascending: false }).limit(2)
const { count: owned } = await sb.from('house_models').select('id', { count: 'exact', head: true }).eq('architect_id', architectId)
if (!owned && unowned?.length) must(await sb.from('house_models').update({ architect_id: architectId }).in('id', unowned.map((m) => m.id)), 'model authors')
console.log('شركاء العرض: مكتب معماري وبنك')

// ── فريق الحضيرة: أوّل مشروع مفتوح يأخذ حسابات الميدان الثلاثة ──
// المهندس (ingenieur@) يبقى خارج الفريق عمداً: به يُفحص أنّ من ليس في الفريق لا يرى الحضيرة.
const { data: firstProject } = await sb.from('projects').select('id, ref').neq('status', 'archived').order('created_at').limit(1).maybeSingle()
if (firstProject) {
  const team = [
    ['chefprojet@labina.test', 'chef_projet'],
    ['chantier@labina.test', 'chef_chantier'],
    ['architecte@labina.test', 'architecte'],
  ]
  must(
    await sb.from('project_members').upsert(
      team.map(([email, site_role]) => ({ project_id: firstProject.id, user_id: staffIds[email], site_role, added_by: adminId })),
      { onConflict: 'project_id,user_id', ignoreDuplicates: true }
    ),
    'project members'
  )
  console.log('فريق الحضيرة:', firstProject.ref)
}

console.log('\nتمّ. حسابات التجربة تدخل بكلمة السرّ DEMO_PASSWORD (في .env.local).')
