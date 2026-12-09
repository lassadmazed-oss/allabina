import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PASSWORD_MIN, citizenCanUpload, citizenVisibleHistory, isPhoneAlias, normalizePhone, phoneAlias, type HistoryRow } from '@/lib/citizens'
import { citizenNext } from '@/lib/form'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { AREA_MAX, AREA_MIN, FLOORS_MAX, HOUSING_TYPES, PUBLIC_STAGES, STAGES, STAGE_PARTS, canSimulate, cleanInput, simulate, stageReady, type SimOption, type SimParams, type Stage } from '@/lib/simulator'

/**
 * المرحلة 4 — بوّابة المواطن: كرّاس الشروط §2.1 · §6 · §9 والسيناريوهات
 * 13 («Le citoyen peut effectuer une simulation»)، 14 («déposer et suivre
 * une demande») و15 (الفصل بين الفضاءات).
 */

const SQL = readFileSync('supabase/migrations/20261118110000_portail_citoyen.sql', 'utf8')
const PORTAL = readFileSync('lib/actions/citizen-portal.ts', 'utf8')
/** «الإعدادات» (08/12/2026): معطياتي وكلمة السرّ من فضاء الحريف — بدّلو saveMyProfileAction وchangeMyPasswordAction */
const ACCOUNT = readFileSync('lib/actions/citizen-account.ts', 'utf8')
const ACCOUNT_HELPERS = readFileSync('lib/citizen-account.ts', 'utf8')
const STAFF = readFileSync('lib/actions/citizens.ts', 'utf8')
const CODES = readFileSync('lib/account-codes.ts', 'utf8')

const walk = (dir: string, out: string[] = []): string[] => {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p.replace(/\\/g, '/'))
  }
  return out
}

/** جسم عملية من ملفّها: من «export async function» إلى العملية التي بعدها */
const bodyOf = (source: string, name: string): string => {
  const start = source.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = source.indexOf('\nexport ', start + 10)
  return source.slice(start, next === -1 ? undefined : next)
}

// ───────────────────────────────────────────────── المحاكي

const OPTIONS: SimOption[] = [
  { code: 'chambres', name_ar: 'غرف', name_fr: 'Chambres', input: 'count', mode: 'per_unit', bucket: 'finitions', amount: 1500, included: 2, max_count: 10 },
  { code: 'isolation', name_ar: 'عزل', name_fr: 'Isolation', input: 'toggle', mode: 'per_m2', bucket: 'second_oeuvre', amount: 40, included: 0, max_count: 1 },
  { code: 'chauffe-eau', name_ar: 'سخّان', name_fr: 'Chauffe-eau', input: 'toggle', mode: 'fixed', bucket: 'extras', amount: 2500, included: 0, max_count: 1 },
]

const PARAMS: SimParams = {
  // سعر المتر لكلّ قسم — شاملٌ الموادّ واليد العاملة
  rates: { gros_oeuvre_m2: 600, second_oeuvre_m2: 300, finitions_m2: 400 },
  typeFactor: 1,
  floorExtraRate: 10,
  marginRate: 10,
  options: OPTIONS,
}
const run = (area: number, floors: number, stage: Stage, choices: Record<string, number> = {}, params: SimParams = PARAMS) => simulate({ area, floors, stage, choices }, params)

describe('المحاكي: حسابٌ يُتحقَّق منه باليد (§6 · السيناريو 13)', () => {
  it('120 م² بطابق واحد، تشطيب كامل، بلا خيارات: مساحة × سعر المتر، قسماً قسماً', () => {
    const r = run(120, 1, 'fini')
    expect(r.gros_oeuvre).toBe(72000)
    expect(r.second_oeuvre).toBe(36000)
    expect(r.finitions).toBe(48000)
    expect(r.extras).toBe(0)
    expect(r.total).toBe(156000)
    expect(r.perM2).toBe(1300)
    expect(r.optionLines).toEqual([])
  })

  it('المراحل تتراكم: الأشغال الكبرى، ثمّ معها الثانوية، ثمّ معها التشطيبات', () => {
    expect(STAGES).toEqual(['gros_oeuvre', 'semi_fini', 'fini'])
    const go = run(120, 1, 'gros_oeuvre')
    expect([go.gros_oeuvre, go.second_oeuvre, go.finitions, go.total]).toEqual([72000, 0, 0, 72000])
    const semi = run(120, 1, 'semi_fini')
    expect([semi.gros_oeuvre, semi.second_oeuvre, semi.finitions, semi.total]).toEqual([72000, 36000, 0, 108000])
    expect(run(120, 1, 'fini').total).toBe(156000)
    expect(STAGE_PARTS.fini).toEqual([...STAGE_PARTS.semi_fini, 'finitions'])
  })

  it('«نجّم نشوف لحدّ الأشغال الكبرى قدّاش»: النتيجة تحمل المراحل الثلاث، أيّاً كان الاختيار', () => {
    for (const stage of STAGES) {
      const r = run(120, 1, stage)
      expect(r.stages.map((x) => [x.stage, x.total])).toEqual([
        ['gros_oeuvre', 72000],
        ['semi_fini', 108000],
        ['fini', 156000],
      ])
      // المرحلة المختارة في السلّم = مجموع النتيجة نفسه
      expect(r.stages.find((x) => x.stage === stage)).toMatchObject({ total: r.total, low: r.low, high: r.high, perM2: r.perM2 })
    }
  })

  it('لا سطر لليد العاملة وحدها: الأسعار شاملة', () => {
    const r = run(120, 1, 'fini')
    expect('labor' in r).toBe(false)
    expect(Object.keys(PARAMS.rates)).toEqual(['gros_oeuvre_m2', 'second_oeuvre_m2', 'finitions_m2'])
    const page = readFileSync('app/[locale]/simulateur/simulateur-view.tsx', 'utf8')
    expect(page).not.toMatch(/t\.sim\.labor\b/)
    expect(page).toContain('t.sim.laborIncluded')
    expect(ar.sim.laborIncluded).toContain('اليد العاملة')
  })

  it('المجموع = مجموع ما يدخل المرحلة، دائماً', () => {
    for (const area of [20, 57.5, 120, 333.33, 1000]) {
      for (const floors of [1, 2, 5]) {
        for (const stage of STAGES) {
          const r = run(area, floors, stage, { chambres: 5, isolation: 1, 'chauffe-eau': 1 })
          const sum = Math.round((r.gros_oeuvre + r.second_oeuvre + r.finitions + r.extras) * 1000) / 1000
          expect(r.total, `${area} م² × ${floors} · ${stage}`).toBe(sum)
        }
      }
    }
  })

  it('النتيجة مدىً حول المجموع بهامش التقدير (§6.3: «indicatif»)', () => {
    const r = run(120, 1, 'fini')
    expect(r.low).toBe(140400)
    expect(r.high).toBe(171600)
    expect(run(120, 1, 'fini', {}, { ...PARAMS, marginRate: 0 }).low).toBe(156000)
  })

  it('كلّ طابق فوق الأرضي يزيد الأشغال الكبرى وحدها بالنسبة المعلَنة', () => {
    const one = run(100, 1, 'fini')
    const three = run(100, 3, 'fini')
    expect(one.gros_oeuvre).toBe(60000)
    expect(three.gros_oeuvre).toBe(72000)
    expect(three.second_oeuvre).toBe(one.second_oeuvre)
    expect(three.finitions).toBe(one.finitions)
  })

  it('العدّاد يحسب ما فوق المتضمَّن فقط؛ وأقلّ من المتضمَّن لا يُنقص شيئاً', () => {
    const base = run(100, 1, 'fini', { chambres: 2 })
    const four = run(100, 1, 'fini', { chambres: 4 })
    const oneRoom = run(100, 1, 'fini', { chambres: 1 })
    expect(four.finitions - base.finitions).toBe(3000)
    expect(four.optionLines).toEqual([expect.objectContaining({ code: 'chambres', quantity: 2, amount: 3000 })])
    expect(oneRoom.finitions).toBe(base.finitions)
  })

  it('خيارُ قسمٍ لم تبلغه المرحلة لا يُحسب؛ والتكميلي يُحسب في كلّ مرحلة', () => {
    // الغرف في التشطيبات، العزل في الأشغال الثانوية، السخّان تكميلي
    const go = run(100, 1, 'gros_oeuvre', { chambres: 4, isolation: 1, 'chauffe-eau': 1 })
    expect(go.optionLines.map((l) => l.code)).toEqual(['chauffe-eau'])
    expect(go.total).toBe(60000 + 2500)
    const semi = run(100, 1, 'semi_fini', { chambres: 4, isolation: 1, 'chauffe-eau': 1 })
    expect(semi.optionLines.map((l) => l.code)).toEqual(['isolation', 'chauffe-eau'])
    expect(semi.second_oeuvre).toBe(30000 + 4000)
    expect(semi.extras).toBe(2500)
  })

  it('معامل نوع السكن يُضرب في كلفة المتر', () => {
    const r = run(100, 1, 'fini', {}, { ...PARAMS, typeFactor: 1.1 })
    expect(r.gros_oeuvre).toBe(66000)
    expect(r.finitions).toBe(44000)
  })

  it('لا كسور عائمة: المبالغ بالملّيم', () => {
    const r = run(33.33, 2, 'fini', { isolation: 1 }, { ...PARAMS, rates: { gros_oeuvre_m2: 412.345, second_oeuvre_m2: 251.1, finitions_m2: 199.999 } })
    for (const v of [r.gros_oeuvre, r.second_oeuvre, r.finitions, r.extras, r.total, r.low, r.high, r.perM2, ...r.stages.flatMap((x) => [x.total, x.low, x.high, x.perM2])]) {
      expect(Math.abs(v * 1000 - Math.round(v * 1000)), String(v)).toBeLessThan(1e-6)
    }
  })
})

describe('المحاكي: المدخلات لا تُصدَّق', () => {
  it('المساحة والطوابق في حدودها، وإلّا لا حساب', () => {
    expect(cleanInput({ area: String(AREA_MIN - 1), floors: '1', choices: {} }, OPTIONS)).toBeNull()
    expect(cleanInput({ area: String(AREA_MAX + 1), floors: '1', choices: {} }, OPTIONS)).toBeNull()
    expect(cleanInput({ area: '120', floors: '0', choices: {} }, OPTIONS)).toBeNull()
    expect(cleanInput({ area: '120', floors: String(FLOORS_MAX + 1), choices: {} }, OPTIONS)).toBeNull()
    expect(cleanInput({ area: 'abc', floors: '1', choices: {} }, OPTIONS)).toBeNull()
    expect(cleanInput({ area: '120,5', floors: '2', choices: {} }, OPTIONS)).toMatchObject({ area: 120.5, floors: 2 })
  })

  it('العدّاد يُضبط بين الصفر وحدّه الأقصى؛ والفارغ = المتضمَّن', () => {
    expect(cleanInput({ area: '100', floors: '1', choices: { chambres: '99' } }, OPTIONS)?.choices.chambres).toBe(10)
    expect(cleanInput({ area: '100', floors: '1', choices: { chambres: '-4' } }, OPTIONS)?.choices.chambres).toBe(0)
    expect(cleanInput({ area: '100', floors: '1', choices: {} }, OPTIONS)?.choices.chambres).toBe(2)
  })

  it('خيارٌ غير موجود في الإعدادات يُهمَل', () => {
    const input = cleanInput({ area: '100', floors: '1', choices: { piscine: 'on', isolation: 'on' } }, OPTIONS)
    expect(input?.choices).toEqual({ chambres: 2, isolation: 1 })
  })

  it('نصّ التلميح يقول نفس الحدود التي في الشفرة', () => {
    expect(AREA_MIN).toBeLessThanOrEqual(50)
    expect(AREA_MAX).toBeGreaterThanOrEqual(300)
    expect(ar.sim.areaHint).toContain('50')
    expect(ar.sim.areaHint).toContain('300')
  })
})

describe('المحاكي لا يُري المواطن رقماً قبل النشر', () => {
  it('غير منشور، أو أشغال كبرى بلا سعر ← لا نتيجة', () => {
    expect(canSimulate(false, PARAMS.rates)).toBe(false)
    expect(canSimulate(true, null)).toBe(false)
    expect(canSimulate(true, { ...PARAMS.rates, gros_oeuvre_m2: 0 })).toBe(false)
    expect(canSimulate(true, PARAMS.rates)).toBe(true)
  })

  it('مرحلةٌ ينقصها سعر قسمٍ لا تُعرض، والنشر يطلب القسمين المعروضين', () => {
    expect(stageReady('fini', PARAMS.rates)).toBe(true)
    expect(stageReady('fini', { ...PARAMS.rates, finitions_m2: 0 })).toBe(false)
    expect(stageReady('semi_fini', { ...PARAMS.rates, finitions_m2: 0 })).toBe(true)
    expect(stageReady('semi_fini', { ...PARAMS.rates, second_oeuvre_m2: 0 })).toBe(false)
    const actions = readFileSync('lib/actions/simulator.ts', 'utf8')
    // سعر التشطيبات لم يعد شرطاً للنشر: التشطيبات لا تُسعَّر للعموم
    expect(bodyOf(actions, 'publishSimulatorAction')).toContain("stageReady('semi_fini', config.rates)")
    expect(actions).not.toContain("stageReady('fini'")
    // ولا يُمحى الرقم المحفوظ حين لا يرسله النموذج
    expect(bodyOf(actions, 'saveSimulatorRatesAction')).toContain("str(form, 'rate_fi') === '' ? config.typedRates.finitions_m2")
  })

  /**
   * «تشطيب كامل ما نظهرهولوش، على خاطر مربوط بالشوا اللي مش يعملو … قبل ما يختار شنوّة اللي مش
   * يدخل لدارو ما نجّموش نحسبو له الكو الكلّي» (صاحب المشروع، 19/11/2026).
   */
  it('المواطن يرى مرحلتين: الأشغال الكبرى ونصف جاهز — «تشطيب كامل» لا يُعرض ولا يُطلب', () => {
    expect([...PUBLIC_STAGES]).toEqual(['gros_oeuvre', 'semi_fini'])
    const data = readFileSync('lib/simulator-data.ts', 'utf8')
    expect(data).toContain('PUBLIC_STAGES.filter((stage) => stageReady(stage, config.rates))')
    // رابط قديم يحمل «fini» لا ينكسر: يُحسب إلى أتمّ مرحلة معروضة
    expect(data).toContain("asked === '' || asked === 'fini' ? ready[ready.length - 1]")
    // الصفحات تقرأ المراحل من نفس الدالّة، ولا واحدة تكتب «fini»
    for (const page of ['app/[locale]/simulateur/simulateur-view.tsx', 'app/[locale]/modeles/[slug]/page.tsx', 'app/[locale]/methodes/page.tsx', 'app/[locale]/admin/simulateur/page.tsx']) {
      expect(readFileSync(page, 'utf8'), page).not.toMatch(/['"]fini['"]/)
    }
    // ولوحة الحريف لا تعرض تقديراً قياسياً للتشطيب بجانب اختياراته
    const board = readFileSync('components/BoardView.tsx', 'utf8')
    expect(board).not.toContain('standardFini')
    expect((ar as unknown as { choices: Record<string, string> }).choices.standardNote).toBeUndefined()
  })

  it('المحاكي والاختيارات مربوطان: النتيجة تأخذه إلى «اختر ما يدخل دارك» بمعطيات داره', () => {
    const page = readFileSync('app/[locale]/simulateur/simulateur-view.tsx', 'utf8')
    // التصميم (07/12/2026): خطوة «التشطيبات» في الشريط (و«التالي: التشطيبات» في المحلّ) يبعثو نفس الفورم المخبّي
    // (form="sim-choices"); الدار: فعل واحد «ابعث مطلبك توّا» (صاحب المشروع 08/12/2026)
    expect(page).toContain("{nextFinish('sim-shop-choices-button')}")
    expect(page).toContain('<button className="wz-next" type="submit" form="sim-choices" id={id}>')
    // مسار واحد (21/11/2026): نفس الزرّ للحريف (لوحته) وللزائر (متصفّحه إلى أن يعمل حسابه)
    expect(page).toContain('<form id="sim-choices" action={startChoicesAction} hidden>')
    expect(page).toContain('{ housing_type: run.type, area_m2: String(run.input.area)')
    expect(page).toContain('...(run.method ? { construction_method: run.method.code } : {}),')
    // أوديت 05/12/2026: اختيارات الحاسبة تمشي مع داره للوحة
    expect(page).toContain('...Object.fromEntries(runQuery(run)) }')
    expect(page).toContain('<input type="hidden" name="then" value="choix" />')
    // العودة بعد الحفظ: الكاتالوج أو اللوحة — لا عنوان من النموذج
    const boardActions = readFileSync('lib/actions/board.ts', 'utf8')
    expect(boardActions).toContain("str(form, 'then') === 'choix' ? `/${locale}/choix` : page")
    expect(boardActions).toContain("if (session?.citizenId) return saveBoardAction(form)")
    for (const dict of [ar, fr]) {
      expect(dict.journey.nextLabel && dict.journey.nextChoices).toBeTruthy()
      // 23/11/2026: «ابعث مطلبك توّا» أوّلاً، و«اختار التشطيبات قبل» اختيارية — كلّ واحدة بشرحها
      expect(dict.journey.sendNowBody && dict.journey.choicesFirstBody).toBeTruthy()
    }
    // ما يُعرض مجموعاً في المحاكي هو تقدير المرحلة، لا الكلفة الكلّية للدار
    expect(ar.sim.total).toContain('المرحلة')
  })

  it('مراحل الإنجاز وأنواع السكن: نفس القوائم في الشفرة وفي قيود القاعدة', () => {
    const stages = readFileSync('supabase/migrations/20261121090000_simulateur_etapes.sql', 'utf8')
    expect(stages).toContain("check (completion_stage in ('gros_oeuvre', 'semi_fini', 'fini'))")
    const list = "check (housing_type in ('maison', 'villa', 'duplex', 'appartement', 'autre'))"
    expect(stages.split(list).length - 1).toBe(5)
    expect([...HOUSING_TYPES]).toEqual(['maison', 'villa', 'duplex', 'appartement', 'autre'])
    for (const type of HOUSING_TYPES) expect((ar.requests.types as Record<string, string>)[type], type).toBeTruthy()
    // القسمة لا تبدّل المجموع الذي أكّده صاحب المشروع
    expect(stages).toMatch(/set gros_oeuvre_m2 = 650, second_oeuvre_m2 = 340, finitions_m2 = 410/)
    expect(650 + 340 + 410).toBe(1400)
  })

  it('الترحيل يزرع الهيكل بلا أرقام وغير منشور: لا رقم تجربة يصل الإنتاج', () => {
    expect(SQL).toMatch(/published boolean not null default false/)
    expect(SQL).toMatch(/insert into simulator_rates \(finishing_level_code\)\s+select code from finishing_levels/)
    // الخيارات تُزرع بلا عمود المبلغ: يبقى صفراً حتّى تكتبه الإدارة
    expect(SQL).toMatch(/insert into simulator_options \(code, name_ar, name_fr, input, mode, bucket, included, max_count, sort\)/)
  })

  it('والحساب المحفوظ يُعاد على الخادم: لا مجموع يُقرأ من النموذج', () => {
    const body = bodyOf(PORTAL, 'saveSimulationAction')
    expect(body).toContain('await runSimulation(')
    expect(body).not.toMatch(/form\.get\('(total|result|low|high)'\)/)
    expect(body).not.toMatch(/str\(form, '(total|result|low|high)'\)/)
  })

  it('ولا رقم مكتوب في البرنامج: الصفحة العمومية تقرأ الإعدادات', () => {
    const page = readFileSync('app/[locale]/simulateur/simulateur-view.tsx', 'utf8')
    expect(page).toContain('getSimulatorConfig()')
    expect(page).toContain('runSimulation(')
    expect(page).not.toMatch(/'use client'/)
  })
})

// ───────────────────────────────────────────────── الحساب بلا SMS

describe('دخول المواطن: رقم هاتف وكلمة سرّ، بلا SMS (قرار 17/11/2026)', () => {
  it('العنوان الداخلي مشتقّ من الرقم، على نطاق لا يُرسَل إليه بريد', () => {
    expect(phoneAlias('20111222')).toBe('tn20111222@citoyen.labina.invalid')
    expect(isPhoneAlias(phoneAlias('20111222'))).toBe(true)
    expect(isPhoneAlias('direction@labina.test')).toBe(false)
    expect(isPhoneAlias(null)).toBe(false)
  })

  it('نفس الرقم مهما كُتب ← نفس الحساب', () => {
    const forms = ['20 111 222', '+216 20 111 222', '0021620111222', '٢٠١١١٢٢٢']
    expect(new Set(forms.map((f) => phoneAlias(normalizePhone(f) ?? ''))).size).toBe(1)
  })

  it('كلمة السرّ ثمانية حروف على الأقلّ، في النموذج وفي الخادم', () => {
    expect(PASSWORD_MIN).toBe(8)
    for (const name of ['citizenSignupAction', 'redeemCodeAction']) {
      expect(bodyOf(PORTAL, name), name).toContain('password.length < PASSWORD_MIN')
    }
    expect(bodyOf(ACCOUNT, 'setMyPasswordAction')).toContain('password.length < PASSWORD_LIMITS.min')
    expect(ACCOUNT_HELPERS).toContain('PASSWORD_LIMITS = { min: 8,')
  })

  it('كود SMS (قرار 23/11/2026) يمرّ من وحدتنا وحدها: لا مكتبة رسائل، ولا كود يبعثه Supabase', () => {
    // صاحب المشروع رجع للـSMS: «حتّى أنا نمشي في الـSMS … يخدم على WinSMS». الإرسال طلب HTTP من
    // lib/phone-codes.ts (بحدوده وسجلّه)، لا مكتبة تُضاف؛ وكلمة السرّ تبقى باباً ثانياً لمن عنده واحدة
    const pkg = readFileSync('package.json', 'utf8')
    expect(pkg).not.toMatch(/twilio|winsms|vonage|messagebird|sms/i)
    for (const f of walk('lib')) {
      const src = readFileSync(f, 'utf8')
      // Supabase لا يبعث أكواداً بنفسه: لا مزوّد عنده، ولا حدود ولا سجلّ لنا عليه
      expect(src, f).not.toMatch(/signInWithOtp/)
      // والجلسة بعد التثبّت من كودنا تُفتح في مكان واحد
      if (!f.replace(/\\/g, '/').endsWith('lib/phone-login.ts')) expect(src, f).not.toMatch(/verifyOtp/)
    }
  })

  it('بعد الدخول: المواطن إلى فضائه أو المحاكي، لا إلى عنوان يُملى عليه', () => {
    expect(citizenNext('/ar/simulateur?area=120&type=maison', 'ar')).toBe('/ar/simulateur?area=120&type=maison')
    expect(citizenNext('/ar/citoyen/demandes/nouvelle', 'ar')).toBe('/ar/citoyen/demandes/nouvelle')
    expect(citizenNext('/ar/admin', 'ar')).toBe('/ar/citoyen')
    expect(citizenNext('https://example.com', 'ar')).toBe('/ar/citoyen')
    expect(citizenNext('//example.com/ar/citoyen', 'ar')).toBe('/ar/citoyen')
    expect(citizenNext('/ar/citoyen//example.com', 'ar')).toBe('/ar/citoyen')
    expect(citizenNext('/ar/simulateurx', 'ar')).toBe('/ar/citoyen')
    expect(citizenNext('/fr/citoyen', 'ar')).toBe('/ar/citoyen')
    expect(citizenNext('', 'fr')).toBe('/fr/citoyen')
  })
})

describe('استرجاع كلمة السرّ: رمزٌ يمليه عون، لا رسالة', () => {
  it('الرمز لا يُخزَّن: بصمته فقط، بأجل وعدد محاولات', () => {
    const table = SQL.slice(SQL.indexOf('create table account_codes'), SQL.indexOf('create index account_codes_citizen_idx'))
    expect(table).toContain('code_hash text not null')
    expect(table).toContain('expires_at timestamptz not null')
    expect(table).toContain('attempts smallint')
    expect(table).not.toMatch(/\bcode text\b/)
    expect(CODES).toContain("createHash('sha256')")
    expect(CODES).toContain('timingSafeEqual')
    expect(CODES).toMatch(/CODE_TTL_HOURS = 24/)
    expect(CODES).toMatch(/CODE_MAX_ATTEMPTS = 5/)
  })

  it('رمز من مولّد آمن، ورمز جديد يُبطل ما قبله', () => {
    expect(CODES).toContain('randomInt(0, 100_000_000)')
    expect(CODES).not.toContain('Math.random')
    const issue = CODES.slice(CODES.indexOf('export async function issueCode'), CODES.indexOf('export async function consumeCode'))
    expect(issue.indexOf('used_at: now.toISOString()')).toBeGreaterThan(-1)
    expect(issue.indexOf('used_at: now.toISOString()')).toBeLessThan(issue.indexOf('.insert('))
  })

  it('يُستهلك مرّة واحدة: التحديث مشروط بأنّه لم يُستعمل', () => {
    const consume = CODES.slice(CODES.indexOf('export async function consumeCode'))
    expect(consume).toMatch(/\.update\(\{ used_at:[^}]+\}\)\s*\.eq\('id', row\.claimed_id\)\s*\.is\('used_at', null\)/)
  })

  it('العون يولّده بصلاحيته، وسجلّ التدقيق لا يحمل الرمز', () => {
    const body = bodyOf(STAFF, 'issueAccountCodeAction')
    expect(body).toContain("await requireStaff(locale, 'citizens.access')")
    const auditCall = body.slice(body.indexOf('await audit('), body.indexOf('revalidatePath'))
    expect(auditCall).toContain('after: { purpose }')
    expect(auditCall).not.toMatch(/issued|\.code/)
    // ولا يمرّ في عنوان: يرجع في حالة النموذج، لا في redirect
    expect(body).not.toMatch(/redirect\([^)]*code/)
  })

  it('الصفحة لا تكشف من له ملفّ: نفس الجواب لرقم معروف وغير معروف', () => {
    const request = bodyOf(PORTAL, 'requestPasswordResetAction')
    // تحويل واحد بعد الفحص، خارج شرط وجود الملفّ
    expect(request.match(/redirect\(done\)/g)?.length).toBe(1)
    // (بعدها شرح العملية الموالية: نقطع عنده)
    expect(request.slice(0, request.indexOf('\n/**')).trimEnd().endsWith('redirect(done)\n}')).toBe(true)
    const redeem = bodyOf(PORTAL, 'redeemCodeAction')
    expect(redeem).toMatch(/if \(!citizen\) return \{ error: 'account_code_invalid'/)
    expect(redeem).toMatch(/if \(!checked\.ok\) return \{ error: 'account_code_invalid'/)
  })

  it('رقمٌ له ملفّ لا يُنشأ له حساب من صفحة التسجيل: بلا SMS لا شيء يثبت صاحبه', () => {
    const signup = bodyOf(PORTAL, 'citizenSignupAction')
    expect(signup.indexOf("if (existing) return { error: 'phone_known'")).toBeGreaterThan(-1)
    expect(signup.indexOf("if (existing) return { error: 'phone_known'")).toBeLessThan(signup.indexOf('createCitizenUser('))
  })

  it('تبديل كلمة السرّ من الحساب يطلب الحالية', () => {
    const body = bodyOf(ACCOUNT, 'setMyPasswordAction')
    expect(body.indexOf('passwordMatches(')).toBeGreaterThan(-1)
    expect(body.indexOf('passwordMatches(')).toBeLessThan(body.indexOf('updateUserById('))
    // فحص الكلمة لا يُسقط جلسات المواطن الأخرى
    expect(ACCOUNT_HELPERS).toContain("signOut({ scope: 'local' })")
  })
})

// ───────────────────────────────────────────────── ملفّه هو، لا ملفّ غيره

describe('المواطن يرى ملفّه هو (السيناريو 14 · 15)', () => {
  const pages = walk('app/[locale]/citoyen/(espace)').filter((f) => f.endsWith('.tsx'))

  it('كلّ صفحة في فضائه تبدأ بـrequireCitizen', () => {
    expect(pages.length).toBeGreaterThanOrEqual(5)
    for (const f of pages) expect(readFileSync(f, 'utf8'), f).toContain('await requireCitizen(locale)')
  })

  it('كلّ قراءة لمعطياته مقيَّدة بمعرّف الملفّ القادم من الجلسة', () => {
    const OWNED = ['housing_requests', 'housing_simulations', 'financial_profiles']
    for (const f of pages) {
      const src = readFileSync(f, 'utf8')
      for (const table of OWNED) {
        for (const m of src.matchAll(new RegExp(`from\\('${table}'\\)[^\\n]*(?:\\n\\s+\\.[^\\n]*)*`, 'g'))) {
          expect(m[0], `${f}: ${table}`).toContain('session.citizenId')
        }
      }
      for (const m of src.matchAll(/from\('citizens'\)[^\n]*/g)) expect(m[0], f).toContain(".eq('id', session.citizenId)")
      for (const m of src.matchAll(/from\('notifications'\)[^\n]*/g)) expect(m[0], f).toContain(".eq('user_id', session.userId)")
    }
  })

  it('ولا عملية من عملياته تقرأ معرّف ملفّ من النموذج', () => {
    expect(PORTAL).not.toMatch(/str\(form, 'citizen_id'\)|form\.get\('citizen_id'\)/)
    for (const name of ['depositRequestAction', 'saveSimulationAction', 'submitComplementAction']) {
      expect(bodyOf(PORTAL, name), name).toContain('session.citizenId')
    }
    expect(ACCOUNT).not.toMatch(/str\(form, 'citizen_id'\)|form\.get\('citizen_id'\)/)
    expect(bodyOf(ACCOUNT, 'saveMyDetailsAction')).toContain('session.citizenId')
  })

  it('وثيقة تُرفع على مطلبه هو فقط، وما دام مفتوحاً', () => {
    const body = bodyOf(PORTAL, 'uploadMyDocumentAction')
    expect(body).toMatch(/\.eq\('id', requestId\)\.eq\('citizen_id', session\.citizenId\)/)
    expect(body.indexOf('citizenCanUpload(')).toBeLessThan(body.indexOf("storeFormFile('citizen'"))
    expect(citizenCanUpload('missing_documents')).toBe(true)
    expect(citizenCanUpload('refused')).toBe(false)
    expect(citizenCanUpload('completed')).toBe(false)
  })

  it('ملاحظات الإدارة على الملفّ لا تُقرأ في فضائه أصلاً', () => {
    for (const f of pages) {
      const src = readFileSync(f, 'utf8')
      expect(src, f).not.toMatch(/from\('citizens'\)\.select\('\*'\)/)
      expect(src, f).not.toMatch(/select\('[^']*\bnotes\b/)
      expect(src, f).not.toMatch(/assigned_to|decided_by/)
    }
  })

  it('وثائق المطلب: المواطن يفتح وثائق مطالبه هو، ومطلب غيره «غير موجود»', () => {
    const route = readFileSync('app/api/files/[kind]/[id]/route.ts', 'utf8')
    const block = route.slice(route.indexOf("if (kind === 'citizen')"), route.indexOf("if (kind === 'project')"))
    expect(block).toContain("const asOwner = !!session.citizenId")
    expect(block).toContain('owner !== session.citizenId')
    // المزوّد لا يمرّ: لا فرع له هنا
    expect(block).not.toContain("'supplier'")
  })
})

describe('تاريخ المطلب كما يراه المواطن', () => {
  const row = (over: Partial<HistoryRow>): HistoryRow => ({ id: 1, kind: 'status', from_status: null, to_status: 'new', note: null, created_at: '2026-11-17T10:00:00Z', ...over })

  it('الملاحظات الداخلية وسجلّ الاتّصالات للإدارة وحدها', () => {
    const visible = citizenVisibleHistory([
      row({ id: 1, kind: 'note', note: 'ملاحظة داخلية' }),
      row({ id: 2, kind: 'contact', note: 'اتّصلنا به' }),
      row({ id: 3, kind: 'status', to_status: 'under_study' }),
      row({ id: 4, kind: 'document', note: 'بطاقة التعريف' }),
    ])
    expect(visible.map((r) => r.id)).toEqual([3, 4])
  })

  it('ملاحظة تبديل الحالة تصله حين كُتبت له: وثائق ناقصة أو قرار', () => {
    const visible = citizenVisibleHistory([
      row({ id: 1, to_status: 'missing_documents', note: 'ينقص إثبات المداخيل' }),
      row({ id: 2, to_status: 'accepted_conditional', note: 'بشرط التمويل الذاتي' }),
      row({ id: 3, to_status: 'refused', note: 'السبب' }),
      row({ id: 4, to_status: 'pending_decision', note: 'رأي داخلي للمسؤول' }),
      row({ id: 5, to_status: 'under_study', note: 'يتابعه فلان' }),
    ])
    expect(visible.map((r) => r.note)).toEqual(['ينقص إثبات المداخيل', 'بشرط التمويل الذاتي', 'السبب', null, null])
  })

  it('وصفحة المتابعة تمرّ بهذا الفلتر، ولا تقرأ كاتب السطر', () => {
    const page = readFileSync('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx', 'utf8')
    expect(page).toContain('citizenVisibleHistory(')
    expect(page).not.toMatch(/author:|full_name/)
  })
})

describe('الإشعارات (§9 «Notifications»)', () => {
  it('الإشعار يُكتب مع تبديل الحالة، في نفس الدالّة', () => {
    const fn = SQL.slice(SQL.indexOf('create or replace function set_housing_request_status'), SQL.indexOf('-- ── البيانات المرجعية'))
    expect(fn).toContain('insert into application_history')
    expect(fn).toContain('insert into notifications')
    // المرجع والحالة فقط: نصّ القرار يُقرأ في صفحة المطلب، بعد فحص الجلسة
    expect(fn).toContain("jsonb_build_object('ref', r.ref, 'status', p_to)")
    expect(fn.slice(fn.indexOf('insert into notifications'))).not.toContain('p_note')
  })

  it('والمواطن بلا حساب لا يُكتب له إشعار', () => {
    expect(SQL).toMatch(/if v_user is not null then\s+insert into notifications/)
  })
})

describe('الجداول الجديدة مغلقة على المفتاح العمومي', () => {
  it('RLS مفعَّل على كلّ جدول، والصلاحيات مسحوبة', () => {
    const tables = [...SQL.matchAll(/^create table (\w+)/gm)].map((m) => m[1])
    expect(tables.length).toBe(8)
    for (const table of tables) expect(SQL, table).toContain(`alter table ${table} enable row level security;`)
    expect(SQL).toContain('revoke all on all tables in schema public from anon, authenticated;')
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })

  it('المحاكاة المحفوظة لا تُعدَّل: إعدادات الغد لا تبدّل محاكاة الأمس', () => {
    expect(SQL).toMatch(/create trigger housing_simulations_guard_trg before update on housing_simulations\s+for each row execute function append_only_guard\(\)/)
  })
})
