'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireSupplier } from '@/lib/auth'
import { articleAllowance } from '@/lib/choices'
import { normalizePhone } from '@/lib/citizens'
import { emailPackRequested } from '@/lib/emails'
import { parseDecimal } from '@/lib/format'
import { opt, str, withFlash } from '@/lib/form'
import {
  addPartnerBranchAction,
  removePartnerBranchAction,
  removePartnerLogoAction,
  removePartnerPhotoAction,
  saveBannerSloganAction,
  savePartnerProfileAction,
  uploadPartnerLogoAction,
  uploadPartnerPhotoAction,
} from '@/lib/actions/partners'
import { getDict, toLocale } from '@/lib/i18n'
import { flashOf, isPaymentPref, redirectTargetOf, stayResultOf, type StayResult } from '@/lib/partner-page'
import { TAGLINE_MAX, cleanLine, cleanTags } from '@/lib/partner-profile'
import { getPackSettings, getRunningPack, getSubscriptions } from '@/lib/partner-queries'
import { TRIAL_PACKS, isPeriod, isTrade, trialPackFor, packFits, packPeriods, tradeForKind, tradeLocked, trialEligible } from '@/lib/partners'
import { afterAnswer } from '@/lib/after-answer'
import { revalidatePublic } from '@/lib/revalidate'
import { parsePin } from '@/lib/shuraka'
import { sb } from '@/lib/supabase'

/**
 * «صفحتي للعموم» كيما بعثها صاحب المشروع (05/12/2026): شاشة وحدة فيها معطيات الشركة، تصاورها، قطعها،
 * وفي الآخر اختيار الباك.
 *
 * ثلاثة عمليات، ومعرّف الشركة من الجلسة دايماً — لا من النموذج:
 *   · حفظ المعطيات اللي في الشاشة (الاسم، الولاية، التليفون، العنوان، الصنف، السطر، الكلمات، الدبّوس).
 *     تكتب خاناتها هي برك: التعريف الطويل، أوقات العمل والنسخة الفرنسية يقعدو لاستمارتهم
 *     (`savePartnerProfileAction`) وما يتفسّخوش من هنا.
 *   · «أكّد الباك وانشر صفحتي»: نفس الحفظ، ثمّ طلب الباك بطريقة الخلاص المفضّلة. الطلب يمشي لنفس
 *     «طلبات الباكات» عند الإدارة؛ لا خلاص على المنصّة.
 *   · قطعة بسومها في سطر واحد: نفس قواعد `saveArticleAction` (الصنف، السوم، حدّ الباك، مصادقة الفريق).
 */

const NAME_MAX = 120
const ADDRESS_MAX = 200
const PRICE_MAX = 100_000_000

type Me = Awaited<ReturnType<typeof requireSupplier>>

/** يكتب معطيات الشاشة. يرجّع للصفحة بالسبب كي تغلط خانة، قبل أيّ كتابة */
async function writeIdentity(form: FormData, session: Me, page: string): Promise<void> {
  const company = str(form, 'company_name').slice(0, NAME_MAX)
  if (company.length < 2) redirect(withFlash(page, 'err', 'company_required'))
  // التليفون يبان للحرفاء في صفحتو: ثمانية أرقام تونسية، مكتوبة كيما يحبّ
  const phone = normalizePhone(str(form, 'phone'))
  if (!phone) redirect(withFlash(page, 'err', 'phone_invalid'))

  const governorate = str(form, 'governorate_code')
  const [{ data: before }, { data: region }] = await Promise.all([
    sb().from('suppliers').select('company_name, governorate_code, phone, address, trade, status, tagline, tags, lat, lng').eq('id', session.supplierId).maybeSingle(),
    sb().from('governorates').select('code').eq('code', governorate).maybeSingle(),
  ])
  if (!before) redirect(withFlash(page, 'err', 'not_found'))
  if (!region) redirect(withFlash(page, 'err', 'governorate_required'))

  // المهنة يختارها ما دام حسابو في الانتظار برك (lib/partners.ts tradeLocked — السيكيوريتي، 24/11/2026).
  // النموذج بلا خانة النوع ما يمسّهاش: معماري ما يولّيش «مزوّد» بحفظة.
  const asked = tradeLocked(before.status as string) ? (before.trade as string) : tradeForKind(str(form, 'trade'), str(form, 'category'), before.trade as string)
  const trade = form.has('trade') ? asked : (before.trade as string)
  if (!isTrade(trade)) redirect(withFlash(page, 'err', 'trade_required'))

  // «شركاء اللّبنة» (05/12/2026): دبّوس المقرّ — الزوز ولّا لا، وفي تونس
  const pin = form.has('lat') || form.has('lng') ? parsePin(form.get('lat'), form.get('lng')) : undefined
  if (pin === 'invalid') redirect(withFlash(page, 'err', 'pin_invalid'))

  const payload: Record<string, unknown> = {
    company_name: company,
    governorate_code: governorate,
    phone,
    address: opt(form, 'address')?.slice(0, ADDRESS_MAX) ?? null,
    trade,
    tagline: cleanLine(form.get('tagline'), TAGLINE_MAX),
    tags: cleanTags(form.get('tags')),
    ...(pin === undefined ? {} : { lat: pin?.lat ?? null, lng: pin?.lng ?? null }),
  }
  // معطيات الاتّصال تبدّلت ← التثبّت السابق لا يشهد عليها (نفس قاعدة «شركتي»)
  const samePhone = normalizePhone((before.phone as string | null) ?? '') === phone || (before.phone ?? null) === phone
  if (!samePhone || (before.address ?? null) !== (payload.address ?? null)) {
    payload.coordinates_verified_at = null
    payload.coordinates_verified_by = null
  }

  const { error } = await sb().from('suppliers').update(payload).eq('id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(session, 'supplier.self_update', 'supplier', session.supplierId, { before, after: payload })
}

export async function savePartnerPageAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`
  await writeIdentity(form, session, page)
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

export async function publishPartnerPageAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`
  // الرسالة قبل العلامة #: «?err=» بعد «#» لا يصل للخادم
  const at = (url: string) => `${url}#packs`
  await writeIdentity(form, session, page)

  const pack = str(form, 'pack_code')
  const [{ data: row }, { data: me }] = await Promise.all([
    sb().from('packs').select('code, is_free, trades, sells_monthly, sells_annual').eq('code', pack).eq('is_active', true).maybeSingle(),
    sb().from('suppliers').select('trade').eq('id', session.supplierId).maybeSingle(),
  ])
  // المجّاني لا يُطلب: يُعطى بلا طلب متى كان مشغَّلاً
  if (!row || row.is_free) redirect(at(withFlash(page, 'err', 'pack_required')))
  if (!packFits({ trades: (row.trades as string[] | null) ?? null }, (me?.trade as string | undefined) ?? null)) redirect(at(withFlash(page, 'err', 'pack_trade')))
  // «هو يختار»: بالشهر ولّا بالعام — من الطرق اللي يتباع بيها هذا الباك وحدها
  const offered = packPeriods({ is_free: false, sells_monthly: row.sells_monthly !== false, sells_annual: row.sells_annual !== false })
  const wanted = str(form, 'period')
  const period = isPeriod(wanted) && offered.includes(wanted) ? wanted : offered[0]
  if (!period) redirect(at(withFlash(page, 'err', 'pack_required')))
  const preferred = str(form, 'payment')
  const payment = isPaymentPref(preferred) ? preferred : null

  const { error } = await sb().from('suppliers').update({ requested_pack: pack, requested_period: period, requested_payment: payment, pack_requested_at: new Date().toISOString() }).eq('id', session.supplierId)
  if (error) redirect(at(withFlash(page, 'err', 'generic')))

  await audit(session, 'pack.request', 'supplier', session.supplierId, { after: { pack, period, payment } })
  // وصلٌ للشريك بملخّص طلبه، وتنبيهٌ للفريق ليتّصل به
  const supplierId = session.supplierId
  afterAnswer('pack-requested', () => emailPackRequested(supplierId, pack, period, payment))
  revalidatePublic(page)
  redirect(`${withFlash(page, 'ok', 'pack_requested')}#merci`)
}

/**
 * «انشر صفحتي بالتجربة» (Saif 14/12/2026، دليل دعوة المزوّدين): نفس «انشر صفحتي» أما بلا باك — الشركة تطلب التجربة،
 * الفريق يراجع صفحتها وينشرها (startTrialAction)، والتجربة تبدا من نهار النشر. بلا إيميل فيه سوم: الجرس متاع الفريق
 * يرنّ من القاعدة كي requested_pack يتبدّل (suppliers_notify_trg).
 */
export async function requestTrialAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`
  const at = (url: string) => `${url}#packs`
  await writeIdentity(form, session, page)

  const [{ data: me }, subs, settings, { data: trial }] = await Promise.all([
    sb().from('suppliers').select('trade').eq('id', session.supplierId).maybeSingle(),
    getSubscriptions(session.supplierId),
    getPackSettings(),
    sb().from('packs').select('code').in('code', TRIAL_PACKS).eq('is_trial', true),
  ])
  const trade = (me?.trade as string | undefined) ?? null
  const code = trialPackFor(trade)
  if (!(trial ?? []).some((x) => x.code === code) || settings.trial_months < 1) redirect(at(withFlash(page, 'err', 'trial_off')))
  if (!trialEligible(trade, [], settings.trial_months)) redirect(at(withFlash(page, 'err', 'trial_trade')))
  if (!trialEligible(trade, subs, settings.trial_months)) redirect(at(withFlash(page, 'err', 'trial_used')))

  const { error } = await sb().from('suppliers').update({ requested_pack: code, requested_period: 'month', requested_payment: null, pack_requested_at: new Date().toISOString() }).eq('id', session.supplierId)
  if (error) redirect(at(withFlash(page, 'err', 'generic')))
  await audit(session, 'pack.request', 'supplier', session.supplierId, { after: { pack: code, trial: true } })
  revalidatePublic(page)
  redirect(`${withFlash(page, 'ok', 'trial_requested')}#merci`)
}

export async function quickArticleAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/vitrine`
  const at = (url: string) => `${url}#catalogue`

  const name = str(form, 'name')
  const category = str(form, 'category_code')
  const price = parseDecimal(str(form, 'price'))
  if (name.length < 2) redirect(at(withFlash(page, 'err', 'article_name')))
  if (price === null || price <= 0 || price > PRICE_MAX) redirect(at(withFlash(page, 'err', 'amount_invalid')))

  const { data: cat } = await sb().from('choice_categories').select('code').eq('code', category).eq('is_active', true).maybeSingle()
  if (!cat) redirect(at(withFlash(page, 'err', 'category_required')))

  // العدد محدود بالباك؛ المسحوبة لا تُحسب
  const [pack, { count }, settings] = await Promise.all([
    getRunningPack(session.supplierId),
    sb().from('partner_articles').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId).neq('status', 'archived'),
    getPackSettings(),
  ])
  if ((count ?? 0) >= articleAllowance(pack, settings.free_articles)) redirect(at(withFlash(page, 'err', 'article_limit')))

  // تتسجّل «تنتظر الفريق» (القيمة الافتراضية في القاعدة): الحريف لا يرى ثمناً لم يُصادَق عليه
  const payload = { category_code: category, name: name.slice(0, 120), price }
  const { data, error } = await sb().from('partner_articles').insert({ ...payload, supplier_id: session.supplierId }).select('id, ref').single()
  if (error || !data) redirect(at(withFlash(page, 'err', 'generic')))
  await audit(session, 'article.create', 'partner_article', data.id, { after: { ref: data.ref, ...payload } })
  revalidatePublic(`/${locale}/fournisseur/articles`)
  redirect(at(withFlash(page, 'ok', 'article_added')))
}

// ───────────────────────────────────────────────── الفعل يقعد في الشاشة

/**
 * كلّ أفعال «صفحتي للعموم»، بأسمائها في الشاشة. الأكسيونات نفسها (بقواعدها وحراسها) — هنا ما نزيدو حتى قاعدة.
 */
const STAY: Record<string, (form: FormData) => Promise<void>> = {
  save: savePartnerPageAction,
  publish: publishPartnerPageAction,
  article: quickArticleAction,
  profile: savePartnerProfileAction,
  photo: uploadPartnerPhotoAction,
  photo_remove: removePartnerPhotoAction,
  logo: uploadPartnerLogoAction,
  logo_remove: removePartnerLogoAction,
  branch: addPartnerBranchAction,
  branch_remove: removePartnerBranchAction,
  slogan: saveBannerSloganAction,
}

/**
 * نفس الفعل، بلا خروج من الشاشة (lib/partner-page.ts، `StayResult`): يرفع تصويرة ولّا يزيد قطعة، واللي
 * كتبو في الخانات الأخرى وما حفظوش يقعد، والصفحة ما ترجعش لراسها.
 *
 * الأكسيون يخدم كيف العادة ويرمي `redirect` برسالتو (`?ok=` / `?err=`)؛ هنا نشدّو الرجوع ونرجّعو الرسالة
 * مكتوبة. رجوع لصفحة أخرى (الجلسة وفات ← «ادخل») يتعدّى كيف هو. النموذج بلا جافاسكريبت يبعث للأكسيون
 * مباشرة (`<form action>`): يخدم كيف قبل.
 */
export async function stayPartnerPageAction(form: FormData): Promise<StayResult> {
  const locale = toLocale(form.get('locale'))
  await requireSupplier(locale)
  const t = getDict(locale)
  const texts = { msg: t.msg as Record<string, string>, err: t.err as Record<string, string> }
  const run = STAY[str(form, 'do')]
  if (!run) return { tone: 'bad', text: t.err.generic }
  try {
    await run(form)
  } catch (error) {
    const target = redirectTargetOf(error)
    if (target === null) throw error
    const flash = flashOf(target)
    if (flash.path !== `/${locale}/fournisseur/vitrine`) throw error
    return stayResultOf(flash, texts)
  }
  return { tone: 'ok', text: '' }
}
