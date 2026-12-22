import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { parentOf } from '@/lib/back'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { PAYMENT_PREFS, STAY_FIELDS, flashOf, isPaymentPref, pageStateOf, pageSteps, recommendPack, redirectTargetOf, stayResultOf, yearSaving } from '@/lib/partner-page'

/**
 * «صفحتي للعموم» كيما بعثها صاحب المشروع (05/12/2026، ملفّو al_labina (2).html): الشريك يعمّر صفحتو في
 * شاشة وحدة — معطياتو وتصاورو، قطعو بأسوامها، وفي الآخر يختار الباك اللي يخرّجو للعموم.
 *
 * الثابت: الأرقام الكلّ من الباكات كيما كتبتها الإدارة (ولا رقم من ملفّو)، الخلاص خارج المنصّة، كلّ قطعة
 * تستنّى مصادقة الفريق، وما يتمحى حتى شيء مكتوب وما تحفظش كي يرفع تصويرة ولّا يزيد قطعة.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270328090000_safhati.sql')
const PAGE = read('app/[locale]/fournisseur/(portal)/vitrine/page.tsx')
const LIVE = read('components/PartnerPageLive.tsx')
const ACTIONS = read('lib/actions/partner-page.ts')
const PARTNERS = read('lib/actions/partners.ts')
// V4 (agent 2): the one-line item add moved to the Catalogue door; the partner space's own actions live next to it
const CATALOGUE = read('app/[locale]/fournisseur/(portal)/articles/page.tsx')
const OWN = read('app/[locale]/fournisseur/_lib/actions.ts')
// من 07/12/2026 (فضاء الشريك P1–P5): خطوات «صفحتي» 2 و3 والباك في شاشاتهم بنفس StayForm، والفعل في
// lib/actions/esp-partenaire.ts (`stayEspaceAction`). Merge of origin/v1: «صفحتي» (/vitrine) and the items (/articles)
// are the V4 screens (plain forms in sheets, tested above and below), so they left this list.
const PORTAL_DIR = 'app/[locale]/fournisseur/(portal)'
const SCREENS = ['vitrine/lieu', 'vitrine/photos', 'abonnement/packs'].map((x) => `${PORTAL_DIR}/${x}/page.tsx`)
const STEPS = SCREENS.map(read).join('\n')
const ESP = read('lib/actions/esp-partenaire.ts')
const bodyOf = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = source.indexOf('\nexport async function', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}

const packs = [
  { code: 'premium', max_photos: 60, max_articles: 9999, monthly_price: 199 },
  { code: 'basic', max_photos: 6, max_articles: 10, monthly_price: 59 },
  { code: 'pro', max_photos: 20, max_articles: 60, monthly_price: 119 },
]

describe('القواعد', () => {
  it('«أنسب باك ليك»: أرخص باك يهزّ اللي حطّو ومازالت فيه بلاصة', () => {
    expect(recommendPack(packs, 0, 0)).toBe('basic')
    expect(recommendPack(packs, 5, 9)).toBe('basic')
    // الحدّ وصل: الباك اللي بعدو
    expect(recommendPack(packs, 6, 0)).toBe('pro')
    expect(recommendPack(packs, 0, 10)).toBe('pro')
    expect(recommendPack(packs, 20, 0)).toBe('premium')
    // ما ثمّاش باك يكفيه ← الأكبر
    expect(recommendPack(packs, 500, 0)).toBe('premium')
    // معماري ولّا بنك: الصور وحدها تحكم
    expect(recommendPack(packs, 3, null)).toBe('basic')
    expect(recommendPack([], 0, 0)).toBeNull()
  })

  it('تخفيض العام يتكتب كان وقت العام أرخص فعلاً من 12 شهر', () => {
    expect(yearSaving(119, 1190)).toBe(238)
    expect(yearSaving(59, 708)).toBe(0)
    expect(yearSaving(59, 800)).toBe(0)
    expect(yearSaving(19.9, 199.9)).toBe(38.9)
  })

  it('الخطوات: ثلاثة للّي يبيع قطع، زوز للمعماري والبنك؛ «توّا» = أوّل وحدة مازالت', () => {
    const base = { name: true, governorate: true, phone: true }
    expect(pageSteps({ ...base, photos: 0, articles: 0, pack: false }).map((s) => `${s.key}:${s.state}`)).toEqual(['identity:now', 'catalogue:todo', 'pack:todo'])
    expect(pageSteps({ ...base, photos: 1, articles: 0, pack: false }).map((s) => s.state)).toEqual(['done', 'now', 'todo'])
    expect(pageSteps({ ...base, photos: 1, articles: 2, pack: false }).map((s) => s.state)).toEqual(['done', 'done', 'now'])
    expect(pageSteps({ ...base, photos: 1, articles: 2, pack: true }).map((s) => s.state)).toEqual(['done', 'done', 'done'])
    // بلا تليفون: الأولى مازالت، حتى بالتصاور
    expect(pageSteps({ ...base, phone: false, photos: 3, articles: 2, pack: true })[0].state).toBe('now')
    expect(pageSteps({ ...base, photos: 1, articles: null, pack: false }).map((s) => s.key)).toEqual(['identity', 'pack'])
  })

  it('حالة الصفحة: اللي يبان اليوم «منشورة»، حتى كي يطلب باك آخر', () => {
    expect(pageStateOf({ visible: true, requested: true })).toBe('live')
    expect(pageStateOf({ visible: false, requested: true })).toBe('waiting')
    expect(pageStateOf({ visible: false, requested: false })).toBe('draft')
  })

  it('طريقة الخلاص المفضّلة: ثلاثة، وغيرها ما يتقبلش', () => {
    expect([...PAYMENT_PREFS]).toEqual(['transfer', 'cheque', 'invoice'])
    for (const x of PAYMENT_PREFS) expect(isPaymentPref(x)).toBe(true)
    for (const x of ['card', '', null, undefined, 'TRANSFER']) expect(isPaymentPref(x)).toBe(false)
    for (const x of PAYMENT_PREFS) {
      expect(ar.safhati.packs.pay[x]).toBeTruthy()
      expect(fr.safhati.packs.pay[x]).toBeTruthy()
    }
  })
})

describe('القاعدة والطلب', () => {
  it('الميغراسيون: عمود واحد يتزاد، بقيم معروفة، بلا مسّ ما هو موجود', () => {
    expect(SQL).toContain('add column if not exists requested_payment text')
    expect(SQL).toContain("'transfer', 'cheque', 'invoice'")
    expect(SQL).not.toMatch(/\bdrop\s+(table|column)\b|\bdelete\s+from\b|\btruncate\b/i)
  })

  it('طريقة الخلاص تتكتب مع الطلب، وتتمحى كي يتقبل ولّا يتنحّى', () => {
    const publish = bodyOf(ACTIONS, 'publishPartnerPageAction')
    expect(publish).toContain('await requireSupplier(locale)')
    expect(publish).toContain('const payment = isPaymentPref(preferred) ? preferred : null')
    expect(publish).toContain('requested_payment: payment')
    // معرّف الشركة من الجلسة، موش من النموذج
    expect(ACTIONS).not.toMatch(/form\.get\('supplier_id'\)|str\(form, 'supplier_id'\)/)
    expect(ACTIONS.split(".eq('id', session.supplierId)").length - 1).toBeGreaterThanOrEqual(4)
    // الباك المجّاني ما يتطلبش، والباك يليق بمهنتو، والمدّة من الطرق اللي يتباع بيها
    expect(publish).toContain("if (!row || row.is_free) redirect(at(withFlash(page, 'err', 'pack_required')))")
    expect(publish).toContain("redirect(at(withFlash(page, 'err', 'pack_trade')))")
    expect(publish).toContain('const period = isPeriod(wanted) && offered.includes(wanted) ? wanted : offered[0]')
    expect(publish).toContain("afterAnswer('pack-requested', () => emailPackRequested(supplierId, pack, period, payment))")
    // الطلب القديم بلا طريقة خلاص ما يخلّيش طريقة قديمة معلّقة
    expect(bodyOf(PARTNERS, 'requestPackAction')).toContain('requested_payment: null')
    // + startTrialAction (14/12/2026): the trial clears the request it answers
    expect(PARTNERS.split('requested_payment: null').length - 1).toBe(4)
  })

  it('طابور الإدارة يقرا طريقة الخلاص وحدها: عدّاد الطلبات ما يتعلّقش بالعمود الجديد', () => {
    const queries = read('lib/partner-queries.ts')
    expect(queries).toContain('export async function getRequestedPayments(')
    const followup = queries.slice(queries.indexOf('async function readFollowup('), queries.indexOf('export async function getRequestedPayments('))
    expect(followup).not.toContain('requested_payment')
    const admin = read('app/[locale]/admin/abonnements/page.tsx')
    expect(admin).toContain('getRequestedPayments()')
    expect(admin).toContain('isPaymentPref(payment)')
  })

  it('الإيميلان (للشريك وللفريق) يقولو طريقة الخلاص', () => {
    const templates = read('lib/email-templates.ts')
    expect(templates.split('...pair(w.payment, d.payment ? w[`pay_${d.payment}`] : null)').length - 1).toBe(2)
    for (const key of ['pay_transfer', 'pay_cheque', 'pay_invoice']) expect(templates.split(`${key}:`).length - 1, key).toBe(2)
  })
})

describe('الحفظ', () => {
  it('معطيات الشاشة: الاسم والتليفون والولاية لازمين، والنوع يتبدّل ما دام الحساب في الانتظار برك', () => {
    expect(ACTIONS).toContain("if (company.length < 2) redirect(withFlash(page, 'err', 'company_required'))")
    expect(ACTIONS).toContain("if (!phone) redirect(withFlash(page, 'err', 'phone_invalid'))")
    expect(ACTIONS).toContain("if (!region) redirect(withFlash(page, 'err', 'governorate_required'))")
    expect(ACTIONS).toContain('const asked = tradeLocked(before.status as string) ? (before.trade as string) : tradeForKind(')
    expect(ACTIONS).toContain("const trade = form.has('trade') ? asked : (before.trade as string)")
    // التليفون ولّا العنوان تبدّل ← التثبّت السابق ما يشهدش عليه
    expect(ACTIONS).toContain('payload.coordinates_verified_at = null')
  })

  it('«تفاصيل أخرى» ما تفسّخش اللي ما هوش في نموذجها: النوع، السطر والكلمات', () => {
    const save = bodyOf(PARTNERS, 'savePartnerProfileAction')
    expect(save).toContain("const trade = form.has('trade') ? asked : (current.trade as string)")
    expect(save).toContain("...(form.has('tagline') ? { tagline: cleanLine(form.get('tagline'), TAGLINE_MAX) } : {})")
    expect(save).toContain("...(form.has('tags') ? { tags: cleanTags(form.get('tags')) } : {})")
  })

  it('قطعة في سطر: نفس قواعد الكاتالوج — صنف مفعَّل، سوم، حدّ الباك، وتستنّى الفريق', () => {
    const quick = bodyOf(ACTIONS, 'quickArticleAction')
    expect(quick).toContain('await requireSupplier(locale)')
    expect(quick).toContain("if (name.length < 2) redirect(at(withFlash(page, 'err', 'article_name')))")
    expect(quick).toContain("from('choice_categories').select('code').eq('code', category).eq('is_active', true)")
    expect(quick).toContain('>= articleAllowance(pack, settings.free_articles)')
    expect(quick).toContain('supplier_id: session.supplierId')
    // الحالة ما تتكتبش من هنا: القيمة الافتراضية في القاعدة «تنتظر الفريق»
    expect(quick).not.toMatch(/status:/)
  })
})

describe('الفعل يقعد في الشاشة', () => {
  it('شكل خطأ `redirect` في نسخة Next المركّبة هو اللي نقراوه', () => {
    const require = createRequire(path.join(process.cwd(), 'package.json'))
    const dir = path.join(path.dirname(require.resolve('next/package.json')), 'dist/client/components')
    expect(read(path.join(dir, 'redirect-error.js'))).toContain("const REDIRECT_ERROR_CODE = 'NEXT_REDIRECT';")
    expect(read(path.join(dir, 'redirect.js'))).toContain('error.digest = _redirecterror.REDIRECT_ERROR_CODE + ";" + type + ";" + url + ";" + statusCode + ";";')
    // السبب: الرجوع بعد أكسيون يعاود يركّب الصفحة، والعلامة # تطيح
    const reducer = read(path.join(dir, 'router-reducer/reducers/server-action-reducer.js'))
    expect(reducer).toContain('the error boundary will remount the tree')
    expect(reducer).toContain('createHrefFromUrl)(redirectLocation, false)')
  })

  it('العنوان يتقرا من الخطأ، حتى كي فيه «;»؛ وغير الرجوع يتعدّى', () => {
    const error = (url: string) => Object.assign(new Error('NEXT_REDIRECT'), { digest: `NEXT_REDIRECT;push;${url};307;` })
    expect(redirectTargetOf(error('/ar/fournisseur/vitrine?ok=saved'))).toBe('/ar/fournisseur/vitrine?ok=saved')
    expect(redirectTargetOf(error('/ar/x?a=1;b=2#c'))).toBe('/ar/x?a=1;b=2#c')
    for (const other of [new Error('boom'), null, undefined, 'NEXT_REDIRECT;push;/x;307;', { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' }, { digest: 7 }]) expect(redirectTargetOf(other)).toBeNull()
  })

  it('الرسالة من العنوان: الغلطة تغلب، والعلامة # ما تتحسبش', () => {
    expect(flashOf('/ar/fournisseur/vitrine?ok=photo_added#photos')).toEqual({ path: '/ar/fournisseur/vitrine', kind: 'ok', code: 'photo_added' })
    expect(flashOf('/fr/fournisseur/vitrine?err=phone_invalid')).toEqual({ path: '/fr/fournisseur/vitrine', kind: 'err', code: 'phone_invalid' })
    expect(flashOf('/ar/fournisseur/vitrine#logo')).toEqual({ path: '/ar/fournisseur/vitrine', kind: null, code: '' })
    expect(flashOf('/ar/x?ok=a&err=b').kind).toBe('err')
  })

  it('النتيجة: نصّ القاموس، الخانة الغالطة، ووصل الطلب بعد «أكّد الباك»', () => {
    const texts = { msg: ar.msg as Record<string, string>, err: ar.err as Record<string, string> }
    expect(stayResultOf(flashOf('/p?ok=saved'), texts)).toEqual({ tone: 'ok', text: ar.msg.saved })
    expect(stayResultOf(flashOf('/p?err=phone_invalid'), texts)).toEqual({ tone: 'bad', text: ar.err.phone_invalid, field: 'v-phone' })
    expect(stayResultOf(flashOf('/p?err=zzz_unknown'), texts)).toEqual({ tone: 'bad', text: ar.err.generic })
    expect(stayResultOf(flashOf('/p?ok=pack_requested#merci'), texts)).toEqual({ tone: 'ok', text: ar.msg.pack_requested, goto: 'merci' })
    // بلا رسالة (نحّى شعار ما هوش موجود): ما يتقال شيء
    expect(stayResultOf(flashOf('/p#logo'), texts)).toEqual({ tone: 'ok', text: '' })
  })

  it('كلّ غلطة نركّزو على خانتها عندها نصّ بالعربي وبالفرنسي، وخانتها موجودة في الصفحة', () => {
    for (const [code, field] of Object.entries(STAY_FIELDS)) {
      expect((ar.err as Record<string, string>)[code], code).toBeTruthy()
      expect((fr.err as Record<string, string>)[code], code).toBeTruthy()
      expect(PAGE.includes(`id="${field}"`) || CATALOGUE.includes(`id="${field}"`) || STEPS.includes(`id="${field}"`) || LIVE.includes(`id="${field}"`), `${code} → ${field}`).toBe(true)
    }
    for (const code of ['article_added', 'pack_requested', 'photo_added', 'saved']) {
      expect((ar.msg as Record<string, string>)[code], code).toBeTruthy()
      expect((fr.msg as Record<string, string>)[code], code).toBeTruthy()
    }
  })

  it('الأكسيون: الجلسة أوّلاً، الأفعال المعروفة برك، والرجوع لصفحة أخرى يتعدّى كيف هو', () => {
    const stay = bodyOf(ACTIONS, 'stayPartnerPageAction')
    expect(stay).toContain('await requireSupplier(locale)')
    expect(stay.indexOf('await requireSupplier(locale)')).toBeLessThan(stay.indexOf('await run(form)'))
    expect(stay).toContain("const run = STAY[str(form, 'do')]")
    expect(stay).toContain("if (!run) return { tone: 'bad', text: t.err.generic }")
    expect(stay).toContain('if (target === null) throw error')
    expect(stay).toContain('if (flash.path !== `/${locale}/fournisseur/vitrine`) throw error')
    const table = ACTIONS.slice(ACTIONS.indexOf('const STAY:'), ACTIONS.indexOf('export async function stayPartnerPageAction('))
    expect(table).toMatch(/\n {2}publish: \w+Action,/)
    // الشاشات الجديدة (07/12/2026): كلّ اسم (ولّا data-do) عندو أكسيونو في جدول stayEspaceAction
    const esp = bodyOf(ESP, 'stayEspaceAction')
    expect(esp.indexOf('await requireSupplier(locale, { house: true })')).toBeLessThan(esp.indexOf('await run(form)'))
    expect(esp).toContain("const run = STAY[str(form, 'do')]")
    expect(esp).toContain("if (next === 'leave') throw error")
    const names = [...STEPS.matchAll(/<StayForm (?:id=[^ ]+ )?name="(\w+)"/g), ...STEPS.matchAll(/data-do="(\w+)"/g)].map((m) => m[1])
    expect(names.length).toBeGreaterThan(5)
    const espTable = ESP.slice(ESP.indexOf('const STAY:'), ESP.indexOf('export async function stayEspaceAction('))
    for (const name of new Set(names)) expect(espTable, name).toMatch(new RegExp(`\\n  ${name}: \\w+Action,`))
    // وكلّ أكسيون في الجدولين يحرس روحو بالجلسة
    const SOURCES = [ACTIONS, PARTNERS, ESP, ...['articles', 'portfolio', 'referrals'].map((x) => read(`lib/actions/${x}.ts`))]
    for (const [, action] of [...table.matchAll(/: (\w+Action),/g), ...espTable.matchAll(/: (\w+Action),/g)]) {
      const source = SOURCES.find((s) => s.includes(`export async function ${action}(`))
      expect(source, action).toBeTruthy()
      expect(bodyOf(source as string, action), action).toMatch(/await requireSupplier\(locale(, \{ house: true \})?\)/)
    }
  })

  it('الصفحة: ولا نموذج يخرج منها، والنموذج يخدم بلا جافاسكريبت زادة', () => {
    // كلّ شاشة: لا نموذج عادي، كلّ StayForm بفعل الفضاء، والرسالة في StayToast
    for (const file of SCREENS) {
      const src = read(file)
      expect(src, file).not.toContain('<form')
      expect(src.split('<StayForm ').length - 1, file).toBeGreaterThan(0)
      expect(src.split('<StayForm ').length, file).toBe(src.split('stay={stayEspaceAction}').length)
      expect(src, file).toContain('<StayToast close=')
    }
  })

  it('الصفحة: كلّ نموذج في ورقتو يخدم بلا جافاسكريبت، ويرجع لنفس الصفحة بالرسالة', () => {
    // V4 (agent 2, the owner's compact bar of 07/12): the screen-long StayForm page gave way to a short page whose
    // edits open in sheets; a plain form posts, comes back to «My page» with ?ok=/?err= and the Flash says it
    expect(PAGE).not.toContain('<StayForm')
    expect(PAGE).toContain('<Flash ok={sp.ok} err={sp.err} t={t} />')
    const forms = PAGE.match(/<form[^>]*>/g) ?? []
    expect(forms.length).toBeGreaterThanOrEqual(9)
    for (const form of forms) expect(form).toMatch(/\baction=\{\w+Action\}/)
    // every action the page posts is guarded by the session
    const posted = new Set([...PAGE.matchAll(/\baction=\{(\w+Action)\}/g)].map((m) => m[1]))
    for (const action of posted) {
      const source = [ACTIONS, PARTNERS, OWN].find((x) => x.includes(`export async function ${action}(`))
      expect(source, action).toBeTruthy()
      expect(bodyOf(source as string, action), action).toContain('await requireSupplier(locale)')
    }
    // `action` يقعد على النموذج: قبل ما تتحمّل الجافاسكريبت يبعث كيف العادة
    expect(LIVE).toContain('action={action}')
    expect(LIVE).toContain('event.preventDefault()')
    expect(LIVE).toContain("data.set('do', (submitter instanceof HTMLElement && submitter.dataset.do) || name)")
    // «أكّد الباك وانشر» يبعث نموذج المعطيات بفعل آخر
    expect(LIVE).toContain('<button type="submit" form={formId} formAction={action} data-do="publish"')
    // لا تخزين في المتصفّح
    expect(LIVE).not.toMatch(/localStorage|sessionStorage|document\.cookie/)
  })
})

describe('الشاشة', () => {
  it('الصنف بطاقات (راديو)، يبان للمزوّد برك، والنوع مقفول بعد القبول', () => {
    expect(PAGE).toContain('<input type="radio" name="category" value={x} defaultChecked={trade === x} className="sr-only" />')
    expect(PAGE).toContain('tradeLocked(supplier?.status as string | undefined) ?')
    expect(read('app/globals.css')).toContain(".safhati-trade:not(:has(#v-trade option[value='fournisseur']:checked)) .safhati-cats {")
  })

  it('الباكات والحدود من الإدارة: ولا ثمن ولا عدد مكتوب في الصفحة', () => {
    // الحدّ من getPartnerState (photoAllowance بإعداد الإدارة — tests/majjani.test.ts)
    expect(read(`${PORTAL_DIR}/vitrine/photos/page.tsx`)).toContain('const allowed = st.photosAllowed')
    expect(STEPS).not.toMatch(/\b(59|119|199)\b/)
    expect(LIVE).not.toMatch(/formatMoney|getDict/)
    // ثمن العام: «عوض …» كان وقت التخفيض حقيقي
    expect(read('components/PackChoicePrice.tsx')).toContain("period === 'year' && yearSaving(pack.monthly_price, price) > 0")
  })

  it('الفاتورة الأولية: طلبو هو برك، بلا رقم وبلا طابع، وتقول ما هيش الرسمية', () => {
    const page = read('app/[locale]/fournisseur/(portal)/abonnement/proforma/page.tsx')
    expect(page).toContain('const session = await requireSupplier(locale)')
    expect(page).toContain(".eq('id', session.supplierId)")
    expect(page).not.toMatch(/searchParams|params\.id|\[id\]/)
    expect(page).toContain('quoteSubscription(pack.monthly_price, months, settings.vat_rate, launch, settings.annual_discount_rate, annualPriceFor(pack), branches, welcomeMonths(pack, subscriptions))')
    const doc = read('components/PackProforma.tsx')
    expect(doc).toContain('className="print-doc ')
    expect(doc).toContain('{k.proforma.note}')
    expect(doc).not.toMatch(/timbre|invoice_number|invoice\.number/)
    for (const text of [ar.safhati.proforma.note, fr.safhati.proforma.note]) expect(text.length).toBeGreaterThan(40)
    // فلاش واحد يرجّع، ويرجّع لـ«الباك والفواتير» (P5، 07/12/2026: منها تتحلّ)
    expect(page).not.toContain('k.proforma.back')
    expect(parentOf('/ar/fournisseur/abonnement/proforma')).toBe('/ar/fournisseur/abonnement')
  })

  it('القاموسان بنفس المفاتيح', () => {
    const keys = (o: unknown, at = ''): string[] =>
      o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => keys(v, `${at}.${k}`)) : [at]
    expect(keys(fr.safhati)).toEqual(keys(ar.safhati))
    expect(fr.safhati.who.quick.catalogue.length).toBe(ar.safhati.who.quick.catalogue.length)
  })
})
