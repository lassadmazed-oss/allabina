// فحص الفصل بين الفضاءات — السيناريو 15 من كرّاس الشروط:
// «Les droits d'accès sont respectés entre les trois espaces.»
//
//   npm run check:access        (القاعدة المحلّية والموقع المحلّي شغّالان، بعد seed:demo)
//
// يدخل بكلّ حساب تجربة، ويطلب كلّ صفحة، ويقارن بما تقوله مصفوفة الأدوار.
// محلّي فقط: يرفض أن يشتغل على عنوان غير 127.0.0.1 / localhost.
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { clientOptions } from './lib/auth-user.mjs'

process.loadEnvFile('.env.local')
const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, DEMO_PASSWORD } = process.env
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

/**
 * خادم التطوير يقطع الاتّصال أحياناً وهو يجمّع صفحة (ECONNRESET): نعاود حتّى ثلاث مرّات قبل ما نحكم.
 * القطع موش جواب: لا صفحة تُحسب «مفتوحة» ولا «مغلقة» بسببه.
 */
async function get(url, init) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetch(url, init)
    } catch (e) {
      if (attempt >= 4) throw e
      await new Promise((r) => setTimeout(r, 3000 * attempt))
    }
  }
}

/**
 * التحويل: الدخول، «ممنوع»، ولّا «افتح فضاء الحريف» — حساب داخل بلا ملفّ حريف يتبعث يحلّ ملفّو في نفس الحساب
 * (الحساب الواحد، الدفعة الثانية، 26/11/2026). ما يوصل لحتّى شيء من فضاء الحريف: التحويل قبل الصفحة.
 */
const outcomeOf = (to) => (to.endsWith('/connexion') ? 'login' : to.endsWith('/interdit') ? 'forbidden' : to.endsWith('/citoyen/inscription') ? 'no_client' : `→ ${to}`)

async function visit(path, cookie) {
  const res = await get(SITE + path, { redirect: 'manual', headers: cookie ? { cookie } : {} })
  if (res.status >= 300 && res.status < 400) {
    const to = new URL(res.headers.get('location'), SITE).pathname
    return { outcome: outcomeOf(to), html: '' }
  }
  const html = await res.text()
  // في وضع التطوير قد يصل التحويل داخل الصفحة لا في الرأس
  const soft = html.match(/NEXT_REDIRECT;(?:replace|push);([^;]+);/)
  if (soft) return { outcome: outcomeOf(soft[1].split('?')[0]), html: '' }
  return { outcome: res.status === 200 ? 'ok' : String(res.status), html }
}

/** هل الحقل داخل نموذج يُرسَل؟ البطاقة تُعرض للقراءة خارج أيّ <form> */
const inForm = (html, needle) => html.split('<form').slice(1).some((chunk) => chunk.split('</form>')[0].includes(needle))

const STAFF = ['direction', 'admin', 'technique', 'achats', 'finance', 'ingenieur', 'commercial']
const ALL_STAFF = Object.fromEntries(STAFF.map((s) => [s, 'ok']))
const only = (...who) => Object.fromEntries(STAFF.map((s) => [s, who.includes(s) ? 'ok' : 'forbidden']))
// فضاء الحريف لحساب بلا ملفّ: «افتح فضاء الحريف»، موش الفضاء
const NO_CLIENT = Object.fromEntries(STAFF.map((s) => [s, 'no_client']))
// أدوار الميدان (متابعة الحضيرة): لا تدخل إلّا الحضائر
const FIELD = ['chefprojet', 'chantier', 'architecte']
const field = (outcome) => Object.fromEntries(FIELD.map((s) => [s, outcome]))

// الصفحة ← ما ينتظر كلّ حساب. «fournisseur» و«anonyme» في كلّ سطر.
const PAGES = [
  ['/ar/admin', { ...ALL_STAFF, fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/categories', { ...ALL_STAFF, fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/materiaux', { ...ALL_STAFF, fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/unites', { ...ALL_STAFF, fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/materiaux/nouveau', { ...only('direction', 'admin', 'technique'), fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/prix', { ...only('direction', 'admin', 'technique', 'achats', 'finance', 'ingenieur'), fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/fournisseurs', { ...ALL_STAFF, fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/projets', { ...ALL_STAFF, fournisseur: 'forbidden', anonyme: 'login' }],
  // المنشورات (30/11/2026): لمسؤول النشر والمونتاج (media.publish = المدير العامّ والإدارة) برك
  ['/ar/admin/publications', { ...only('direction', 'admin'), ...field('forbidden'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  // V4 (07/12/2026، agent 3): «مشروع جديد» ولّى ورقة في شاشة المشاريع؛ العنوان القديم يفحص الحقّ ثمّ يحوّل لها
  ['/ar/admin/projets/nouveau', { ...only('direction', 'admin', 'technique'), direction: '→ /ar/admin/projets', admin: '→ /ar/admin/projets', technique: '→ /ar/admin/projets', fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/lots', { ...ALL_STAFF, fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/devis', { ...only('direction', 'admin', 'technique', 'achats', 'finance', 'ingenieur'), fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/tarifs', { ...only('direction', 'admin', 'technique', 'achats', 'finance', 'ingenieur'), fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/citoyens', { ...only('direction', 'admin', 'finance', 'technique', 'commercial'), fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/demandes', { ...only('direction', 'admin', 'finance', 'technique', 'commercial'), fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/achats', { ...only('direction', 'admin', 'technique', 'achats', 'finance', 'ingenieur'), fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/depenses', { ...only('direction', 'admin', 'technique', 'achats', 'finance', 'ingenieur'), fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/utilisateurs', { ...only('direction'), fournisseur: 'forbidden', anonyme: 'login' }],
  // «زيد عضو للفريق» (24/11/2026): الحساب العادي بنومرو التليفون — لمن يسيّر الحسابات وحده
  ['/ar/admin/utilisateurs?tel=20111222', { ...only('direction'), fournisseur: 'forbidden', anonyme: 'login' }],
  // الإيميلات (21/11/2026): كلّ دور وإيميلو والتجربة — لمن يسيّر الحسابات
  ['/ar/admin/emails', { ...only('direction'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  // الرسائل القصيرة (23/11/2026): الدخول بكود SMS وإعداداته — لمن يسيّر الحسابات
  ['/ar/admin/sms', { ...only('direction'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/journal', { ...only('direction', 'admin', 'finance'), fournisseur: 'forbidden', anonyme: 'login' }],
  ['/ar/fournisseur', { ...only(), fournisseur: 'ok', anonyme: 'login' }],
  ['/ar/fournisseur/produits', { ...only(), fournisseur: 'ok', anonyme: 'login' }],
  ['/ar/fournisseur/entreprise', { ...only(), fournisseur: 'ok', anonyme: 'login' }],
  // المرحلة 4: فضاء المواطن له وحده؛ والمواطن لا يدخل الإدارة ولا فضاء المزوّد
  ['/ar/citoyen', { ...NO_CLIENT, fournisseur: 'no_client', citoyen: 'ok', anonyme: 'login' }],
  ['/ar/citoyen/profil', { ...NO_CLIENT, fournisseur: 'no_client', citoyen: 'ok', anonyme: 'login' }],
  ['/ar/citoyen/demandes/nouvelle', { ...NO_CLIENT, fournisseur: 'no_client', citoyen: 'ok', anonyme: 'login' }],
  ['/ar/admin/simulateur', { ...only('direction', 'admin', 'technique'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/citoyens', { citoyen: 'forbidden' }],
  ['/ar/admin/demandes', { citoyen: 'forbidden' }],
  ['/ar/admin/journal', { citoyen: 'forbidden' }],
  ['/ar/fournisseur/produits', { citoyen: 'forbidden' }],
  // المرحلة 4 — الشطر 2: مكتبة البنود، العروض السكنية، وطلبات الأسعار عند المزوّد
  ['/ar/admin/postes', { ...only('direction', 'admin', 'technique', 'achats', 'finance', 'ingenieur'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/offres', { ...only('direction', 'admin', 'finance', 'technique', 'commercial'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  ['/ar/fournisseur/demandes', { ...only(), fournisseur: 'ok', citoyen: 'forbidden', anonyme: 'login' }],
  ['/ar/fournisseur/commandes', { ...only(), fournisseur: 'ok', citoyen: 'forbidden', anonyme: 'login' }],
  // الصفحات العمومية (§12.1)
  // «العروض السكنية» مخبّاة بكلمة صاحب المشروع (21/11/2026): غير موجودة للجميع
  ['/ar/offres', { ...Object.fromEntries(STAFF.map((s) => [s, '404'])), fournisseur: '404', citoyen: '404', anonyme: '404' }],
  // نماذج المساكن: المعرض للجميع، وإدارته لمن يعالج المطالب
  ['/ar/modeles', { ...ALL_STAFF, fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  ['/ar/admin/modeles', { ...only('direction', 'admin', 'finance', 'technique', 'commercial'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  ['/ar/presentation', { direction: 'ok', fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  // الكاتالوج الجديد (المرحلة 5، 21/11/2026): الكاتالوج بترشيحه، الدليل، و«اطلب ديفي من اللَّبنة» — عمومية للجميع
  ['/ar/choix', { direction: 'ok', fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  ['/ar/choix?categorie=peinture&tri=prix-asc&q=x', { direction: 'ok', anonyme: 'ok' }],
  ['/ar/partenaires', { direction: 'ok', fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  ['/ar/partenaires?metier=peinture&zone=11', { direction: 'ok', anonyme: 'ok' }],
  ['/ar/choix/art-99999/devis', { direction: '404', anonyme: '404' }],
  ['/ar/comment-ca-marche', { direction: 'ok', fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  // متابعة الحضيرة: قائمة الحضائر لمن له صلاحية العمل فيها؛ أدوار الميدان لا تدخل غيرها
  ['/ar/admin/chantiers', { ...only('direction', 'admin', 'technique', 'ingenieur'), ...field('ok'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  // «اليوم» (V3، 02/12/2026، «كل شيف يشوف فريقو»): أدوار الميدان تدخل لـ«اليوم» وتلقى فيه مهامّ حضائرها برك
  ['/ar/admin', field('ok')],
  ['/ar/admin/projets', field('forbidden')],
  ['/ar/admin/prestataires', field('forbidden')],
  ['/ar/admin/materiaux', field('forbidden')],
  ['/ar/admin/depenses', field('forbidden')],
  ['/ar/admin/utilisateurs', field('forbidden')],
  ['/ar/admin/emails', field('forbidden')],
  ['/ar/admin/sms', field('forbidden')],
  ['/ar/fournisseur', field('forbidden')],
  ['/ar/citoyen', field('no_client')],
  // قصص النجاح عمومية
  ['/ar/realisations', { ...ALL_STAFF, ...field('ok'), fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  // «حسابي»: كلّ موظّف، أدوار الميدان معهم — ولا أحد من الفضاءين الآخرين
  ['/ar/admin/compte', { ...ALL_STAFF, ...field('ok'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  // ملفّات الفريق (10/12/2026): staff.read = المدير العامّ والإدارة (ولّا لشخص من صلاحياتو)؛ «ملفّي» لكلّ واحد من الفريق
  ['/ar/admin/equipe', { ...only('direction', 'admin'), ...field('forbidden'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/equipe/fonctions', { ...only('direction', 'admin'), ...field('forbidden'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/equipe/organigramme', { ...only('direction', 'admin'), ...field('forbidden'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/compte/dossier', { ...ALL_STAFF, ...field('ok'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  // «طريقتان للبناء» عمومية
  ['/ar/methodes', { ...ALL_STAFF, fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  ['/ar/methodes/bloc', { direction: 'ok', fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  // «أعلن معنا» عمومية؛ لوحة الإعلانات للفريق وحده
  ['/ar/publicite', { direction: 'ok', fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  // «اتّصل بنا» و«سياسة الخصوصية»: للجميع، بحساب وبلا حساب (المتجران يفتحانهما بلا دخول)
  ['/ar/contact', { direction: 'ok', fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  ['/ar/confidentialite', { direction: 'ok', fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  ['/ar/admin/publicite', { ...ALL_STAFF, fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  // «مهني تحبّ تخدم؟» عمومية؛ طلباتها للفريق وحده
  ['/ar/professionnels', { direction: 'ok', fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  ['/ar/admin/candidatures', { ...ALL_STAFF, fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  // «شركات نتّصل بها»: قائمة عمل للفريق وحده، لا تُنشر
  ['/ar/admin/prospection', { ...ALL_STAFF, fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  // بطاقة الشريك في الـCRM (25/11/2026): أوّل جهة في القائمة
  ['/ar/admin/prospection/PRS-0001', { ...ALL_STAFF, fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  // الدفعة الثانية (25/11/2026): تقرير الجمعة لمن يشوف الشركاء؛ إدخال قائمة لمن يتابعهم برك
  ['/ar/admin/prospection/rapport', { ...ALL_STAFF, fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  // جاهزية الفتح للعموم (25/11/2026): لمن يشوف الشركاء
  ['/ar/admin/prospection/ouverture', { ...ALL_STAFF, fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  // «عرّفنا على شريك»: في فضاء الشريك وحده
  ['/ar/fournisseur/parrainage', { ...only(), fournisseur: 'ok', citoyen: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/prospection/import', { ...only('direction', 'admin', 'achats'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  // «مخابر ومكاتب مراقبة»: لمشاريع الشركة، للفريق وحده
  ['/ar/admin/prestataires', { ...ALL_STAFF, fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  // مهام المعماريين (25/11/2026): للفريق اللي يشوف المشاريع؛ «مهامي» في فضاء الشريك وحده
  ['/ar/admin/missions', { ...ALL_STAFF, ...field('forbidden'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  ['/ar/fournisseur/missions', { ...only(), fournisseur: 'ok', citoyen: 'forbidden', anonyme: 'login' }],
  // الباكات عمومية؛ «اشتراكي وفواتيري» في فضاء الشريك وحده
  ['/ar/packs', { direction: 'ok', fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  ['/ar/fournisseur/abonnement', { ...only(), fournisseur: 'ok', citoyen: 'forbidden', anonyme: 'login' }],
  // طلبات الباكات، الفواتير وتنزيلها للمحاسب، والأثمان (21/11/2026): لمن يشوف الشركاء؛ لا لأدوار الميدان ولا لغير الفريق
  ['/ar/admin/abonnements', { ...ALL_STAFF, ...field('forbidden'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/factures', { ...ALL_STAFF, ...field('forbidden'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/factures/export', { direction: 'ok', finance: 'ok', ...field('forbidden'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  ['/ar/admin/packs', { ...ALL_STAFF, ...field('forbidden'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  // دليل المعماريين وصفحة التمويل عموميان؛ «تصاميمي» في فضاء الشريك وحده
  ['/ar/architectes', { ...ALL_STAFF, fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  ['/ar/financement', { ...ALL_STAFF, fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  ['/ar/fournisseur/modeles', { ...only(), fournisseur: 'ok', citoyen: 'forbidden', anonyme: 'login' }],
  // مسار واحد (21/11/2026): «ابدأ مشروعك» عمومي، يفتحه الجميع بحساب وبلا حساب؛ والمحاكي خطوة داخله —
  // بنوعه يُفتح (§12.1: عمومي)، وبلا نوع يرجع إلى «ابدأ مشروعك»
  ['/ar/commencer', { ...ALL_STAFF, fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  ['/ar/simulateur?kind=construction', { ...ALL_STAFF, fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }],
  ['/ar/simulateur', { ...Object.fromEntries(STAFF.map((s) => [s, '→ /ar/commencer'])), fournisseur: '→ /ar/commencer', citoyen: '→ /ar/commencer', anonyme: '→ /ar/commencer' }],
]

const sessions = { anonyme: '' }
for (const who of [...STAFF, ...FIELD, 'fournisseur', 'fournisseur2']) sessions[who] = await cookiesFor(`${who}@labina.test`)
// المواطن يدخل برقم هاتفه: العنوان الداخلي = lib/citizens.ts → phoneAlias
sessions.citoyen = await cookiesFor('tn29000001@citoyen.labina.invalid')
sessions.citoyen2 = await cookiesFor('tn29000002@citoyen.labina.invalid')

let failures = 0
for (const [path, expected] of PAGES) {
  const got = {}
  for (const who of Object.keys(expected)) got[who] = (await visit(path, sessions[who])).outcome
  const wrong = Object.keys(expected).filter((who) => got[who] !== expected[who])
  failures += wrong.length
  console.log(`${wrong.length ? '✗' : '✓'} ${path}`)
  for (const who of wrong) console.log(`    ${who}: انتظرنا ${expected[who]} فجاء ${got[who]}`)
}

// الحضيرة لفريقها: من في الفريق يدخلها، ومن له صلاحية العمل وليس في الفريق لا يجدها
const sitesHtml = (await visit('/ar/admin/chantiers', sessions.chantier)).html
const siteId = sitesHtml.match(/\/ar\/admin\/chantiers\/([0-9a-f-]{36})/)?.[1]
if (!siteId) {
  console.log('✗ رئيس الحضيرة لا يرى حضيرة — هل زُرع فريق الحضيرة (seed:demo بعد فتح مشروع)؟')
  failures++
} else {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const gone = `→ /ar/admin/chantiers/${siteId}`
  const sitePages = [
    [`/ar/admin/chantiers/${siteId}`, { chantier: 'ok', architecte: 'ok', chefprojet: 'ok', direction: 'ok', ingenieur: '404', achats: 'forbidden', fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
    [`/ar/admin/chantiers/${siteId}/rapport/${today}`, { chantier: 'ok', architecte: 'ok', ingenieur: '404', fournisseur: 'forbidden', anonyme: 'login' }],
    [`/ar/admin/chantiers/${siteId}/dossier`, { chantier: 'ok', architecte: 'ok', ingenieur: '404', anonyme: 'login' }],
    // قصّة النجاح يحضّرها من أُعطي تحضيرها (الإدارة)، لا كلّ عضو — ولا رئيس المشروع بقالبه (24/11/2026)
    // القصّة مهمّة وحدها (25/11/2026): بابها التكليف بها — عضوٌ في فريق الأشغال لم يُكلَّف بها لا يجدها (404)،
    // كحضيرة ليس في فريقها؛ وشاشتا التصوير مثلها
    [`/ar/admin/chantiers/${siteId}/histoire`, { direction: 'ok', chefprojet: '404', chantier: '404', architecte: '404', ingenieur: '404', fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
    [`/ar/admin/chantiers/${siteId}/histoire/photos`, { direction: 'ok', chefprojet: '404', architecte: '404', ingenieur: '404', anonyme: 'login' }],
    [`/ar/admin/chantiers/${siteId}/histoire/video`, { direction: 'ok', chantier: '404', architecte: '404', anonyme: 'login' }],
    // «اطلب سلعة» (24/11/2026): لمن أُعطي ذلك — رئيس المشروع بقالبه، لا رئيس الحضيرة ولا المعمارية
    [`/ar/admin/chantiers/${siteId}/besoin`, { direction: 'ok', chefprojet: 'ok', chantier: 'forbidden', architecte: 'forbidden', ingenieur: 'forbidden', fournisseur: 'forbidden', anonyme: 'login' }],
    // «اطلب نقلة» (25/11/2026): نفس الباب — من أُعطي طلب النقلة، رئيس المشروع بقالبه
    [`/ar/admin/chantiers/${siteId}/transport`, { direction: 'ok', chefprojet: 'ok', chantier: 'forbidden', architecte: 'forbidden', ingenieur: 'forbidden', fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
    // شاشة طلب السلعة/النقلة وحدو (الإشعار يهزّ لها، 03/12/2026): طلب ما ثمّاش ← 404 لكلّ الفريق، والبقيّة برّا الإدارة
    [`/ar/admin/chantiers/${siteId}/besoin/00000000-0000-4000-8000-000000000000`, { direction: '404', chefprojet: '404', chantier: '404', architecte: '404', ingenieur: '404', achats: '404', fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
    [`/ar/admin/chantiers/${siteId}/transport/00000000-0000-4000-8000-000000000000`, { direction: '404', chefprojet: '404', chantier: '404', architecte: '404', ingenieur: '404', achats: '404', fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
    // «سجّل الاستلام» (25/11/2026): لمن أُعطي ذلك — رئيس المشروع بقالبه. طلبية لا وجود لها لا تُفتح (404)، ومن لا يحمل العلامة ممنوع قبل أيّ قراءة
    [`/ar/admin/chantiers/${siteId}/reception/00000000-0000-4000-8000-000000000000`, { direction: '404', chefprojet: '404', chantier: 'forbidden', architecte: 'forbidden', ingenieur: 'forbidden', achats: 'forbidden', fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
    // صفحة الحضيرة خفيفة (04/12/2026): نماذجها في شاشاتها، بنفس الصلاحيات اللي كانت تورّيها.
    // «مهمّة جديدة» و«بدّل التقدّم» لمن يوزّع المهامّ (رئيس المشروع بقالبه)، «نظّم الفريق» لمن يكوّن الفريق (الإدارة)
    [`/ar/admin/chantiers/${siteId}/taches/nouvelle`, { direction: 'ok', chefprojet: 'ok', chantier: 'forbidden', architecte: 'forbidden', fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
    [`/ar/admin/chantiers/${siteId}/etapes`, { direction: 'ok', chefprojet: 'ok', chantier: 'forbidden', architecte: 'forbidden', fournisseur: 'forbidden', anonyme: 'login' }],
    [`/ar/admin/chantiers/${siteId}/equipe`, { direction: 'ok', chefprojet: 'forbidden', chantier: 'forbidden', architecte: 'forbidden', fournisseur: 'forbidden', anonyme: 'login' }],
    // شاشة المهمّة: لكلّ الفريق؛ مهمّة ما ثمّاش (تنحّات، والإشعار القديم يحلّها) ← صفحة الحضيرة والسبب فوق (المهندس موش في الفريق: 404 كيما الحضيرة)
    [`/ar/admin/chantiers/${siteId}/taches/00000000-0000-4000-8000-000000000000`, { direction: gone, chefprojet: gone, chantier: gone, architecte: gone, ingenieur: '404', achats: 'forbidden', fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
  ]
  for (const [path, expected] of sitePages) {
    const got = {}
    for (const who of Object.keys(expected)) got[who] = (await visit(path, sessions[who])).outcome
    const wrong = Object.keys(expected).filter((who) => got[who] !== expected[who])
    failures += wrong.length
    console.log(`${wrong.length ? '✗' : '✓'} ${path.replace(siteId, '<حضيرة>')}`)
    for (const who of wrong) console.log(`    ${who}: انتظرنا ${expected[who]} فجاء ${got[who]}`)
  }
  // من لا يكتب المصاريف لا يرى خطوتيها، ولا مبلغاً في الدوسي
  // الصفحة بلا خطوة في عنوانها: لا رابط للخطوتين؛ وبالخطوة في العنوان: لا خانة تُكتب
  const architectReport = (await visit(`/ar/admin/chantiers/${siteId}/rapport/${today}`, sessions.architecte)).html
  const forced = (await visit(`/ar/admin/chantiers/${siteId}/rapport/${today}?step=equipe`, sessions.architecte)).html
  const hides = !architectReport.includes('step=equipe') && !architectReport.includes('step=frais') && !forced.includes('name="worker_name"') && !forced.includes('id="crew-copy"') && !forced.includes('name="rate"')
  console.log(`${hides ? '✓' : '✗'} المعمارية لا ترى خطوتي الخدّامة والمصاريف`)
  if (!hides) failures++
  // «شنوّا عملت اليوم» بضغطة (25/11/2026): المشاكل المعروفة أزرارٌ مختارة أو لا، والخانة كما يقرؤها الخادم
  const quick = architectReport.includes('id="rep-body"') && architectReport.includes('id="day-issues"') && architectReport.includes('aria-pressed="false"')
  console.log(`${quick ? '✓' : '✗'} تقرير اليوم: الاختيارات الجاهزة لخطوة «شنوّا عملت اليوم»`)
  if (!quick) failures++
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
    ['المسؤول التقني يرفع صورة ويكتب خاصّية ومعامل تحويل', 'technique', (h) => h.includes('type="file"') && h.includes('name="label_fr"') && h.includes('name="factor"')],
    ['مسؤول الشراءات لا يرفع ملفّاً ولا يمسّ الخصائص ولا التحويلات', 'achats', (h) => !h.includes('type="file"') && !h.includes('name="label_fr"') && !h.includes('name="factor"')],
    ['المهندس يرى الصور والخصائص ولا يجد نموذجاً لها', 'ingenieur', (h) => !h.includes('type="file"') && !h.includes('name="spec_id"')],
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

// ── الملفّات: لا تُقرأ بلا جلسة، ووثيقة مزوّدٍ لا يراها مزوّد آخر ──
// المفتاح السرّي هنا للبحث عن ملفّ نجرّب به فقط؛ الطلبات نفسها تمرّ بالموقع.
const admin = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, clientOptions())
const expectStatus = async (label, path, who, wanted) => {
  const res = await get(SITE + path, { redirect: 'manual', headers: sessions[who] ? { cookie: sessions[who] } : {} })
  const pass = res.status === wanted
  if (!pass) failures++
  console.log(`${pass ? '✓' : '✗'} ${label}${pass ? '' : ` — انتظرنا ${wanted} فجاء ${res.status}`}`)
}

const { data: photo } = await admin
  .from('material_images')
  .select('id, materials!inner(status)')
  .eq('materials.status', 'validated')
  .limit(1)
  .maybeSingle()
const { data: catalogueDoc } = await admin
  .from('material_documents')
  .select('id, materials!inner(status)')
  .is('supplier_id', null)
  .eq('materials.status', 'validated')
  .limit(1)
  .maybeSingle()
const { data: owner } = await admin.from('suppliers').select('id').eq('email', 'fournisseur@labina.test').maybeSingle()
const { data: supplierDoc } = owner
  ? await admin.from('material_documents').select('id').eq('supplier_id', owner.id).limit(1).maybeSingle()
  : { data: null }

if (photo) {
  const path = `/api/files/photo/${photo.id}`
  await expectStatus('صورة مادّة: الزائر بلا جلسة لا يراها', path, 'anonyme', 401)
  await expectStatus('صورة مادّة: الموظّف يراها', path, 'commercial', 200)
  await expectStatus('صورة مادّة مصادَق عليها: المزوّد يراها', path, 'fournisseur', 200)
} else console.log('— لا صورة في القاعدة: فحص الصور لم يُجرَ')

if (catalogueDoc) {
  const path = `/api/files/document/${catalogueDoc.id}`
  await expectStatus('وثيقة الكاتالوج: الزائر بلا جلسة لا يراها', path, 'anonyme', 401)
  await expectStatus('وثيقة الكاتالوج: كلّ مزوّد يراها', path, 'fournisseur2', 200)
} else console.log('— لا وثيقة كاتالوج في القاعدة: فحصها لم يُجرَ')

if (supplierDoc) {
  const path = `/api/files/document/${supplierDoc.id}`
  await expectStatus('وثيقة مزوّد: صاحبها يراها', path, 'fournisseur', 200)
  await expectStatus('وثيقة مزوّد: الإدارة تراها', path, 'direction', 200)
  await expectStatus('وثيقة مزوّد: مزوّد آخر لا يراها (غير موجودة عنده)', path, 'fournisseur2', 404)
} else console.log('— لا وثيقة مزوّد في القاعدة: فحصها لم يُجرَ')

// ── المرحلة 2: الديفي — من يحضّر، من يصادق، ومن لا يرى المبالغ ──
const { data: openVersion } = await admin.from('estimate_versions').select('id').in('status', ['draft', 'in_preparation']).limit(1).maybeSingle()
const { data: frozenVersion } = await admin.from('estimate_versions').select('id, estimate_id').eq('status', 'validated').limit(1).maybeSingle()
// محتوى الصفحة وحدو، بلا الرأس: جرس الإشعارات ينجّم يكون فيه مبلغ يخصّ القارئ (عهدتو، 30/11/2026)
const mainOf = (h) => {
  const a = h.indexOf('<main')
  const b = h.indexOf('</main>')
  return a >= 0 && b > a ? h.slice(a, b) : h
}

const pageCheck = async (label, path, who, test) => {
  const { outcome, html } = await visit(path, sessions[who])
  const pass = test(outcome, html)
  if (!pass) failures++
  console.log(`${pass ? '✓' : '✗'} ${label}${pass ? '' : ` (${outcome})`}`)
}

if (openVersion) {
  const path = `/ar/admin/devis/${openVersion.id}`
  await pageCheck('ديفي مفتوح: المهندس يحضّره (كمّيات وأسعار)', path, 'ingenieur', (o, h) => o === 'ok' && h.includes('name="material_pick"') && h.includes('name="designation"'))
  await pageCheck('ديفي مفتوح: المسؤول المالي يرى المبالغ ولا يجد نموذجاً', path, 'finance', (o, h) => o === 'ok' && !h.includes('name="material_pick"') && !h.includes('name="quantity"'))
  await pageCheck('ديفي: العون التجاري لا يدخله', path, 'commercial', (o) => o === 'forbidden')
  await pageCheck('ديفي: المزوّد لا يدخله', path, 'fournisseur', (o) => o === 'forbidden')
  await pageCheck('نسخة الطباعة: العون التجاري لا يدخلها', `${path}/imprimer`, 'commercial', (o) => o === 'forbidden')
} else console.log('— لا ديفي مفتوح في القاعدة: فحصه لم يُجرَ')

if (frozenVersion) {
  const path = `/ar/admin/devis/${frozenVersion.id}`
  await pageCheck('ديفي مصادَق عليه: لا نموذج تعديل ولو للمدير', path, 'direction', (o, h) => o === 'ok' && !h.includes('name="material_pick"') && !h.includes('name="row_id"') && !h.includes('name="vat_rate"'))
  await pageCheck('ديفي مصادَق عليه: نسخة الطباعة تُفتح', `${path}/imprimer`, 'finance', (o, h) => o === 'ok' && h.includes('print-doc'))
  const { data: project } = await admin.from('cost_estimates').select('project_id').eq('id', frozenVersion.estimate_id).maybeSingle()
  if (project) {
    // بطاقة المشروع (24/11/2026): مبلغ العقد وأقساطه مع مبالغ الديفيات — لمن يراها وحده
    // ملفّ المشروع الواحد (26/11/2026): خمس خانات (?tab=)، كلّ وحدة بصلاحيتها — نفس الفحوص، خانة بخانة
    const file = `/ar/admin/projets/${project.project_id}`
    // رابط حقيقي (href="…")، موش كود المكوّن اللي وضع التطوير يحطّو في الصفحة للتصحيح
    const noEstimates = (h) => !h.includes('href="/ar/admin/devis/') && !h.includes('name="title"') && !h.includes('id="echeancier"') && !h.includes('id="contract-amounts"') && !h.includes('/modifier')
    await pageCheck('المشروع: العون التجاري يراه بلا ديفيات ولا مبالغ، ولا عقد ولا أقساط', `${file}?tab=demande`, 'commercial', (o, h) => o === 'ok' && h.includes('id="project-facts"') && h.includes('id="file-head"') && noEstimates(h))
    // خانات V3 (05/12/2026): resume · etude · chantier · finance — ?tab=contrat القديمة تولّي «المالية»، ممنوعة عليه فتتحلّ خانة أخرى
    await pageCheck('ملفّ المشروع: خانة المالية (العقد) ممنوعة على العون التجاري (تتحلّ خانة أخرى، بلا عقد ولا أقساط ولا ميزانية)', `${file}?tab=contrat`, 'commercial', (o, h) => o === 'ok' && !h.includes('id="file-tab-finance"') && !h.includes('id="file-budget"') && noEstimates(h))
    await pageCheck('ملفّ المشروع: العون التجاري في «الدراسة والديفي» يرى العروض برك، بلا ملخّص الدراسة ولا جدول الديفيات', `${file}?tab=devis`, 'commercial', (o, h) => o === 'ok' && h.includes('id="offres"') && !h.includes('id="file-study"') && noEstimates(h))
    await pageCheck('المشروع: المهندس يرى الديفيات وملخّص الدراسة ولا يعدّل البطاقة', `${file}?tab=devis`, 'ingenieur', (o, h) => o === 'ok' && h.includes('/admin/devis/') && h.includes('id="file-study"') && !h.includes('/modifier') && !inForm(h, 'name="built_area_m2"'))
    await pageCheck('المشروع: المهندس يرى العقد ولا يعدّل البطاقة ولا الأقساط', `${file}?tab=contrat`, 'ingenieur', (o, h) => o === 'ok' && h.includes('id="echeancier"') && !h.includes('/modifier') && !inForm(h, 'name="built_area_m2"') && !inForm(h, 'name="value"'))
    // الميزانية مفصّلة (25/11/2026): المسؤول المالي يكتب أقساط الحريف بعلامتها، لا بالعقد ولا بالبطاقة
    await pageCheck('المشروع: المسؤول المالي يرى الأقساط ولا يعدّل البطاقة ولا العقد', `${file}?tab=contrat`, 'finance', (o, h) => o === 'ok' && h.includes('id="echeancier"') && !h.includes('/modifier') && !inForm(h, 'name="contract_amount"'))
    // رئيس الحظيرة ما يدخلش ملفّ المشروع (ما عندوش projects.read): يكتب التقرير من الحضيرة برك
    await pageCheck('ملفّ المشروع: رئيس الحظيرة ما يدخلوش', file, 'chantier', (o) => o === 'forbidden')
    // V4 (07/12/2026): «عدّل البطاقة» ورقة في الملفّ (?modifier=1)؛ «/modifier» القديم يفحص الحقّ ثمّ يحوّل لها
    await pageCheck('«عدّل البطاقة»: المدير يفتحها', `${file}?modifier=1`, 'direction', (o, h) => o === 'ok' && inForm(h, 'name="client_name"') && inForm(h, 'name="contract_amount"'))
    await pageCheck('«عدّل البطاقة»: المهندس يشوف الملفّ بلا الورقة', `${file}?modifier=1`, 'ingenieur', (o, h) => o === 'ok' && !inForm(h, 'name="client_name"'))
    await pageCheck('«عدّل البطاقة»: المهندس لا يدخلها', `/ar/admin/projets/${project.project_id}/modifier`, 'ingenieur', (o) => o === 'forbidden')
    await pageCheck('«عدّل البطاقة»: العون التجاري لا يدخلها', `/ar/admin/projets/${project.project_id}/modifier`, 'commercial', (o) => o === 'forbidden')
  }
} else console.log('— لا ديفي مصادَق عليه في القاعدة: فحصه لم يُجرَ')

// الصلاحية للشخص (24/11/2026): رئيس المشروع يدخل حضائر فريقه وحدها، وبطاقة الصلاحيات لمن يدير الحسابات
{
  const { data: chef } = await admin.from('users').select('id').eq('email', 'chefprojet@labina.test').maybeSingle()
  const { data: mine } = chef ? await admin.from('project_members').select('project_id').eq('user_id', chef.id) : { data: [] }
  const memberOf = new Set((mine ?? []).map((m) => m.project_id))
  const { data: all } = await admin.from('projects').select('id').neq('status', 'archived').limit(50)
  const other = (all ?? []).find((p) => !memberOf.has(p.id))
  if (chef && other) {
    await pageCheck('رئيس المشروع: حضيرة ليس في فريقها لا يجدها', `/ar/admin/chantiers/${other.id}`, 'chefprojet', (o) => o === '404')
    await pageCheck('المدير العامّ يدخل الحضائر كلّها', `/ar/admin/chantiers/${other.id}`, 'direction', (o) => o === 'ok')
  } else console.log('— لا مشروع خارج فريق رئيس المشروع: فحصه لم يُجرَ')
  if (chef) {
    const sheet = `/ar/admin/utilisateurs/${chef.id}`
    await pageCheck('بطاقة الصلاحيات: المدير العامّ يفتحها بعلاماتها، بلا المقفولة ولا المقسَّمة', sheet, 'direction', (o, h) => o === 'ok' && inForm(h, 'name="grant"') && h.includes('value="sites.pay"') && !h.includes('value="sites.manage"') && !h.includes('value="users.manage"'))
    await pageCheck('بطاقة الصلاحيات: المدير (بلا إدارة الحسابات) لا يدخلها', sheet, 'admin', (o) => o === 'forbidden')
    await pageCheck('بطاقة الصلاحيات: صاحبها لا يدخلها', sheet, 'chefprojet', (o) => o === 'forbidden')
  }
}

await pageCheck('التعريفات: المهندس يراها ولا يبدّلها', '/ar/admin/tarifs', 'ingenieur', (o, h) => o === 'ok' && !h.includes('name="amount"'))
await pageCheck('التعريفات: المسؤول التقني يسجّل تعريفة', '/ar/admin/tarifs', 'technique', (o, h) => o === 'ok' && h.includes('name="amount"'))
await pageCheck('اللوطات: مسؤول الشراءات يراها ولا يعدّلها', '/ar/admin/lots', 'achats', (o, h) => o === 'ok' && !h.includes('name="name_fr"'))

// ── المرحلة 3: الميزانية، الشراءات، المصاريف ──
const { data: anyOrder } = await admin.from('purchase_orders').select('id, project_id, request_id').neq('status', 'draft').limit(1).maybeSingle()
if (anyOrder) {
  const order = `/ar/admin/commandes/${anyOrder.id}`
  const budget = `/ar/admin/projets/${anyOrder.project_id}/budget`
  await pageCheck('طلبية: المسؤول المالي يسجّل فاتورة، ولا يسجّل استلاماً', order, 'finance', (o, h) => o === 'ok' && h.includes('name="supplier_invoice_no"') && !h.includes('name="received_on"'))
  await pageCheck('طلبية: مسؤول الشراءات يسجّل استلاماً، ولا فاتورة ولا دفعة', order, 'achats', (o, h) => o === 'ok' && !h.includes('name="supplier_invoice_no"') && !h.includes('name="paid_on"'))
  await pageCheck('طلبية: العون التجاري والمزوّد لا يدخلانها', order, 'commercial', (o) => o === 'forbidden')
  await pageCheck('طلبية: المزوّد لا يدخلها', order, 'fournisseur', (o) => o === 'forbidden')
  await pageCheck('الميزانية: المسؤول المالي يحيّنها ويسجّل مصروفاً', budget, 'finance', (o, h) => o === 'ok' && h.includes('name="reason"') && h.includes('name="expense_date"'))
  await pageCheck('الميزانية: المسؤول التقني يراها ولا يحيّن ولا يسجّل مصروفاً', budget, 'technique', (o, h) => o === 'ok' && !h.includes('name="expense_date"') && !h.includes('id="rev-amount"'))
  await pageCheck('الميزانية: العون التجاري لا يدخلها', budget, 'commercial', (o) => o === 'forbidden')
  // المال والشراءات مفصّلة (24/11/2026): من يرى الميزانية بلا عملية مال لا يجد نموذج عهدة ولا إلغاء، والميدان لا يدخل الطلبية
  await pageCheck('الميزانية: المسؤول التقني لا يسلّم عهدة ولا يلغي سطر مال', budget, 'technique', (o, h) => o === 'ok' && !h.includes('name="given_on"') && !h.includes('name="advance_id"') && !h.includes('name="expense_id"'))
  await pageCheck('طلبية: المهندس يحرّرها ويستلم، ولا فاتورة ولا دفعة ولا إلغاء دفعة', order, 'ingenieur', (o, h) => o === 'ok' && !h.includes('name="supplier_invoice_no"') && !h.includes('name="paid_on"') && !h.includes('name="payment_id"'))
  await pageCheck('طلبية: رئيس المشروع لا يدخلها', order, 'chefprojet', (o) => o === 'forbidden')
  if (anyOrder.request_id) {
    const request = `/ar/admin/achats/${anyOrder.request_id}`
    await pageCheck('مطلب شراء: المهندس يراه؛ العون التجاري لا', request, 'ingenieur', (o) => o === 'ok')
    await pageCheck('مطلب شراء: العون التجاري لا يدخله', request, 'commercial', (o) => o === 'forbidden')
  }
} else console.log('— لا طلبية في القاعدة: فحوص المرحلة 3 لم تُجرَ')

// استلام السلعة من صفحة الحضيرة (25/11/2026): رئيس المشروع يستلم في حضائر فريقه — بلا ثمن ولا مبلغ، وبلا باب الشراءات
{
  const { data: chef } = await admin.from('users').select('id').eq('email', 'chefprojet@labina.test').maybeSingle()
  const { data: mine } = chef ? await admin.from('project_members').select('project_id').eq('user_id', chef.id) : { data: [] }
  const memberOf = (mine ?? []).map((m) => m.project_id)
  const { data: siteOrder } = memberOf.length ? await admin.from('purchase_orders').select('id, project_id').in('project_id', memberOf).in('status', ['sent', 'partially_received', 'received']).limit(1).maybeSingle() : { data: null }
  if (siteOrder) {
    const site = `/ar/admin/chantiers/${siteOrder.project_id}`
    const reception = `${site}/reception/${siteOrder.id}`
    await pageCheck('استلام: رئيس المشروع يفتح طلبية حضيرته، بلا ثمن ولا مبلغ', reception, 'chefprojet', (o, h) => o === 'ok' && h.includes('id="reception-status"') && !mainOf(h).includes('د.ت') && !h.includes('name="unit_price"'))
    await pageCheck('استلام: رئيس الحضيرة (بلا العلامة) لا يدخل', reception, 'chantier', (o) => o === 'forbidden')
    await pageCheck('استلام: مسؤول الشراءات لا يدخل من باب الحضيرة', reception, 'achats', (o) => o === 'forbidden')
    await pageCheck('الحضيرة: رئيس المشروع يرى السلعة الجاية', site, 'chefprojet', (o, h) => o === 'ok' && h.includes('id="livraisons"'))
    await pageCheck('الحضيرة: المعمارية لا ترى السلعة الجاية ولا رابط استلام', site, 'architecte', (o, h) => o === 'ok' && !h.includes('id="livraisons"') && !h.includes('/reception/'))
    await pageCheck('طلبية: رئيس المشروع ما زال لا يدخل صفحتها في الشراءات', `/ar/admin/commandes/${siteOrder.id}`, 'chefprojet', (o) => o === 'forbidden')
    // طلبية حضيرة لا تُفتح من باب حضيرة أخرى، ولو لمن يدخل الحضائر كلّها
    const { data: all } = await admin.from('projects').select('id').neq('status', 'archived').limit(50)
    const other = (all ?? []).find((p) => p.id !== siteOrder.project_id)
    if (other) await pageCheck('استلام: طلبية حضيرة لا تُفتح من باب حضيرة أخرى', `/ar/admin/chantiers/${other.id}/reception/${siteOrder.id}`, 'direction', (o) => o === '404')
  } else console.log('— لا طلبية مبعوثة في حضائر رئيس المشروع: فحص الاستلام لم يُجرَ')
}

// تفصيل صلاحيات الحرفاء والشركاء والكاتالوج (25/11/2026): من يحمل الأقسام يجد نماذجها، ومن يطّلع فقط لا يجد واحداً
{
  const { data: partner } = await admin.from('suppliers').select('id').limit(1).maybeSingle()
  if (partner) {
    const sheet = `/ar/admin/fournisseurs/${partner.id}`
    const tradeLocked = (h) => /id="partner-trade"[^>]*disabled/.test(h)
    await pageCheck('بطاقة الشريك: مسؤول الشراءات يبدّل نوعه', sheet, 'achats', (o, h) => o === 'ok' && h.includes('id="partner-trade"') && !tradeLocked(h))
    await pageCheck('بطاقة الشريك: المسؤول المالي يراها، ولا يبدّل نوعه ولا يفعّل ولا يوقف', sheet, 'finance', (o, h) => o === 'ok' && tradeLocked(h) && !h.includes('name="to" value="suspended"') && !h.includes('name="to" value="active"'))
    await pageCheck('إيميل للشريك: مسؤول الشراءات يفتح الشاشة', `${sheet}/email`, 'achats', (o) => o === 'ok')
    await pageCheck('إيميل للشريك: المسؤول المالي (يطّلع فقط) ممنوع', `${sheet}/email`, 'finance', (o) => o === 'forbidden')
  } else console.log('— لا شريك في القاعدة: فحص بطاقته لم يُجرَ')
  const { data: client } = await admin.from('citizens').select('id').limit(1).maybeSingle()
  if (client) {
    await pageCheck('إيميل للحريف: العون التجاري يفتح الشاشة', `/ar/admin/citoyens/${client.id}/email`, 'commercial', (o) => o === 'ok')
    await pageCheck('إيميل للحريف: المسؤول التقني (يطّلع فقط) ممنوع', `/ar/admin/citoyens/${client.id}/email`, 'technique', (o) => o === 'forbidden')
  } else console.log('— لا حريف في القاعدة: فحص شاشة الإيميل لم يُجرَ')
  await pageCheck('مادّة جديدة: المسؤول التقني يفتح الشاشة؛ مسؤول الشراءات لا', '/ar/admin/materiaux/nouveau', 'technique', (o) => o === 'ok')
  await pageCheck('مادّة جديدة: مسؤول الشراءات (يطّلع فقط) ممنوع', '/ar/admin/materiaux/nouveau', 'achats', (o) => o === 'forbidden')
}

// تفصيل صلاحيات المشاريع والديفيات (25/11/2026): خانات العقد لمن يكتب العقد، والمحاكي لمن يبدّل أثمانه أو ينشره
await pageCheck('مشروع جديد: المسؤول التقني يرى خانات العقد', '/ar/admin/projets?nouveau=1', 'technique', (o, h) => o === 'ok' && h.includes('id="prj-contract"') && h.includes('name="contract_amount"'))
await pageCheck('المحاكي في الإدارة: المسؤول التقني يبدّل الأثمان وينشر', '/ar/admin/simulateur', 'technique', (o, h) => o === 'ok' && h.includes('name="publish"') && h.includes('id="sim-edit"') && !/id="sim-edit"[^>]*disabled/.test(h))
await pageCheck('المحاكي في الإدارة: المهندس (يرى الديفيات، بلا الأسعار) ممنوع', '/ar/admin/simulateur', 'ingenieur', (o) => o === 'forbidden')
await pageCheck('المتري: المهندس يرى شاشة المشاريع بلا «عدّل البطاقة»', '/ar/admin/projets', 'ingenieur', (o, h) => o === 'ok' && !h.includes('/admin/projets/nouveau') && !h.includes('projets?nouveau=1'))

const { data: pendingRequest } = await admin.from('purchase_requests').select('id').eq('status', 'submitted').limit(1).maybeSingle()
if (pendingRequest) {
  const path = `/ar/admin/achats/${pendingRequest.id}`
  await pageCheck('مطلب ينتظر: مسؤول الشراءات لا يصادق عليه', path, 'achats', (o, h) => o === 'ok' && !h.includes('name="decision"'))
  await pageCheck('مطلب ينتظر: المسؤول المالي يصادق', path, 'finance', (o, h) => o === 'ok' && h.includes('name="decision"'))
}

const { data: projectDoc } = await admin.from('project_documents').select('id').limit(1).maybeSingle()
if (projectDoc) {
  const path = `/api/files/project/${projectDoc.id}`
  await expectStatus('وثيقة مشروع: المسؤول المالي يراها', path, 'finance', 200)
  await expectStatus('وثيقة مشروع: المزوّد لا يراها', path, 'fournisseur', 404)
  await expectStatus('وثيقة مشروع: العون التجاري لا يراها', path, 'commercial', 404)
  await expectStatus('وثيقة مشروع: الزائر بلا جلسة لا يراها', path, 'anonyme', 401)
} else console.log('— لا وثيقة مشروع في القاعدة: فحصها لم يُجرَ')

// ── المواطنون: المعطيات المالية بصلاحيتها، والقرار بيد صاحبه (§9، §10.3) ──
const { data: withProfile } = await admin.from('financial_profiles').select('citizen_id').limit(1).maybeSingle()
if (withProfile) {
  const path = `/ar/admin/citoyens/${withProfile.citizen_id}`
  // الملفّ العائلي والمالي مخبّى على الكلّ (صاحب المشروع، 21/11/2026: «طلب التمويل بركة»)
  await pageCheck('ملفّ حريف: العون التجاري يفتح مطلباً، والمعطيات المالية مخبّاة', path, 'commercial', (o, h) => o === 'ok' && !h.includes('name="income"') && h.includes('name="housing_type"'))
  await pageCheck('ملفّ مواطن: المسؤول التقني يراه بلا أيّ معطى مالي', path, 'technique', (o, h) => o === 'ok' && !h.includes('name="income"') && !h.includes('id="finance"') && !h.includes('name="housing_type"'))
  await pageCheck('ملفّ حريف: المسؤول المالي يراه بلا معطى مالي ولا يفتح مطلباً', path, 'finance', (o, h) => o === 'ok' && !h.includes('name="income"') && !h.includes('name="housing_type"'))
  await pageCheck('ملفّ مواطن: مسؤول الشراءات لا يدخله', path, 'achats', (o) => o === 'forbidden')
  await pageCheck('ملفّ مواطن: المهندس لا يدخله', path, 'ingenieur', (o) => o === 'forbidden')
  await pageCheck('ملفّ مواطن: المزوّد لا يدخله', path, 'fournisseur', (o) => o === 'forbidden')
} else console.log('— لا ملفّ مالي في القاعدة: فحصه لم يُجرَ')

const { data: toDecide } = await admin.from('housing_requests').select('id').eq('status', 'pending_decision').limit(1).maybeSingle()
if (toDecide) {
  const path = `/ar/admin/demandes/${toDecide.id}`
  await pageCheck('مطلب ينتظر القرار: العون التجاري لا يقرّر', path, 'commercial', (o, h) => o === 'ok' && !h.includes('name="decision"'))
  await pageCheck('مطلب ينتظر القرار: المدير يقرّر', path, 'admin', (o, h) => o === 'ok' && h.includes('name="decision"'))
  await pageCheck('مطلب سكن: المزوّد لا يدخله', path, 'fournisseur', (o) => o === 'forbidden')
} else console.log('— لا مطلب ينتظر القرار: فحصه لم يُجرَ')

const { data: incomeDoc } = await admin.from('application_documents').select('id').eq('kind', 'revenus').limit(1).maybeSingle()
const { data: identityDoc } = await admin.from('application_documents').select('id').eq('kind', 'identite').limit(1).maybeSingle()
if (incomeDoc && identityDoc) {
  await expectStatus('إثبات مداخيل: العون التجاري يفتحه', `/api/files/citizen/${incomeDoc.id}`, 'commercial', 200)
  await expectStatus('إثبات مداخيل: المسؤول التقني لا يفتحه', `/api/files/citizen/${incomeDoc.id}`, 'technique', 404)
  await expectStatus('وثيقة هويّة: المسؤول التقني يفتحها', `/api/files/citizen/${identityDoc.id}`, 'technique', 200)
  await expectStatus('وثيقة مواطن: مسؤول الشراءات لا يفتحها', `/api/files/citizen/${identityDoc.id}`, 'achats', 404)
  await expectStatus('وثيقة مواطن: المزوّد لا يفتحها', `/api/files/citizen/${identityDoc.id}`, 'fournisseur', 404)
  await expectStatus('وثيقة مواطن: الزائر بلا جلسة لا يفتحها', `/api/files/citizen/${identityDoc.id}`, 'anonyme', 401)
} else console.log('— لا وثائق مواطن في القاعدة: فحصها لم يُجرَ')

// ── المرحلة 4: المواطن يرى ملفّه هو، لا ملفّ غيره (§10.3 · السيناريوهان 14 و15) ──
const { data: citizenA } = await admin.from('citizens').select('id').eq('phone', '29000001').maybeSingle()
const { data: ownRequest } = citizenA ? await admin.from('housing_requests').select('id').eq('citizen_id', citizenA.id).limit(1).maybeSingle() : { data: null }
if (ownRequest) {
  const path = `/ar/citoyen/demandes/${ownRequest.id}`
  await pageCheck('مطلب مواطن: صاحبه يتابعه ويرفع وثيقة', path, 'citoyen', (o, h) => o === 'ok' && h.includes('name="file"'))
  await pageCheck('مطلب مواطن: مواطن آخر لا يراه (غير موجود عنده)', path, 'citoyen2', (o) => o === '404')
  await pageCheck('مطلب مواطن: الموظّف لا يدخل فضاء المواطن', path, 'commercial', (o) => o === 'no_client')
  await pageCheck('مطلب مواطن: المزوّد لا يدخله', path, 'fournisseur', (o) => o === 'no_client')
  await pageCheck('مطلب مواطن في الإدارة: المواطن لا يدخله ولو كان مطلبه', `/ar/admin/demandes/${ownRequest.id}`, 'citoyen', (o) => o === 'forbidden')
  await pageCheck('ملفّ مواطن في الإدارة: المواطن لا يدخله ولو كان ملفّه', `/ar/admin/citoyens/${citizenA.id}`, 'citoyen', (o) => o === 'forbidden')
  // صفحة المتابعة لا تحمل ملاحظات الإدارة ولا اسم من كتبها
  await pageCheck('متابعة المطلب: بلا ملاحظات داخلية ولا أسماء الموظّفين', path, 'citoyen', (o, h) => o === 'ok' && !h.includes('ملاحظة داخلية') && !h.includes('اتّصال بالحريف') && !h.includes('عون تجاري') && !h.includes('مدير ('))

  const { data: ownDoc } = await admin.from('application_documents').select('id').eq('request_id', ownRequest.id).limit(1).maybeSingle()
  if (ownDoc) {
    await expectStatus('وثيقة مطلب: صاحب المطلب يفتحها', `/api/files/citizen/${ownDoc.id}`, 'citoyen', 200)
    await expectStatus('وثيقة مطلب: مواطن آخر لا يفتحها', `/api/files/citizen/${ownDoc.id}`, 'citoyen2', 404)
  } else console.log('— لا وثيقة على مطلب مواطن التجربة: فحصها لم يُجرَ')
} else console.log('— لا مطلب لمواطن التجربة: فحوص المرحلة 4 لم تُجرَ (شغّل seed:demo)')

// وثيقة مواطن آخر: تُطلب من القاعدة وثيقةٌ ليست لمواطن التجربة — على قاعدة جديدة لا توجد
const { data: othersDoc } = citizenA
  ? await admin.from('application_documents').select('id, housing_requests!inner(citizen_id)').neq('housing_requests.citizen_id', citizenA.id).limit(1).maybeSingle()
  : { data: null }
if (othersDoc) await expectStatus('وثيقة مواطن آخر: المواطن لا يفتحها', `/api/files/citizen/${othersDoc.id}`, 'citoyen', 404)
else console.log('— لا وثيقة لمواطن آخر في القاعدة: فحصها لم يُجرَ')
if (photo) await expectStatus('صورة مادّة من الكاتالوج: المواطن لا يفتحها', `/api/files/photo/${photo.id}`, 'citoyen', 404)
if (projectDoc) await expectStatus('وثيقة مشروع: المواطن لا يفتحها', `/api/files/project/${projectDoc.id}`, 'citoyen', 404)

// المعطيات المالية لمواطن لا تظهر في فضاء مواطن آخر، ولا يحمل فضاؤه معرّف ملفّ غيره
await pageCheck('معطياتي: المختصر فقط — بلا مداخيل، بلا ملاحظات الإدارة، بلا معرّف ملفّ', '/ar/citoyen/profil', 'citoyen', (o, h) => o === 'ok' && h.includes('name="full_name"') && !h.includes('name="income"') && !h.includes('name="notes"') && !h.includes('name="citizen_id"'))
// المطلب: أوّلاً النوع (شاشة)، ثمّ نموذجه — ولا نموذج من الثلاثة يسأل عن المداخيل أو العائلة (20/11/2026)
await pageCheck('إيداع المطلب: أوّلاً نوع الأشغال', '/ar/citoyen/demandes/nouvelle', 'citoyen', (o, h) => o === 'ok' && h.includes('id="nr-kinds"') && !h.includes('name="income"'))
for (const [kind, field] of [
  ['construction', 'name="housing_type"'],
  ['cloture', 'name="linear_meters"'],
  ['amenagement', 'name="space_kind"'],
]) {
  await pageCheck(`إيداع المطلب (${kind}): بلا أيّ سؤال عن المداخيل أو العائلة`, `/ar/citoyen/demandes/nouvelle?travaux=${kind}`, 'citoyen', (o, h) => o === 'ok' && h.includes(field) && !h.includes('name="income"') && !h.includes('name="family_status"'))
}
if (ownRequest) {
  const { data: asked } = await admin.from('housing_requests').select('details_requested_at').eq('id', ownRequest.id).maybeSingle()
  const complement = `/ar/citoyen/demandes/${ownRequest.id}/complement`
  if (asked && !asked.details_requested_at) {
    // الملفّ العائلي والمالي مخبّى (21/11/2026): النموذج «غير موجود» للحريف نفسه
    await pageCheck('النموذج التكميلي: مخبّى، حتّى لصاحب المطلب', complement, 'citoyen', (o) => o === '404')
  }
  await pageCheck('النموذج التكميلي: مواطن آخر لا يراه', complement, 'citoyen2', (o) => o === '404')
  await pageCheck('النموذج التكميلي: الموظّف لا يدخله', complement, 'commercial', (o) => o === 'no_client')
}
// زرّ الحفظ للحريف وحده. «ابعث مطلبك توّا» (23/11/2026) للحريف مباشرة وللزائر عبر التسجيل؛ الموظّف لا يبعث باسم حريف.
// «اختار التشطيبات قبل» للجميع: الزائر تُحفظ داره في متصفّحه، لا في القاعدة. وسلّم المراحل لا يُعرض: المرحلة المختارة وحدها
const SAVE = 'id="sim-save"'
const SEND = 'id="sim-send"'
const SEND_TARGET = '/ar/citoyen/demandes/nouvelle?travaux=construction&type=maison&area=120&floors=1&stage=gros_oeuvre'
const ESTIMATE = '/ar/simulateur?type=maison&area=120&floors=1&stage=gros_oeuvre'
await pageCheck('المحاكي: الزائر يرى النتيجة، يبعث عبر التسجيل، ولا يجد زرّ حفظ', '/ar/simulateur?type=maison&area=120&floors=1&stage=fini', 'anonyme', (o, h) => o === 'ok' && h.includes('id="sim-total"') && h.includes('id="sim-next"') && h.includes(SEND) && h.includes('/ar/citoyen/entrer?next=') && !h.includes(SAVE))
await pageCheck('المحاكي: المواطن يحفظ، ويبعث مطلبه مباشرة', '/ar/simulateur?type=maison&area=120&floors=1&stage=fini', 'citoyen', (o, h) => o === 'ok' && h.includes(SAVE) && h.includes(SEND) && h.includes('href="/ar/citoyen/demandes/nouvelle?travaux=construction&amp;type=maison'))
// الزرّ يبان للموظّف كذلك (23/11/2026)، لكنّه لا يفتح «ابعثلنا»: يتعدّى على «أنت داخل بهذا الحساب» ليدخل بحساب حريف
await pageCheck('المحاكي: الموظّف يراه ولا يحفظ؛ زرّ البعث يطلب منه حساب حريف', '/ar/simulateur?type=maison&area=120&floors=1&stage=fini', 'commercial', (o, h) => o === 'ok' && !h.includes(SAVE) && h.includes(SEND) && h.includes('href="/ar/connexion?next=') && h.includes('id="sim-send-other"') && !h.includes('href="/ar/citoyen/demandes/nouvelle?travaux=construction&amp;type=maison'))
await pageCheck('«أنت داخل بهذا الحساب»: الوجهة تبقى في زرّ الخروج', `/ar/connexion?next=${encodeURIComponent(SEND_TARGET)}`, 'commercial', (o, h) => o === 'ok' && h.includes('id="already-body"') && h.includes('name="next"'))
await pageCheck('المحاكي: المرحلة المختارة وحدها — الأخرى رابط، لا سلّم مراحل', ESTIMATE, 'anonyme', (o, h) => o === 'ok' && !h.includes('id="sim-stages"') && h.includes('id="sim-other-stage-') && h.includes('stage=semi_fini'))
// شاشة «ابعثلنا»: مشروعه ملخَّص فوق، والتقدير يُعاد حسابه؛ نوع الدار ومساحتها لا يُسأل عنهما مرّتين
const SEND_SCREEN = '/ar/citoyen/demandes/nouvelle?travaux=construction&type=maison&area=120&floors=1&stage=gros_oeuvre'
await pageCheck('«ابعثلنا» من التقدير: الملخّص فوق، ثمّ «عندك بلان؟ عندك معماري؟»', SEND_SCREEN, 'citoyen', (o, h) => o === 'ok' && h.includes('id="send-recap"') && h.includes('id="send-estimate"') && h.includes('name="from_estimate"') && h.includes('name="has_plan"') && h.includes('name="has_architect"') && !h.includes('name="housing_type"') && !h.includes('name="income"'))
await pageCheck('«ابعثلنا» من التقدير: الزائر يُحال إلى الدخول', SEND_SCREEN, 'anonyme', (o) => o === 'login')
await pageCheck('«ابعثلنا» من التقدير: الموظّف لا يدخلها', SEND_SCREEN, 'commercial', (o) => o === 'no_client')

// ── المرحلة 4 — الشطر 2: المزوّد يرى طلبات الأسعار التي استُشير فيها، وطلبياته هو (§10.3) ──
const { data: supplierA } = await admin.from('suppliers').select('id').eq('email', 'fournisseur@labina.test').maybeSingle()
const { data: rfqRows } = supplierA
  ? await admin.from('purchase_request_suppliers').select('request_id, purchase_requests!inner(status, projects(name, ref))').eq('supplier_id', supplierA.id).neq('purchase_requests.status', 'draft').limit(1)
  : { data: [] }
const rfq = rfqRows?.[0]
if (rfq) {
  const path = `/ar/fournisseur/demandes/${rfq.request_id}`
  const project = rfq.purchase_requests.projects
  await pageCheck('طلب سعر: المزوّد المستشار يراه — بلا اسم المشروع ولا مرجعه', path, 'fournisseur', (o, h) => o === 'ok' && !h.includes(project.ref) && !h.includes(project.name))
  await pageCheck('طلب سعر: مزوّد لم يُستشَر لا يراه (غير موجود عنده)', path, 'fournisseur2', (o) => o === '404')
  await pageCheck('طلب سعر: الموظّف لا يدخل فضاء المزوّد', path, 'achats', (o) => o === 'forbidden')
  await pageCheck('طلب سعر: المواطن لا يدخله', path, 'citoyen', (o) => o === 'forbidden')
  await pageCheck('مطلب الشراء في الإدارة: المزوّد لا يدخله ولو استُشير فيه', `/ar/admin/achats/${rfq.request_id}`, 'fournisseur', (o) => o === 'forbidden')
} else console.log('— لا طلب سعر لمزوّد التجربة: فحصه لم يُجرَ')

const { data: supplierOrder } = supplierA ? await admin.from('purchase_orders').select('id').eq('supplier_id', supplierA.id).neq('status', 'draft').limit(1).maybeSingle() : { data: null }
if (supplierOrder) {
  const path = `/ar/fournisseur/commandes/${supplierOrder.id}`
  await pageCheck('طلبية: مزوّدها يتابعها — بلا فواتير ولا دفوعات', path, 'fournisseur', (o, h) => o === 'ok' && !h.includes('name="supplier_invoice_no"') && !h.includes('name="paid_on"'))
  await pageCheck('طلبية: مزوّد آخر لا يراها (غير موجودة عنده)', path, 'fournisseur2', (o) => o === '404')
} else console.log('— لا طلبية مرسَلة لمزوّد التجربة: فحصها لم يُجرَ')

await pageCheck('مكتبة البنود: المسؤول التقني يكتب الأسعار', '/ar/admin/postes', 'technique', (o, h) => o === 'ok' && h.includes('name="rate_'))
await pageCheck('مكتبة البنود: المهندس يراها ولا يبدّلها', '/ar/admin/postes', 'ingenieur', (o, h) => o === 'ok' && !h.includes('name="rate_') && !h.includes('name="name_fr"'))
await pageCheck('العروض السكنية: العون التجاري يضيف عرضاً', '/ar/admin/offres', 'commercial', (o, h) => o === 'ok' && h.includes('name="title_ar"'))
await pageCheck('العروض السكنية: المسؤول التقني يراها ولا يضيف', '/ar/admin/offres', 'technique', (o, h) => o === 'ok' && !h.includes('name="title_ar"'))

// ── نماذج المساكن: المنشور للجميع، وإدارته بصلاحيتها ──
const { data: liveModel } = await admin.from('house_models').select('id, slug, house_model_images(id)').eq('status', 'published').limit(1).maybeSingle()
if (liveModel) {
  await pageCheck('نموذج مسكن منشور: يراه الزائر بلا حساب، مع التنبيه أنّه توضيحي', `/ar/modeles/${liveModel.slug}`, 'anonyme', (o, h) => o === 'ok' && h.includes('الذكاء الاصطناعي') && h.includes('/citoyen/entrer'))
  await pageCheck('نموذج مسكن: المواطن يودع به مطلباً', `/ar/modeles/${liveModel.slug}`, 'citoyen', (o, h) => o === 'ok' && h.includes(`/citoyen/demandes/nouvelle?modele=${liveModel.id}`))
  await pageCheck('إيداع مطلب على نموذج: النموذج مرفق بالمطلب', `/ar/citoyen/demandes/nouvelle?modele=${liveModel.id}`, 'citoyen', (o, h) => o === 'ok' && h.includes('name="model_id"'))
  if (liveModel.house_model_images[0]) await expectStatus('صورة نموذج منشور: يراها الزائر بلا جلسة', `/api/files/model/${liveModel.house_model_images[0].id}`, 'anonyme', 200)
  await pageCheck('نماذج المساكن: العون التجاري يعدّل ويرفع صوراً', `/ar/admin/modeles/${liveModel.id}`, 'commercial', (o, h) => o === 'ok' && h.includes('name="title_ar"') && h.includes('type="file"'))
  await pageCheck('نماذج المساكن: المسؤول التقني يراها ولا يرفع ولا ينشر', `/ar/admin/modeles/${liveModel.id}`, 'technique', (o, h) => o === 'ok' && !h.includes('type="file"') && !h.includes('name="to"'))
  await pageCheck('نماذج المساكن في الإدارة: المزوّد لا يدخلها', `/ar/admin/modeles/${liveModel.id}`, 'fournisseur', (o) => o === 'forbidden')
} else console.log('— لا نموذج منشور: فحوص النماذج لم تُجرَ (شغّل seed:models)')
await pageCheck('نموذج برمز غير موجود', '/ar/modeles/pas-un-modele', 'anonyme', (o) => o === '404')
const { data: hiddenModel } = await admin.from('house_models').select('id, slug, house_model_images(id)').neq('status', 'published').limit(1).maybeSingle()
if (hiddenModel) {
  await pageCheck('نموذج غير منشور: الزائر لا يراه', `/ar/modeles/${hiddenModel.slug}`, 'anonyme', (o) => o === '404')
  if (hiddenModel.house_model_images[0]) await expectStatus('صورة نموذج غير منشور: الزائر لا يراها', `/api/files/model/${hiddenModel.house_model_images[0].id}`, 'anonyme', 404)
}

const { data: publishedOffer } = await admin.from('housing_offers').select('id').eq('status', 'published').not('photo_path', 'is', null).limit(1).maybeSingle()
const { data: hiddenOffer } = await admin.from('housing_offers').select('id').neq('status', 'published').not('photo_path', 'is', null).limit(1).maybeSingle()
if (publishedOffer) await expectStatus('صورة عرض منشور: يراها الزائر بلا جلسة', `/api/files/offer/${publishedOffer.id}`, 'anonyme', 200)
if (hiddenOffer) {
  await expectStatus('صورة عرض غير منشور: الزائر لا يراها', `/api/files/offer/${hiddenOffer.id}`, 'anonyme', 404)
  await expectStatus('صورة عرض غير منشور: المزوّد لا يراها', `/api/files/offer/${hiddenOffer.id}`, 'fournisseur', 404)
  await expectStatus('صورة عرض غير منشور: من يدير العروض يراها', `/api/files/offer/${hiddenOffer.id}`, 'commercial', 200)
} else console.log('— لا عرض غير منشور له صورة: فحصه لم يُجرَ')

await expectStatus('ملفّ برقم غير موجود', '/api/files/photo/999999', 'direction', 404)
await expectStatus('نوع ملفّ غير معروف', '/api/files/autre/1', 'direction', 404)

console.log(failures ? `\n${failures} خلل في الفصل بين الفضاءات.` : '\nالفصل بين الفضاءات سليم.')
process.exit(failures ? 1 : 0)
