import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { hasibaWaText } from '@/lib/hasiba-text'
import { isolateNumbers } from '@/lib/format'
import { FOUNDATIONS, HASIBA_DEFAULTS, choicesFromRecord, choicesToQuery, computeHasiba, directoryRegions, governorateOfWilaya, normalizeParams, regionOf, snapshotOf, wilayaChoices, wilayaPlace, type HasibaInput } from '@/lib/hasiba'
import { cleanEstimateChoices } from '@/lib/journey'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { simStepsText } from '@/lib/i18n/v4/sim-steps'
import { PUBLIC_PATHS } from '@/lib/seo'
import { PUBLIC_SECTIONS } from '@/lib/public-paths'

/**
 * «الحاسبة الذكية»، مراحل البناء، مرصد الأسعار ودليل الشركات (05/12/2026). صاحب المشروع بعث ملفّو (al_labina.html)
 * وجاوب على النقاط: «الحاسبة متاعو تبيع على الزوار … نشوف الرقم متاعو حتى في الإدارة … الياجور اغلى من البلوك ب 28
 * دينار … كل ولاية تتربط بجهة في الإدارة … المبلغ يبان بالكل. دونك الكود بركة كي يبعث المطلب … تليفوناتهم الإدارة بركة
 * تشوفهم … الإدارة والدوزي والبوردرو كل ما نمسوهمش». الأرقام هنا أرقام ملفّو بالحرف.
 */

const read = (file: string) => readFileSync(file, 'utf8')
// نسبة الأداء كيما في الإدارة (estimate_settings.vat_rate): بالمية
const VAT = 19
const P = HASIBA_DEFAULTS
const house = (over: Partial<HasibaInput> = {}): HasibaInput => ({ ...P.defaults, area: 120, floors: 1, wilaya: '61', ...over })

describe('الحساب: أرقام ملفّو', () => {
  it('«دار عصرية متكاملة» 120 م² أرضي في صفاقس، بالاختيارات الأولى: نفس مجموع ملفّو بالأداء', () => {
    const r = computeHasiba(house(), P, VAT)
    // الهيكل: (665 + 22 خرسانة جاهزة) × 120 — التجهيز: (285 + 34 عزل + 45 + 32) × 120 — التشطيب: (620 + 55) × 120 + 2400 أبواب
    expect(r.ttc).toEqual({ p1: 82_440, p2: 47_520, p3: 83_400, total: 213_360 })
    expect(r.months).toEqual({ min: 6, max: 8 })
    expect(r.region.code).toBe('sfax')
    // بلا أداء: نفس الأرقام ÷ 1,19، بالملّيم
    expect(Math.abs(r.ht.total - 213_360 / 1.19)).toBeLessThan(0.01)
    expect(r.ht.total).toBeCloseTo(r.ht.p1 + r.ht.p2 + r.ht.p3, 3)
  })

  it('الآجور بنفس كلفة البلوك (كلامو 05/12/2026: «البلوك والآجر نفس الكلفة، نحّي الـ 28»)، والجهة تضرب في معاملها', () => {
    const blocs = computeHasiba(house(), P, VAT)
    const briques = computeHasiba(house({ walls: 'briques' }), P, VAT)
    expect(P.go.briques).toBe(0)
    expect(briques.ttc).toEqual(blocs.ttc)
    // الزيادة تبقى خانة في الإدارة: كي تتكتب، تتزاد على الهيكل برك
    const surcharged = computeHasiba(house({ walls: 'briques' }), { ...P, go: { ...P.go, briques: 28 } }, VAT)
    expect(surcharged.ttc.p1 - blocs.ttc.p1).toBe(28 * 120)
    expect(surcharged.ttc.p2).toBe(blocs.ttc.p2)
    const tunis = computeHasiba(house({ wilaya: '11' }), P, VAT)
    expect(regionOf(P, '11').code).toBe('tunis')
    expect(tunis.ttc.p1).toBeCloseTo(82_440 * 1.06, 3)
    // ولاية ما تتعرفش: الجهة الافتراضية
    expect(regionOf(P, '').code).toBe(P.defaultRegion)
  })

  it('الطوابق، الفرش والمستوى الفاخر يطوّلو المدّة (تقريبية، من الإدارة)', () => {
    expect(computeHasiba(house({ floors: 2 }), P, VAT).months).toEqual({ min: 9, max: 12 })
    expect(computeHasiba(house({ standing: 'haut' }), P, VAT).months).toEqual({ min: 12, max: 16 })
    expect(computeHasiba(house({ area: 300 }), P, VAT).months).toEqual({ min: 12, max: 16 })
    const radier = computeHasiba(house({ foundation: 'radier' }), P, VAT)
    expect(radier.ttc.p1 - 82_440).toBe(194 * 120)
  })

  it('الكمّيات تقريبية بنسب من الإدارة', () => {
    const r = computeHasiba(house(), P, VAT)
    expect(r.quantities.wallUnits).toBe(Math.round(120 * P.quantities.blocs))
    expect(r.quantities.cementBags).toBe(Math.round(120 * P.quantities.cementBpe))
    const custom = normalizeParams({ ...P, quantities: { ...P.quantities, blocs: 20 } })
    expect(computeHasiba(house(), custom, VAT).quantities.wallUnits).toBe(2400)
  })
})

describe('الإعداد من القاعدة ما يطيّحش الحاسبة', () => {
  it('إعداد ناقص ولّا غالط يرجع لأرقام ملفّو', () => {
    expect(normalizeParams(null).go).toEqual(P.go)
    expect(normalizeParams({ go: { base: 'x' } }).go.base).toBe(P.go.base)
    const broken = normalizeParams({ regions: [{ code: 'sfax', factor: 9 }] })
    expect(broken.regions.find((r) => r.code === 'sfax')?.factor).toBe(1)
    // ولاية مربوطة بجهة ما عادش موجودة: ما تتحسبش
    expect(normalizeParams({ ...P, wilayas: { '61': 'nowhere' } }).wilayas['61']).toBeUndefined()
  })
})

describe('الاختيارات في العنوان', () => {
  it('النموذج يبعث h_set=1: الخانة اللي ما تعلّمتش = لا؛ الرابط بلاه ياخذ الاختيار الأوّل', () => {
    expect(choicesFromRecord({ h_set: '1' }, P).bpe).toBe(false)
    expect(choicesFromRecord({}, P).bpe).toBe(P.defaults.bpe)
    expect(choicesFromRecord({ h_bpe: '0' }, P).bpe).toBe(false)
    expect(choicesFromRecord({ h_set: '1', h_bpe: '1' }, P).bpe).toBe(true)
    expect(choicesFromRecord({ h_walls: 'pierre', h_wil: 'tunis' }, P)).toMatchObject({ walls: P.defaults.walls, wilaya: '' })
  })

  it('الرابط يرجّع نفس الاختيارات كاملة (حتّى كي الاختيار الأوّل يتبدّل في الإدارة)', () => {
    const c = choicesFromRecord({ h_wil: '82', h_walls: 'briques', h_set: '1', h_solar: '1' }, P)
    const back = choicesFromRecord(Object.fromEntries(choicesToQuery(c)), P)
    expect(back).toEqual(c)
    expect(Object.fromEntries(choicesToQuery(c))).toMatchObject({ h_bpe: '0', h_solar: '1', h_wil: '82' })
  })

  it('اللقطة اللي تتحفظ مع المحاكاة: الاختيارات والأرقام، موش المساحة مرّتين', () => {
    const input = house({ walls: 'briques' })
    const snap = snapshotOf(input, computeHasiba(input, P, VAT), P)
    expect(snap.choices.walls).toBe('briques')
    expect(snap).not.toHaveProperty(['choices', 'area'])
    expect(snap.wilaya).toBe('61')
    // الآجور بنفس كلفة البلوك (05/12/2026): نفس مجموع الدار بالبلوك
    expect(snap.ttc.total).toBe(213_360)
  })
})

describe('الأرقام ما تنقلبش', () => {
  it('المدى والسوم في نصّ عربي يتعزلو؛ الرقم داخل كلمة لاتينية يقعد كيما هو', () => {
    const iso = (s: string) => `⁦${s}⁩`
    expect(isolateNumbers('تالة: 65 – 115 د.ت/م²')).toBe(`تالة: ${iso('65 – 115')} د.ت/م²`)
    expect(isolateNumbers('3% – 4% من الميزانية')).toBe(`${iso('3% – 4%')} من الميزانية`)
    expect(isolateNumbers('لوحة BA13 راكبة')).toBe('لوحة BA13 راكبة')
    expect(isolateNumbers('سطل 25kg')).toBe(`سطل ${iso('25kg')}`)
    // بعد كلمة لاتينية الرقم يقعد في سطرها: العزل هو اللي يقلبو («32.5 CEM II»)
    expect(isolateNumbers('إسمنت عادي CEM II 32.5')).toBe('إسمنت عادي CEM II 32.5')
    expect(isolateNumbers('قضبان 12م (Ø8 إلى Ø20)')).toBe(`قضبان ${iso('12')}م (Ø8 إلى Ø20)`)
    expect(isolateNumbers('محرّك Somfy: +190 إلى 320 د.ت')).toBe(`محرّك Somfy: +190 إلى ${iso('320')} د.ت`)
    // الآلاف بفراغ (عادي ولّا صغير) تقعد رقم واحد في نفس العزلة، وإلّا «2 750» تولّي «750 2»
    expect(isolateNumbers('سخان شمسي: 2 200 – 3 400 د.ت')).toBe(`سخان شمسي: ${iso('2 200 – 3 400')} د.ت`)
    expect(isolateNumbers('الحديد: 2 750 – 3 050 د.ت')).toBe(`الحديد: ${iso('2 750 – 3 050')} د.ت`)
    expect(isolateNumbers('إسمنت: 13,200 – 14,500 د.ت')).toBe(`إسمنت: ${iso('13,200 – 14,500')} د.ت`)
    expect(isolateNumbers('من 6 إلى 8 شهور')).toBe(`من ${iso('6')} إلى ${iso('8')} شهور`)
  })

  it('أوديت 05/12/2026: القياسات، الساعات، التليفون، الناقص، وآخر الجملة', () => {
    const iso = (s: string) => `⁦${s}⁩`
    expect(isolateNumbers('جليز 60x60 ممتاز')).toBe(`جليز ${iso('60x60')} ممتاز`)
    expect(isolateNumbers('جليز 60 x 120 ممتاز')).toBe(`جليز ${iso('60 x 120')} ممتاز`)
    expect(isolateNumbers('الخدمة من 8:00 – 18:00 كلّ يوم')).toBe(`الخدمة من ${iso('8:00 – 18:00')} كلّ يوم`)
    expect(isolateNumbers('الموعد 10h30 الصباح')).toBe(`الموعد ${iso('10h30')} الصباح`)
    expect(isolateNumbers('اتّصل: +216 98 124 111 توّا')).toBe(`اتّصل: ${iso('+216 98 124 111')} توّا`)
    expect(isolateNumbers('تخفيض -10% على الجليز')).toBe(`تخفيض ${iso('-10%')} على الجليز`)
    expect(isolateNumbers('مساحة 120m2 تقريباً')).toBe(`مساحة ${iso('120m2')} تقريباً`)
    // النقطة والفاصلة اللي تكمّل الجملة برّا العزل؛ الفاصلة العشرية تقعد داخلو
    expect(isolateNumbers('تبدا في 2026.')).toBe(`تبدا في ${iso('2026')}.`)
    expect(isolateNumbers('بين 6 و 8, وبعد')).toBe(`بين ${iso('6')} و ${iso('8')}, وبعد`)
    expect(isolateNumbers('السوم 13,200 د.ت')).toBe(`السوم ${iso('13,200')} د.ت`)
    // اللي يقعد كيما كان
    expect(isolateNumbers('من 6 إلى 8 شهور')).toBe(`من ${iso('6')} إلى ${iso('8')} شهور`)
    expect(isolateNumbers('محرّك Somfy: +190 إلى 320 د.ت')).toBe(`محرّك Somfy: +190 إلى ${iso('320')} د.ت`)
    expect(isolateNumbers('1975–2024')).toBe(iso('1975–2024'))
  })

  it('الترحيل: الآلاف بلا فاصلة (الفاصلة في تونس مليمات)، إلّا سوم الشكارة', () => {
    const sql = readFileSync('supabase/migrations/20270320090000_hasiba.sql', 'utf8')
    expect(sql).not.toContain('2,750')
    expect(sql).not.toContain('1,050')
    expect(sql).toContain('2 750 – 3 050 د.ت')
    expect(sql).toContain('13,200 – 14,500 د.ت')
  })

  it('رسالة واتساب: نصّ عادي، بالمبلغ وحروفه', () => {
    const text = hasibaWaText(ar, 'ar', { project: 'دار', stage: 'مع التشطيب', total: 213_360, tax: 'ttc', url: 'https://www.allabina.site/ar/simulateur' })
    expect(text).not.toMatch(/[⁦-⁩]/)
    expect(text).toContain('213 360')
    expect(text.split('\n')).toHaveLength(6)
  })
})

describe('الصفحات العمومية الثلاث', () => {
  const pages = { etapes: read('app/[locale]/etapes/page.tsx'), prix: read('app/[locale]/prix/page.tsx'), annuaire: read('app/[locale]/annuaire/page.tsx') }

  it('مخبّية (بلا جلسة)، في الخريطة، بوصف باللغتين، وفي القائمة والأسفل', () => {
    for (const [name, src] of Object.entries(pages)) {
      expect(src, name).toContain('export const revalidate = 300')
      expect(src, name).not.toMatch(/getSession|cookies\(\)|headers\(\)/)
      expect(PUBLIC_PATHS as readonly string[]).toContain(`/${name}`)
      expect(PUBLIC_SECTIONS as readonly string[]).toContain(name)
      expect((ar.seo.pages as Record<string, string>)[`/${name}`]).toBeTruthy()
      expect((fr.seo.pages as Record<string, string>)[`/${name}`]).toBeTruthy()
    }
    const header = read('components/PublicHeader.tsx')
    for (const name of Object.keys(pages)) expect(header).toContain(`to('/${name}')`)
  })

  it('الدليل: لا تليفون، لا إيميل، لا اسم شخص ولا سوم يخرج من الإدارة', () => {
    const data = read('lib/hasiba-data.ts')
    const select = data.slice(data.indexOf('export async function loadDirectory'), data.indexOf('export async function loadDirectory') + 700)
    for (const secret of ['phone', 'email', 'contact_name', 'market_note', 'source_contact', 'note']) expect(select, secret).not.toMatch(new RegExp(`[ ,']${secret}[,']`))
    expect(select).toContain(".eq('in_directory', true)")
    // الطلب يمشي عن طريق اللّبنة: واتساب الشركة، موش رقم الشركة المطلوبة
    expect(pages.annuaire).toContain('companyWhatsappHref(')
  })

  it('مرصد الأسعار والمراحل: الأرقام في النصّ تتعزل', () => {
    // «مرصد الأسوام» بالتصميم الجديد (07/12/2026): المدى في <b dir="ltr">، واللاتيني والأرقام وسط العربي في <bdi dir="ltr">
    const prixParts = read('components/ds/prix/PrixParts.tsx')
    expect(prixParts).toContain('<b dir="ltr">')
    expect(prixParts).toContain('latinRuns(')
    // «مراحل البناء» بالتصميم الجديد (07/12/2026): نصوص الإدارة تمرّ بـ<Latin> (اللاتيني والأرقام في <bdi dir="ltr">)
    expect(pages.etapes).toContain('<Latin text={x.what} fr={fr} />')
    expect(pages.etapes).toContain('<Latin text={x.tip} fr={fr} />')
  })
})

describe('الإدارة: الرقم يتبدّل من غادي، والدوسي ما يتمسّش', () => {
  it('كلّ قسم يتسجّل وحدو، والقديم في السجلّ قبل كلّ تبديل', () => {
    const actions = read('lib/actions/hasiba.ts')
    expect(actions).toContain("await audit(actor, 'hasiba.save', 'hasiba', null, { before: current.params, after: next, note: section })")
    expect(actions).toContain("await audit(actor, 'hasiba.reset', 'hasiba', null, { before: current.params })")
    // مرصد الأسوام: يتخبّى، ما يتمحاش
    expect(actions).not.toMatch(/from\('price_watch'\)\.delete\(/)
    expect(actions.match(/revalidatePublic\(/g)?.length ?? 0).toBeGreaterThan(4)
  })

  it('المطلب في الإدارة يورّي نفس رقم الحريف، والرقم الحقيقي كي يختار تشطيباتو', () => {
    const page = read('app/[locale]/admin/demandes/[id]/page.tsx')
    expect(page).toContain('<HasibaRequestBlock')
    expect(page).toContain('choices={board ? { total: board.totals.choices, tax: board.tax_mode } : null}')
    const block = read('components/HasibaRequestBlock.tsx')
    expect(block).not.toMatch(/'use server'|action=/)
  })

  it('الترحيل: زيادة الآجور ترجع صفر في القاعدة، وما يمسّ حتّى رقم آخر', () => {
    const sql = read('supabase/migrations/20270321090000_hasiba_briques.sql')
    expect(sql).toContain("set params = jsonb_set(params, '{go,briques}', '0'::jsonb)")
    expect(sql.match(/jsonb_set/g)).toHaveLength(1)
    expect(sql).not.toMatch(/delete from|drop|truncate/i)
  })

  it('الترحيل: جداول بـRLS، الدليل بخاناتو وحدو، وما يمحي حتّى سطر', () => {
    const sql = read('supabase/migrations/20270320090000_hasiba.sql')
    for (const table of ['hasiba_settings', 'price_watch']) expect(sql).toContain(`alter table ${table} enable row level security;`)
    expect(sql).toContain('add column directory_address text')
    expect(sql).not.toMatch(/\bdelete from\b|\bdrop table\b|\btruncate\b/i)
  })
})

describe('أوديت 05/12/2026: إصلاح الحاسبة', () => {
  it('مدنين مع جهة قابس كيما ملفّو، والترحيل ما يمسّش ربط بدّلتو الإدارة', () => {
    expect(regionOf(HASIBA_DEFAULTS, '82').code).toBe('gabes')
    const sql = read('supabase/migrations/20270322090000_hasiba_audit.sql')
    expect(sql).toContain(`where params->'wilayas'->>'82' = 'djerba'`)
    expect(sql).toContain('add column if not exists estimate_choices jsonb')
  })

  it('مسار «اختار التشطيبات أوّلاً» يحسب باختياراتو، موش بالعادية وجهة صفاقس', () => {
    const board = read('lib/actions/board.ts')
    expect(board).toContain('choices: choicesFrom(board.project.estimate_choices ?? {})')
    expect(board).not.toContain('choices: {}, method: board.project.construction_method')
    expect(read('app/[locale]/client/(espace)/demandes/nouvelle/page.tsx')).toContain('choices: choicesFrom(draft.project.estimate_choices ?? {})')
    expect(read('lib/board-draft.ts')).toContain('estimate_choices: carried.estimate_choices')
    // التشطيبات موش من المحاكي (المدير 09/12/2026): المحاكي ما عادش يبعث للوحة؛ اختياراتو تمشي مع المطلب اللي يبعثو
    expect(read('app/[locale]/simulateur/simulateur-view.tsx')).not.toContain('startChoicesAction')
    // …والضمانة اللي تبقى: رابط «ابعث مطلبك توّا» متاع الدار يهزّ أجوبة الحاسبة (h_…) للمطلب
    const sim = read('app/[locale]/simulateur/simulateur-view.tsx')
    expect(sim).toContain('for (const [key, value] of runQuery(run)) query.set(key, value)')
    expect(sim).toContain("const houseSend = requestHref(`travaux=construction&${new URLSearchParams([...query].filter(([key]) => key !== 'kind')).toString()}`)")
    // الرجوع بعد غلطة يرجّع الخانات `h_…` زادة
    expect(read('lib/actions/citizen-portal.ts').match(/isEstimateKey\(k(ey)?\)/g)?.length).toBe(2)
  })

  it('قراءة فاشلة: الإدارة ما تكتبش فوقها، والزائر ما يتحفظلوش', () => {
    const actions = read('lib/actions/hasiba.ts')
    expect(actions.match(/if \(current\.failed\) redirect/g)?.length).toBe(3)
    const cache = read('lib/public-cache.ts')
    expect(cache).toContain("keptOr('hasiba', () => loadHasiba(), () => HASIBA_FALLBACK)")
    expect(cache).toContain("keptOr('price-watch', () => loadPriceWatch(false), () => [])")
    expect(cache).toContain("keptOr('annuaire', () => loadDirectory(), () => [])")
  })

  it('معامل السطح فوق 2 يترفض برسالة، موش يتبدّل بالسكات', () => {
    expect(read('lib/actions/hasiba.ts')).toContain("throw new Invalid(`tech.${key}`)")
    expect(ar.err.hasiba_roof).toContain('0,58')
    expect(fr.err.hasiba_roof).toContain('0,58')
  })
})

describe('جربة وحدها في قائمة الولايات (05/12/2026: «زيد خيار جربة وحدو في الولايات»)', () => {
  const govs = [
    { code: '81', name_ar: 'قابس', name_fr: 'Gabès' },
    { code: '82', name_ar: 'مدنين', name_fr: 'Médenine' },
    { code: '83', name_ar: 'تطاوين', name_fr: 'Tataouine' },
  ]

  it('جربة تجي في القائمة بعد مدنين مباشرة، ومدنين تقعد', () => {
    expect(wilayaChoices(govs).map((g) => g.code)).toEqual(['81', '82', '82-djerba', '83'])
    expect(wilayaPlace(govs, '82-djerba')).toMatchObject({ name_ar: 'جربة', name_fr: 'Djerba' })
    expect(wilayaPlace(govs, '82')?.name_ar).toBe('مدنين')
    expect(wilayaPlace(govs, '99')).toBeNull()
  })

  it('جربة ← «جزيرة جربة» (1,08)، ومدنين ← قابس (0,99) كيما ملفّو', () => {
    expect(regionOf(P, '82-djerba')).toMatchObject({ code: 'djerba', factor: 1.08 })
    expect(regionOf(P, '82').code).toBe('gabes')
    const djerba = computeHasiba(house({ wilaya: '82-djerba' }), P, VAT)
    const medenine = computeHasiba(house({ wilaya: '82' }), P, VAT)
    expect(djerba.ttc.total).toBeGreaterThan(medenine.ttc.total)
  })

  it('إعداد محفوظ قبل جربة (موش فيه الخانة): جربة تاخذ جهتها من الملفّ، والباقي ما يتبدّلش', () => {
    const { ['82-djerba']: _djerba, ...stored } = P.wilayas
    const params = normalizeParams({ ...P, wilayas: { ...stored, 82: 'gabes', 11: 'sfax' } })
    expect(params.wilayas['82-djerba']).toBe('djerba')
    expect(params.wilayas['82']).toBe('gabes')
    expect(params.wilayas['11']).toBe('sfax')
    // الإدارة بدّلتها: تقعد كيما بدّلتها
    expect(normalizeParams({ ...P, wilayas: { ...P.wilayas, '82-djerba': 'gabes' } }).wilayas['82-djerba']).toBe('gabes')
  })

  it('الاختيار يتقرا من العنوان ويرجع، والكود الغالط يتنحّى', () => {
    const c = choicesFromRecord({ h_wil: '82-djerba' }, P)
    expect(c.wilaya).toBe('82-djerba')
    expect(choicesToQuery(c)).toContainEqual(['h_wil', '82-djerba'])
    expect(choicesFromRecord({ h_wil: '82-zarzis' }, P).wilaya).toBe('')
    expect(choicesFromRecord({ h_wil: 'djerba' }, P).wilaya).toBe('')
    expect(cleanEstimateChoices({ h_wil: '82-djerba' })).toEqual({ h_wil: '82-djerba' })
  })

  it('الطلب والإدارة ياخذو الولاية الحقيقية: جربة ← مدنين (82)', () => {
    expect(governorateOfWilaya('82-djerba')).toBe('82')
    expect(governorateOfWilaya('61')).toBe('61')
    expect(read('app/[locale]/client/(espace)/demandes/nouvelle/page.tsx')).toContain('governorateOfWilaya(estimate.hasiba.choices.wilaya)')
    expect(read('lib/actions/hasiba.ts')).toContain('isWilayaCode(m[1])')
    expect(read('app/[locale]/admin/hasiba/page.tsx')).toContain('wilayaChoices(governorates).map')
    for (const file of ['app/[locale]/simulateur/simulateur-view.tsx', 'app/[locale]/simulateur/imprimer/page.tsx', 'app/[locale]/admin/demandes/[id]/page.tsx'])
      expect(read(file)).toContain('wilayaPlace(')
  })
})

describe('دليل الشركات: شركات جربة تحت «جزيرة جربة» (05/12/2026: «باهي صلّحها، سجل وانشر»)', () => {
  it('شركة في جربة برك (حومة السوق، ميدون…) ← جزيرة جربة وحدها', () => {
    expect(directoryRegions(P, '82', 'SSB Construction Djerba نهج مغراوة، 4116 جربة ميدون')).toEqual(['djerba'])
    expect(directoryRegions(P, '82', 'شركة البناء حومة السوق')).toEqual(['djerba'])
    expect(directoryRegions(P, '82', 'Matériaux Midoun')).toEqual(['djerba'])
  })

  it('جرجيس وفرع في جربة ← الجهتين', () => {
    expect(directoryRegions(P, '82', 'Zarzis Béton & Djerba جرجيس 4170 وفرع جزيرة جربة، مدنين').sort()).toEqual(['djerba', 'gabes'])
  })

  it('مدنين بلا جربة، ولايات أخرى، وبلا ولاية: كيف قبل', () => {
    expect(directoryRegions(P, '82', 'مواد بناء بن قردان')).toEqual(['gabes'])
    expect(directoryRegions(P, '61', 'Djerba Matériaux, Sfax')).toEqual(['sfax'])
    expect(directoryRegions(P, null, 'جربة')).toEqual([])
  })

  it('الإدارة ربطت جربة بقابس: جهة وحدة، بلا تكرار', () => {
    const params = normalizeParams({ ...P, wilayas: { ...P.wilayas, '82-djerba': 'gabes' } })
    expect(directoryRegions(params, '82', 'جرجيس وجربة')).toEqual(['gabes'])
  })

  it('الصفحة والفلتر يخدمو بقائمة جهات', () => {
    expect(read('app/[locale]/annuaire/page.tsx')).toContain('directoryRegions(hasiba.params, e.governorate_code')
    // التصميم الجديد (07/12/2026): الجهة في نفس قائمة الولاية (r:<الجهة>)، والبطاقة تحمل جهاتها (data-reg)
    expect(read('app/[locale]/annuaire/page.tsx')).toContain('data-reg={c.regions.join(\' \')}')
    expect(read('components/ds/annuaire/AnnuaireFilter.tsx')).toContain("(c.dataset.reg ?? '').split(' ').includes(S.w.slice(2))")
  })
})

describe('السمال الفيلانت (سيف 23/12/2026: «زيد السمال الفيلانت»)', () => {
  const total = (foundation: HasibaInput['foundation'], params = P) => computeHasiba(house({ foundation, walls: 'briques' }), params, VAT)

  it('اختيار ثالث بين المنعزلة والفرش، باسمو في اللغتين وعلى البطاقة القصيرة', () => {
    expect([...FOUNDATIONS]).toEqual(['semelles', 'filante', 'radier'])
    expect(ar.hasiba.foundationOpts.filante.name).toBe('أساسات شريطية (Semelle filante)')
    expect(fr.hasiba.foundationOpts.filante.name).toBe('Semelles filantes')
    for (const locale of ['ar', 'fr'] as const) for (const f of FOUNDATIONS) expect(simStepsText(locale).short.foundation[f]).toBeTruthy()
  })

  it('أسوامو هو (100 م²، بلا أداء): فيلانت 159 747 وفرش 166 050 كي المنعزلة 149 747 — الزيادة على الهيكل برك', () => {
    const ht = (foundation: HasibaInput['foundation']) => computeHasiba(house({ foundation, area: 100, walls: 'briques' }), P, VAT).ht.total
    expect(ht('filante') - ht('semelles')).toBeCloseTo(10_000, 1)
    expect(Math.trunc(149_747.899 + ht('filante') - ht('semelles'))).toBe(159_747)
    expect(Math.trunc(149_747.899 + ht('radier') - ht('semelles'))).toBe(166_050)
    const dearer = total('filante', { ...P, go: { ...P.go, filante: 10 } })
    expect(dearer.ttc.p1 - total('semelles').ttc.p1).toBe(10 * 120)
    expect(dearer.ttc.p2).toBe(total('semelles').ttc.p2)
    expect(total('semelles', { ...P, go: { ...P.go, filante: 10 } }).ttc).toEqual(total('semelles').ttc)
  })

  it('بالبلوك بلا زيادة: داخلة في سومو (سيف 23/12/2026)؛ الفرش يقعد بزيادتو', () => {
    const bloc = (foundation: HasibaInput['foundation'], params = P) => computeHasiba(house({ foundation, area: 100, walls: 'blocs' }), params, VAT, -5)
    expect(bloc('filante').ttc).toEqual(bloc('semelles').ttc)
    expect(bloc('filante', { ...P, go: { ...P.go, filante: 500 } }).ht).toEqual(bloc('semelles').ht)
    expect(bloc('radier').ht.p1).toBeGreaterThan(bloc('filante').ht.p1)
  })

  it('الحديد والخرسانة بنسبها هي من الإدارة', () => {
    const own = { ...P, quantities: { ...P.quantities, steelFilante: 50, concreteFilante: 0.6 } }
    expect(total('filante', own).quantities).toMatchObject({ steelTons: 6, concreteM3: 72 })
    expect(total('radier', own).quantities).toEqual(total('radier').quantities)
  })

  it('إعداد محفوظ من قبل (بلا الخانات الجديدة) يخدم: ياخذ قيمة الملفّ وما يمسّش أسوام الإدارة', () => {
    const { filante: _f, ...go } = { ...P.go, base: 700 }
    const { steelFilante: _s, concreteFilante: _c, ...quantities } = P.quantities
    const saved = normalizeParams({ ...P, go, quantities })
    expect(saved.go).toEqual({ ...P.go, base: 700 })
    expect(saved.quantities).toEqual(P.quantities)
  })

  it('نسخة قديمة في الحافظة ما تحسبش الهيكل بصفر: الأرقام تتكمّل بعد القراءة منها', () => {
    const { filante: _f, ...go } = P.go
    const stale = { ...P, go } as unknown as typeof P
    expect(total('filante', normalizeParams(stale)).ttc.p1).toBe(82_440 + 119 * 120)
    expect(read('lib/public-cache.ts')).toContain('params: normalizeParams(config.params)')
  })

  it('الاختيار يتقرا من العنوان ويرجع ليه، ويتحفظ مع المطلب', () => {
    const c = choicesFromRecord({ h_set: '1', h_fnd: 'filante' }, P)
    expect(c.foundation).toBe('filante')
    expect(choicesToQuery(c)).toContainEqual(['h_fnd', 'filante'])
  })
})
