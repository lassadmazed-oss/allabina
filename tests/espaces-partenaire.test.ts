import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parentOf } from '@/lib/back'
import { ARTICLE_STATUSES } from '@/lib/choices'
import {
  DOOR_KEYS,
  ITEM_STATES,
  LEAD_STATES,
  PAGE_STEPS,
  REFERRAL_COOKIE,
  REFERRAL_DAYS,
  REQUEST_TAB_PATH,
  afterPageHref,
  cleanDays,
  completionOf,
  countsInQuota,
  hintOf,
  isLeadState,
  isPageStep,
  isPriceRequest,
  isReferralCode,
  itemNextState,
  leadNeedsReply,
  nextAfterStep,
  partnerDoors,
  quotaBadge,
  referralPath,
  replyTotal,
  requestTabKeys,
  rfqRowState,
  stayHere,
  stayOrGo,
  stepHref,
  stepsDone,
  whatsappShare,
  whatsappTo,
  type CompletionInput,
  type DoorCounters,
} from '@/lib/esp-partenaire'
import { ar } from '@/lib/i18n/ar'
import { ep, espPartenaire, withEspMessages } from '@/lib/i18n/esp-partenaire'
import { fr } from '@/lib/i18n/fr'

/**
 * فضاء الشريك والمعماري كيما «استوديو التصميم» (صاحب المشروع، 07/12/2026، P1–P5 في public/pitch/design-proposal.html):
 * «اعملهم بالضبط … موش التصميم، التنظيم والخدمات وكيفاش تخدم».
 *
 * خمسة أبواب بعلاماتها · لوحة انطلاق بالنسبة والخطوة الجاية · الصفحة في ثلاث خطوات بـ«احفظ وتعدّى» · القطعة في
 * 30 ثانية (انشر ولّا مسودّة، وتعديل فوري) · طلبات الحرفاء بالسوم والأجل · الباك والفواتير والإحالة برابط شخصي.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const BASE = '/ar/fournisseur'
const PORTAL = 'app/[locale]/fournisseur/(portal)'
const SQL = read('supabase/migrations/20270402090000_espace_partenaire.sql')
const ACTIONS = read('lib/actions/esp-partenaire.ts')
const bodyOf = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = source.indexOf('\nexport async function', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}
const tsx = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tsx(`${dir}/${e.name}`) : e.name.endsWith('.tsx') ? [`${dir}/${e.name}`] : []))

const counters: DoorCounters = { completion: 75, items: { count: 3, max: 120 }, requests: 2 }
const doors = (space: 'supplier' | 'architect' | 'bank', trade: string | null, c: DoorCounters = counters, locale: 'ar' | 'fr' = 'ar') => partnerDoors(`/${locale}/fournisseur`, space, trade, c, ep(locale))

describe('الأبواب الخمسة بعلاماتها', () => {
  it('المزوّد: خمسة أبواب بالضبط، بأسمائها وبالترتيب', () => {
    const items = doors('supplier', 'fournisseur')
    expect(DOOR_KEYS).toEqual(['dash', 'page', 'items', 'requests', 'pack'])
    expect(items.map((x) => x.label)).toEqual(['لوحة الانطلاق', 'صفحتي وواجهتي', 'قطعي ونماذجي', 'طلبات الحرفاء', 'الباك والفواتير'])
    expect(items.map((x) => x.href)).toEqual([BASE, `${BASE}/vitrine`, `${BASE}/articles`, `${BASE}/demandes`, `${BASE}/abonnement`])
    expect(doors('supplier', 'fournisseur', counters, 'fr').map((x) => x.label)).toEqual(Object.values(espPartenaire.fr.doors).slice(1))
  })

  it('العلامات: % · x/y · الجديدة — والباب بلا جديد بلا علامة', () => {
    const items = doors('supplier', 'fournisseur')
    expect(items.map((x) => x.badge)).toEqual([undefined, '75%', '3/120', 2, undefined])
    const calm = doors('supplier', 'fournisseur', { completion: 100, items: { count: 7, max: null }, requests: 0 })
    expect(calm[1].badge).toBe('100%')
    expect(calm[2].badge).toBe('7')
    expect(calm[3].badge).toBeUndefined()
    expect(quotaBadge(14, 60)).toBe('14/60')
    expect(quotaBadge(14, null)).toBe('14')
  })

  it('المعماري يقسم نفس الفضاء: نماذجو (ولّا ملفّ أعمالو) والاتّصالات، والبنك بلا قطع', () => {
    const architect = doors('architect', 'architecte')
    expect(architect).toHaveLength(5)
    expect(architect[2].href).toBe(`${BASE}/modeles`)
    expect(architect[2].short).toBe(ep('ar').short.itemsArchitect)
    expect(architect[3].href).toBe(`${BASE}/contacts`)
    expect(doors('architect', 'architecteinterieur')[2].href).toBe(`${BASE}/portfolio`)
    const bank = doors('bank', 'banque')
    expect(bank.map((x) => x.label)).toEqual(['لوحة الانطلاق', 'صفحتي وواجهتي', 'طلبات الحرفاء', 'الباك والفواتير'])
    expect(bank.map((x) => x.href)).not.toContain(`${BASE}/articles`)
  })

  it('الصفحات القديمة تقعد تحت بابها (الباب يتعلّم عليها)', () => {
    const [, page, items, requests, pack] = doors('supplier', 'fournisseur')
    expect(page.also).toEqual([`${BASE}/entreprise`])
    expect(items.also).toEqual([`${BASE}/produits`, `${BASE}/projets`])
    expect(requests.also).toEqual(expect.arrayContaining([`${BASE}/demandes`, `${BASE}/commandes`, `${BASE}/contacts`, `${BASE}/missions`]))
    expect(pack.also).toEqual([`${BASE}/parrainage`])
    for (const x of [page, items, requests, pack].flatMap((d) => [d.href, ...(d.also ?? [])])) {
      expect(existsSync(`${PORTAL}${x.slice(BASE.length)}/page.tsx`), x).toBe(true)
    }
  })

  it('الفضاء يرسم الأبواب من نفس الحساب اللي تقراه الشاشات', () => {
    // merge with V4 (08/12/2026): the frame is V4's (three doors + «more»), drawn from V4's partner state; the live
    // screens kept under it (lieu, photos, packs, the detailed item, one request) read the live one below
    const layout = read(`${PORTAL}/layout.tsx`)
    expect(layout).toContain('getPartnerState(session.supplierId, session.supplierStatus),')
    expect(layout).toContain("also: [`${base}/contacts`, `${base}/demandes`, `${base}/commandes`, `${base}/missions`, `${base}/clients`],")
    for (const screen of ['vitrine/lieu', 'vitrine/photos', 'abonnement', 'articles/nouvelle', 'contacts/[id]']) {
      expect(read(`${PORTAL}/${screen}/page.tsx`), screen).toContain("from '@/lib/esp-partenaire-queries'")
    }
    const queries = read('lib/esp-partenaire-queries.ts')
    expect(queries).toContain('export const getPartnerState = cache(')
    expect(queries).toContain('requests: st.newRequests,')
  })
})

describe('P1 لوحة الانطلاق: النسبة والخطوة الجاية', () => {
  const full: CompletionInput = {
    space: 'supplier',
    trade: 'fournisseur',
    name: true,
    governorate: true,
    phone: true,
    logo: true,
    tagline: 'مواد بناء بالجملة',
    presentation: null,
    hours: 'من 8 إلى 17',
    address: 'طريق قابس',
    pin: false,
    photos: 2,
    items: 3,
    itemsAllowed: 120,
    visible: true,
  }

  it('الكلّ كامل = 100 %، بلا خطوة جاية', () => {
    const c = completionOf(full, BASE)
    expect(c.pct).toBe(100)
    expect(c.next).toBeNull()
    expect(c.steps.map((s) => s.key)).toEqual(['name', 'logo', 'pitch', 'hours', 'place', 'photos', 'items', 'pack'])
  })

  it('بلا شعار: الخطوة الجاية الشعار في الخطوة 1، والتلميح من القاموس', () => {
    const c = completionOf({ ...full, logo: false }, BASE)
    expect(c.pct).toBe(88)
    expect(c.next).toMatchObject({ key: 'logo', href: `${BASE}/vitrine` })
    expect(hintOf(c.next!, full, ep('ar').dash.hints)).toBe(ep('ar').dash.hints.logo)
  })

  it('القطع: الهدف ثلاثة (ولّا حدّ الباك كان أصغر)، والتلميح يقول قدّاش باقي', () => {
    const c = completionOf({ ...full, items: 1 }, BASE)
    expect(c.next).toMatchObject({ key: 'items', href: `${BASE}/articles`, need: 2 })
    expect(hintOf(c.next!, { ...full, items: 1 }, ep('ar').dash.hints)).toBe('زيد 2 قطعة بالصورة والسوم باش يكمل كاتالوجك.')
    expect(completionOf({ ...full, items: 1, itemsAllowed: 1 }, BASE).next).toBeNull()
    expect(hintOf({ key: 'items', done: false, href: '', need: 3 }, { ...full, items: 0 }, ep('ar').dash.hints)).toBe(ep('ar').dash.hints.itemsFirst)
  })

  it('المعماري: نموذج واحد يكفي؛ الداخلي ملفّ أعمالو؛ البنك بلا قطع', () => {
    const arch = completionOf({ ...full, space: 'architect', trade: 'architecte', items: 0 }, BASE)
    expect(arch.next).toMatchObject({ key: 'items', href: `${BASE}/modeles`, need: 1 })
    expect(completionOf({ ...full, space: 'architect', trade: 'architecteinterieur', items: 0 }, BASE).next?.href).toBe(`${BASE}/portfolio`)
    const bank = completionOf({ ...full, space: 'bank', trade: 'banque', items: 0 }, BASE)
    expect(bank.steps.map((s) => s.key)).not.toContain('items')
    expect(bank.pct).toBe(100)
  })

  it('الشاشة: الترحيب بالنسبة، الزرّ الذهبي «+ زيد…»، أربع بطاقات، والرابط العمومي للواتساب', () => {
    // merge with V4 (08/12/2026): the home is V4's (PartnerHome: one band, one hero, «more»); the public page's
    // WhatsApp share is carried into its «more» rows, the news stay
    const page = read(`${PORTAL}/page.tsx`)
    for (const needle of ['<PartnerHome', 'whatsappShare(', "id: 'more-share'", 'getMyNotifications(']) expect(page, needle).toContain(needle)
  })
})

describe('P2 «صفحتي وواجهتي» في ثلاث خطوات', () => {
  it('ثلاث شاشات بالترتيب، وكلّ خطوة تكمل بمعطياتها', () => {
    expect(PAGE_STEPS.map((s) => s.path)).toEqual(['/vitrine', '/vitrine/lieu', '/vitrine/photos'])
    for (const s of PAGE_STEPS) expect(existsSync(`${PORTAL}${s.path}/page.tsx`), s.path).toBe(true)
    expect(stepHref(BASE, 2)).toBe(`${BASE}/vitrine/lieu`)
    expect([1, 2, 3, 0, '1'].map(isPageStep)).toEqual([true, true, true, false, false])
    const c = completionOf(
      { space: 'supplier', trade: 'fournisseur', name: true, governorate: true, phone: true, logo: false, tagline: null, presentation: null, hours: 'x x', address: null, pin: true, photos: 0, items: 0, itemsAllowed: 10, visible: false },
      BASE,
    )
    expect(stepsDone(c)).toEqual({ 1: false, 2: true, 3: false })
  })

  it('«احفظ وتعدّى»: للخطوة الناقصة الجاية، وكي تكمل الكلّ مباشرة للقطع (ولّا النماذج، ملفّ الأعمال، الباك)', () => {
    expect(nextAfterStep(1, { 1: true, 2: false, 3: false }, BASE, 'supplier', 'fournisseur')).toEqual({ href: `${BASE}/vitrine/lieu`, step: 2 })
    expect(nextAfterStep(1, { 1: true, 2: true, 3: false }, BASE, 'supplier', 'fournisseur')).toEqual({ href: `${BASE}/vitrine/photos`, step: 3 })
    expect(nextAfterStep(2, { 1: false, 2: true, 3: true }, BASE, 'supplier', 'fournisseur')).toEqual({ href: `${BASE}/articles`, step: null })
    expect(nextAfterStep(3, { 1: true, 2: true, 3: true }, BASE, 'architect', 'architecte').href).toBe(`${BASE}/modeles`)
    expect(afterPageHref(BASE, 'architect', 'architecteinterieur')).toBe(`${BASE}/portfolio`)
    expect(afterPageHref(BASE, 'bank', 'banque')).toBe(`${BASE}/abonnement`)
  })

  it('الحفظ يكتب الخانات اللي جات برك، ويمشي للخطوة الجاية بالنتيجة فوق', () => {
    const save = bodyOf(ACTIONS, 'savePageStepAction')
    expect(save.indexOf('await requireSupplier(locale)')).toBeLessThan(save.indexOf('.update('))
    expect(save).toContain("if (form.has('missions') && (trade === 'architecte' || trade === 'architecteinterieur')) {")
    expect(save).toContain("if (pin === 'invalid') redirect(withFlash(page, 'err', 'pin_invalid'))")
    expect(save).toContain("redirect(withFlash(next.href, 'ok', 'saved'))")
  })

  it('الزرّ الذهبي اللاصق في كلّ خطوة، و«شوف صفحتي كما يراها الحريف» في تبويب جديد بـrel="opener"', () => {
    // merge with V4 (08/12/2026): step 1 (/vitrine) is V4's «My page» (edits in sheets); steps 2 and 3 keep the bar
    for (const step of ['vitrine/lieu', 'vitrine/photos']) expect(read(`${PORTAL}/${step}/page.tsx`), step).toContain('<StickySave')
    expect(read('components/partenaire/StepHead.tsx')).toContain('target="_blank" rel="opener"')
  })
})

describe('P3 القطع: 30 ثانية، انشر ولّا مسودّة، تعديل فوري', () => {
  it('الحالات: مسودّة زايدة في القاعدة وفي الشفرة', () => {
    expect([...ITEM_STATES]).toEqual([...ARTICLE_STATUSES])
    expect(SQL).toContain("check (status in ('draft', 'pending', 'published', 'refused', 'archived'))")
  })

  it('«انشر» يبعثها للفريق؛ «رجّعها مسودّة» يسحبها؛ المنشورة ما تتنشرش مرّتين', () => {
    expect(itemNextState('draft', 'publish')).toBe('pending')
    expect(itemNextState('refused', 'publish')).toBe('pending')
    expect(itemNextState('published', 'publish')).toBeNull()
    expect(itemNextState('pending', 'draft')).toBe('draft')
    expect(itemNextState('published', 'draft')).toBe('draft')
    expect(itemNextState('archived', 'draft')).toBeNull()
    expect(itemNextState('draft', 'draft')).toBeNull()
  })

  it('المسودّة تاخذ بلاصة في حدّ الباك، المسحوبة لا', () => {
    expect(countsInQuota('draft')).toBe(true)
    expect(countsInQuota('archived')).toBe(false)
    expect(ACTIONS).toContain(".neq('status', 'archived'),")
    expect(ACTIONS).toContain("redirect(at(withFlash(page, 'err', 'article_limit')))")
  })

  it('القطعة السريعة: اسم، صنف (= الوحدة)، سوم، وتصويرة اختيارية — الجلسة في راس كلّ أكسيون', () => {
    for (const name of ['quickItemAction', 'quickDraftItemAction', 'publishItemAction', 'draftItemAction', 'itemPriceAction', 'quickModelAction']) {
      expect(bodyOf(ACTIONS, name), name).toContain(name === 'quickModelAction' ? 'await requireSupplier(locale)' : 'await requireSupplier(locale, { house: true })')
    }
    expect(bodyOf(ACTIONS, 'quickItemAction')).toContain("addItem(form, 'pending',")
    expect(bodyOf(ACTIONS, 'quickDraftItemAction')).toContain("addItem(form, 'draft',")
    const page = read(`${PORTAL}/articles/page.tsx`)
    for (const id of ['id="q-name"', 'id="q-category"', 'id="q-price"', 'id="q-publish"', 'id="q-draft"', 'id="my-articles"']) expect(page, id).toContain(id)
    expect(page).toContain('data-do="item_draft" formAction={quickDraftItemAction}')
  })

  it('السوم الجديد على قطعة منشورة يرجع للفريق؛ المسودّة تقعد مسودّة (ونفس القاعدة في التفاصيل)', () => {
    const price = bodyOf(ACTIONS, 'itemPriceAction')
    expect(price).toContain("mine.status === 'draft' ? 'draft' : 'pending'")
    expect(read('lib/actions/articles.ts')).toContain("const review = mine.status === 'draft' ? { status: 'draft' } : { status: 'pending', refuse_reason: null, decided_by: null, decided_at: null }")
  })

  it('نموذج دار في دقيقة: يتسجّل مسودّة ويمشي لصفحتو (التصاور والمخطّطات)', () => {
    const model = bodyOf(ACTIONS, 'quickModelAction')
    expect(model).toContain("status: 'draft'")
    expect(model).toContain("'ok', 'design_created'")
    expect(read(`${PORTAL}/modeles/page.tsx`)).toContain('action={quickModelAction}')
  })
})

describe('P4 طلبات الحرفاء: السوم والأجل في المنصّة', () => {
  it('الحالات الأربعة في القاعدة وفي الشفرة، والردّ ما يكونش بلا سوم', () => {
    expect([...LEAD_STATES]).toEqual(['new', 'seen', 'answered', 'declined'])
    expect(SQL).toContain("check (status in ('new', 'seen', 'answered', 'declined'))")
    expect(SQL).toContain("check (status <> 'answered' or (reply_price is not null and replied_at is not null))")
    expect(isLeadState('answered')).toBe(true)
    expect(isLeadState('open')).toBe(false)
    expect([leadNeedsReply('new'), leadNeedsReply('seen'), leadNeedsReply('answered'), leadNeedsReply('declined')]).toEqual([true, true, false, false])
    expect(isPriceRequest({ article_id: 'x' })).toBe(true)
    expect(isPriceRequest({ article_id: null })).toBe(false)
  })

  it('طلب الفريق كيما يشوفو المزوّد', () => {
    expect(rfqRowState(true, null, null)).toBe('new')
    expect(rfqRowState(true, { status: 'submitted' }, null)).toBe('quoted')
    expect(rfqRowState(false, { status: 'accepted' }, null)).toBe('accepted')
    expect(rfqRowState(false, { status: 'declined' }, null)).toBe('lost')
    expect(rfqRowState(true, null, 'declined')).toBe('declined')
    expect(rfqRowState(false, null, null)).toBe('closed')
  })

  it('المجموع = الكمّية × السوم بالملّيم، والأجل بين 0 و365 يوم', () => {
    expect(replyTotal(12.5, 11.5)).toBe(143.75)
    expect(replyTotal(3, 0.3333)).toBe(1)
    expect(replyTotal(null, 10)).toBeNull()
    expect(cleanDays('')).toBeNull()
    expect(cleanDays('3')).toBe(3)
    expect(cleanDays('366')).toBe('bad')
    expect(cleanDays('2.5')).toBe('bad')
  })

  it('واتساب: رقم الحريف التونسي بالنصّ، ولّا مشاركة بلا رقم', () => {
    expect(whatsappTo('29 000 099', 'سلام')).toBe(`https://wa.me/21629000099?text=${encodeURIComponent('سلام')}`)
    expect(whatsappTo('+216 29000099', '')).toBe('https://wa.me/21629000099?text=')
    expect(whatsappShare('x y')).toBe('https://wa.me/?text=x%20y')
  })

  it('التبويبات حسب المهنة، وكلّ تبويب عندو صفحتو', () => {
    expect(requestTabKeys('supplier')).toEqual(['prices', 'orders', 'contacts'])
    expect(requestTabKeys('architect')).toEqual(['contacts', 'missions'])
    expect(requestTabKeys('bank')).toEqual(['contacts'])
    for (const path of Object.values(REQUEST_TAB_PATH)) expect(existsSync(`${PORTAL}${path}/page.tsx`), path).toBe(true)
    // المعماري والبنك ما عندهمش «طلبات الأسعار»: الصفحة تحوّلهم للاتّصالات
    expect(read(`${PORTAL}/demandes/page.tsx`)).toContain('redirect(`${portal}/contacts`)')
  })

  it('الردّ: طلب الشركة هي برك، سوم وأجل صحاح، والنتيجة فوق في شاشة الطلب — والمنصّة ما تبعث حتّى رسالة', () => {
    const reply = bodyOf(ACTIONS, 'replyLeadAction')
    expect(reply).toContain(".eq('id', id).eq('supplier_id', session.supplierId)")
    expect(reply).toContain("redirect(withFlash(page, 'err', 'amount_invalid'))")
    expect(reply).toContain("redirect(withFlash(page, 'err', 'days_invalid'))")
    expect(reply).toContain("redirect(`${withFlash(page, 'ok', 'lead_replied')}#reply`)")
    expect(bodyOf(ACTIONS, 'declineLeadAction')).toContain(".update({ status: 'declined' }).eq('id', id).eq('supplier_id', session.supplierId)")
    expect(ACTIONS).not.toMatch(/sendEmail|queue_email|sendSms|winsms/i)
    const page = read(`${PORTAL}/contacts/[id]/page.tsx`)
    expect(page).toContain('getMyLead(session.supplierId, id)')
    for (const id of ['id="reply"', 'id="reply-whatsapp"', 'id="reply-email"', 'id="q-price"', 'id="r-days"', 'id="reply-send"', 'id="reply-decline"']) expect(page, id).toContain(id)
    // سهم الرجوع لباب «طلبات الحرفاء»
    expect(parentOf('/ar/fournisseur/contacts/27753a2b-7dce-4862-bdfa-d3905e76bfac')).toBe('/ar/fournisseur/demandes')
  })

  it('الحريف يكتب الكمّية في طلب السعر (اختيارية)، وتتسجّل في القاعدة بحدودها', () => {
    expect(SQL).toContain('add column if not exists quantity numeric(14, 3)')
    expect(SQL).toContain('check (quantity is null or (quantity > 0 and quantity <= 100000))')
    expect(read('app/[locale]/choix/[ref]/devis/quote-view.tsx')).toContain('id="quote-quantity"')
    expect(read('lib/actions/quotes.ts')).toContain('quantity_invalid')
  })
})

describe('P5 الباك والفواتير، والإحالة برابط شخصي', () => {
  it('الباك النشط في الراس، الترقية في شاشتها، والفواتير بالخصم من المورد', () => {
    const page = read(`${PORTAL}/abonnement/page.tsx`)
    for (const id of ['id="pack-active"', 'id="pack-upgrade"', 'id="parrainage"', 'id="referred"']) expect(page, id).toContain(id)
    // اللي عندو الباك الأعلى ما يتقالّوش «ترقية للباك المميّز» (07/12/2026)
    expect(page).toContain('canUpgrade ? e.upgrade : e.change')
    const packs = read(`${PORTAL}/abonnement/packs/page.tsx`)
    expect(packs).toContain('action={requestPackAction}')
    expect(packs).toContain('id="packs"')
    expect(parentOf('/ar/fournisseur/abonnement/packs')).toBe('/ar/fournisseur/abonnement')
  })

  it('الرمز: ثمانية حروف عشوائية في القاعدة، والرابط /pro/parrain/{رمز}', () => {
    expect(SQL).toContain("add column if not exists referral_code text default lower(substr(md5(gen_random_uuid()::text), 1, 8))")
    expect(SQL).toContain('check (referred_by is null or referred_by <> id)')
    expect(isReferralCode('29f25700')).toBe(true)
    expect(isReferralCode('FRN-0001')).toBe(false)
    expect(isReferralCode('ab')).toBe(false)
    expect(isReferralCode(null)).toBe(false)
    expect(referralPath('fr', '29f25700')).toBe('/fr/pro/parrain/29f25700')
  })

  it('الرابط يحطّ كوكي httpOnly (60 يوم) لشريك مفعّل برك، والتسجيل يتبنّاه مرّة وحدة', () => {
    expect(REFERRAL_COOKIE).toBe('labina_parrain')
    expect(REFERRAL_DAYS).toBe(60)
    const route = read('app/[locale]/pro/parrain/[code]/route.ts')
    expect(route).toContain(".eq('referral_code', code).eq('status', 'active')")
    expect(route).toContain('httpOnly: true')
    expect(route).toContain('maxAge: REFERRAL_DAYS * 86_400')
    const adopt = read('lib/esp-partenaire-referral.ts')
    expect(adopt).toContain('jar.delete(REFERRAL_COOKIE)')
    expect(adopt).toContain("if (!by || by.id === supplierId) return")
    expect(adopt).toContain(".is('referred_by', null)")
    for (const file of ['lib/actions/auth.ts', 'lib/actions/company-link.ts']) expect(read(file), file).toContain('await adoptReferral(supplier.id as string)')
  })
})

describe('الفعل يقعد ولّا يمشي لشاشتو', () => {
  it('الغلطة تقعد في الشاشة؛ النجاح يمشي لشاشة جديدة في الفضاء؛ برّا الفضاء يتعدّى', () => {
    expect(stayOrGo('/ar/fournisseur/vitrine/lieu?err=pin_invalid', 'ar')).toBe('stay')
    expect(stayOrGo('/ar/fournisseur/vitrine/lieu?ok=saved', 'ar')).toBe('go')
    expect(stayOrGo('/ar/fournisseur/articles?ok=article_draft#list', 'ar')).toBe('go')
    // «صفحتي للعموم» القديمة: الشعار والتصاور والفروع ترجّع لـ/vitrine وتقعد
    expect(stayOrGo('/ar/fournisseur/vitrine?ok=logo_saved#logo', 'ar')).toBe('stay')
    expect(stayOrGo('/ar/connexion?next=x', 'ar')).toBe('leave')
    expect(stayOrGo('/fr/fournisseur?err=generic', 'fr')).toBe('stay')
    expect(stayOrGo('/ar/fournisseurs?ok=x', 'ar')).toBe('leave')
    expect(stayHere({ path: '/ar/fournisseur/contacts/x', kind: 'ok' }, 'ar')).toBe(false)
  })

  it('StayForm يمشي للشاشة الجديدة بعد ما يفرّغ النموذج', () => {
    const live = read('components/PartnerPageLive.tsx')
    expect(live).toContain('if (result.go) {')
    expect(live).toContain('router.push(result.go)')
    expect(read('lib/partner-page.ts')).toContain('go?: string')
    expect(bodyOf(ACTIONS, 'stayEspaceAction')).toContain("if (next === 'go') return { tone: 'ok', text: '', go: target }")
  })

  it('كلّ StayForm في شاشات الفضاء اسمو (ولّا data-do) في الجدول', () => {
    const table = ACTIONS.slice(ACTIONS.indexOf('const STAY:'), ACTIONS.indexOf('export async function stayEspaceAction('))
    const names = new Set<string>()
    for (const file of tsx(PORTAL)) {
      const src = read(file)
      if (!src.includes('stay={stayEspaceAction}')) continue
      for (const m of src.matchAll(/<StayForm (?:id=[^ ]+ )?name="(\w+)"/g)) names.add(m[1])
      for (const m of src.matchAll(/data-do="(\w+)"/g)) names.add(m[1])
    }
    // merge with V4 (08/12/2026): /vitrine and /articles are V4 screens with plain forms, so fewer names
    expect(names.size).toBeGreaterThan(10)
    for (const name of names) expect(table, name).toMatch(new RegExp(`\\n  ${name}: \\w+Action,`))
  })
})

describe('القواعد المشتركة', () => {
  it('الترحيل: إضافة برك ويتعاود بلا ضرر — ولا نوع إشعار جديد', () => {
    expect(SQL).not.toMatch(/drop table|drop column|truncate|delete from/i)
    expect(SQL.match(/add constraint/g)?.length).toBe(SQL.match(/drop constraint if exists/g)?.length)
    expect(SQL).toContain('create unique index if not exists suppliers_referral_code_idx')
    expect(SQL).not.toContain('notifications_kind_check')
  })

  it('النصوص في ملفّها: نفس المفاتيح بالزوز، ولا نصّ فارغ', () => {
    const keys = (o: unknown, at = ''): string[] =>
      o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => keys(v, `${at}.${k}`)) : [at]
    expect(keys(espPartenaire.fr)).toEqual(keys(espPartenaire.ar))
    const empty = (o: unknown, at = ''): string[] =>
      typeof o === 'string' ? (o.trim() ? [] : [at]) : o && typeof o === 'object' ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => empty(v, `${at}.${k}`)) : []
    expect(empty(espPartenaire.ar)).toEqual([])
    expect(empty(espPartenaire.fr)).toEqual([])
  })

  it('كلّ رسالة يرجّعها الفعل عندها نصّ بالزوز لغات', () => {
    const errs = new Set([...ACTIONS.matchAll(/'err', '([a-z_]+)'/g)].map((m) => m[1]))
    for (const code of errs) {
      expect((ar.err as Record<string, string>)[code], code).toBeTruthy()
      expect((fr.err as Record<string, string>)[code], code).toBeTruthy()
    }
    const oks = ['article_draft', 'article_sent', 'price_changed', 'lead_replied', 'lead_declined', 'saved', 'design_created']
    for (const locale of ['ar', 'fr'] as const) {
      const msg = withEspMessages(locale === 'ar' ? ar : fr, locale).msg as Record<string, string>
      for (const code of oks) expect(msg[code], `${locale} ${code}`).toBeTruthy()
    }
  })

  it('الشاشات: لا loading.tsx، لا زرّ «رجوع» ثاني، الأرقام بالكلمات، والتصاور بـfileImage', () => {
    const files = tsx(PORTAL)
    expect(readdirSync(PORTAL, { recursive: true }).map(String).filter((f) => f.endsWith('loading.tsx'))).toEqual([])
    const mine = ['page.tsx', 'vitrine/page.tsx', 'vitrine/lieu/page.tsx', 'vitrine/photos/page.tsx', 'articles/page.tsx', 'modeles/page.tsx', 'demandes/page.tsx', 'contacts/[id]/page.tsx', 'abonnement/page.tsx', 'abonnement/packs/page.tsx'].map((f) => `${PORTAL}/${f}`)
    for (const file of mine) {
      expect(files, file).toContain(file)
      const src = read(file)
      expect(src, file).not.toMatch(/common\.back\b|>\s*رجوع\s*</)
      // the invoice rows on a phone (manager 09/12/2026, the owner): the figure only, its words are on the invoice itself
      const bare = file.endsWith('/abonnement/page.tsx') ? 1 : 0
      expect(src.split('formatMoney(').length - bare, file).toBeLessThanOrEqual(src.split('<AmountWords ').length)
      expect(src, file).not.toMatch(/<img src=/)
      expect(src, file).not.toMatch(/تشطيب كامل/)
    }
  })
})
