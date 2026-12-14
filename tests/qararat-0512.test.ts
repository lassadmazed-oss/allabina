import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CONSULT_STAGES, CONSULT_STARTS, CONSULT_STATUSES, consultQuery, readEstimate } from '@/lib/consultation'
import { FORM_LIMITS } from '@/lib/form-limit-rules'
import { HASIBA_DEFAULTS, normalizeParams, regionSpread } from '@/lib/hasiba'
import { ar } from '@/lib/i18n/ar'
import { fold } from '@/lib/search-fold'
import { fr } from '@/lib/i18n/fr'
import {
  ACCOUNT_PERSON_NOTIFICATION_KINDS,
  CLIENT_PERSON_NOTIFICATION_KINDS,
  MONEY_PERSON_NOTIFICATION_KINDS,
  PARTNER_NOTIFICATION_KINDS,
  PARTNER_PERSON_NOTIFICATION_KINDS,
  SITE_PERSON_NOTIFICATION_KINDS,
  STAFF_NOTIFICATION_KINDS,
  notificationLine,
} from '@/lib/notifications'

/**
 * قرارات التقرير (أوديت 05/12/2026) — صاحب المشروع جاوب: الرقم الكبير يقعد دون أداء؛ «نبدّلو الزوز اللولين برك»
 * («الأكثر طلباً» وSOPAL «الرائد»)؛ صفحات النماذج «من… إلى…» حسب الجهات؛ الدليل «نكتبوهم بالفرنسي»؛ وإضافات Gemini:
 * «بحث بالاسم في الدليل»، «سوم المتر تحت كلّ أرضية»، «احجز استشارة»؛ وزاد: «محيّنة وفق أسعار 2026».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const P = HASIBA_DEFAULTS

describe('«محيّنة وفق أسعار تونس 2026» وسوم المتر تحت كلّ أرضية', () => {
  it('العام والأسوام من الإعدادات، وإعداد قديم بلاهم ياخذهم من الأصل', () => {
    expect(P.pricesYear).toBe(2026)
    expect(P.floor).toEqual({ gres60Min: 35, gres60Max: 55, gres120Min: 65, gres120Max: 95, marbreMin: 80, marbreMax: 115 })
    const { pricesYear: _y, floor: _f, ...old } = P
    const n = normalizeParams(old)
    expect(n.pricesYear).toBe(2026)
    expect(n.floor).toEqual(P.floor)
    expect(normalizeParams({ ...P, pricesYear: 'x' }).pricesYear).toBe(2026)
  })

  it('الإدارة: العام كامل، و«من» ما يفوتش «إلى»', () => {
    const action = read('lib/actions/hasiba.ts')
    expect(action).toContain("throw new Invalid('pricesYear')")
    expect(action).toContain('if (floor[`${key}Min`] > floor[`${key}Max`]) throw new Invalid(`floor.${key}Min`)')
    expect(ar.err.hasiba_year).toBeTruthy()
    expect(ar.err.hasiba_floor).toBeTruthy()
  })

  it('الجملة فيها العام، معزول (رقم ما ينقلبش)، في الحاسبة، /prix والطباعة', () => {
    expect(ar.hasiba.pricesUpdated).toBe('محيّنة وفق أسعار تونس {year}')
    expect(fr.hasiba.pricesUpdated).toContain('{year}')
    expect(read('components/HasibaForm.tsx')).toContain("isolateNumbers(h.pricesUpdated.replace('{year}', String(params.pricesYear)))")
    expect(read('app/[locale]/prix/page.tsx')).toContain('prix-year')
    expect(read('app/[locale]/simulateur/imprimer/page.tsx')).toContain('pricesUpdated')
  })

  it('السوم تحت كلّ أرضية «من – إلى» معزول، للعرض برك (ما يدخلش في الحساب)', () => {
    const form = read('components/HasibaForm.tsx')
    expect(form).toContain('`${isolateNumbers(`${formatQuantity(params.floor[`${x}Min`])} – ${formatQuantity(params.floor[`${x}Max`])}`)} ${h.dtPerM2}`')
    expect(read('lib/hasiba.ts').split('export function computeHasiba')[1]).not.toContain('.floor.')
  })
})

describe('الإدّعاءات المنقولة: «نبدّلو الزوز اللولين برك»', () => {
  it('«الأكثر طلباً» ← «متوسّط»', () => {
    expect(ar.hasiba.presets.mod120.tag).toBe('متوسّط')
    expect(JSON.stringify(ar)).not.toContain('الأكثر طلب')
    expect(JSON.stringify(fr)).not.toMatch(/plus demandé/i)
  })

  it('SOPAL «الرائد» ← «حنفيات وسباكة»، و«محضر معاينة غرفة بغرفة» يقعد', () => {
    const sql = read('supabase/migrations/20270324090000_annuaire_fr.sql')
    expect(sql).toContain("set directory_badge_ar = 'حنفيات وسباكة'")
    expect(sql).toContain("where directory_badge_ar = 'الرائد في الحنفيات والسباكة'")
  })
})

describe('صفحات النماذج: «من… إلى…» حسب الجهات', () => {
  it('الأرخص والأغلى من الجهات المربوطة بولاية', () => {
    const s = regionSpread(P)
    expect(s?.low.region.code).toBe('kairouan')
    expect(s?.high.region.code).toBe('djerba')
    expect(s?.high.wilaya).toBe('82-djerba')
  })

  it('جهة وحدة ولّا نفس المعامل: بلا «من… إلى…»', () => {
    const one = normalizeParams({ ...P, wilayas: Object.fromEntries(Object.keys(P.wilayas).map((w) => [w, 'sfax'])) })
    expect(regionSpread(one)).toBeNull()
    const flat = normalizeParams({ ...P, regions: P.regions.map((r) => ({ ...r, factor: 1 })) })
    expect(regionSpread(flat)).toBeNull()
  })

  it('الصفحة تحسب بالجهتين وتقول علاش', () => {
    const page = read('app/[locale]/modeles/[slug]/page.tsx')
    expect(page).toContain('regionSpread(hasiba.params)')
    expect(page).toContain('model-regions')
    expect(ar.models.regionSpread).toContain('{low}')
    expect(ar.models.regionSpread).toContain('{high}')
  })
})

describe('الدليل بالفرنسي، والبحث بالاسم', () => {
  it('الترحيل يزيد برك: عمودين، والقيم الموجودة ما تتمسّش', () => {
    const sql = read('supabase/migrations/20270324090000_annuaire_fr.sql')
    expect(sql).toContain('directory_name_fr')
    expect(sql).toContain('directory_address_fr')
    expect(sql).not.toMatch(/\bdelete\b|\bdrop table\b/i)
    expect(sql).toContain('coalesce(')
  })

  it('الصفحة الفرنسية: الاسم والعنوان بالفرنسي، وكان ما فمّاش يرجع للعربي/الولاية', () => {
    const page = read('app/[locale]/annuaire/page.tsx')
    expect(page).toContain('e.name_fr ?? e.name')
    expect(page).toContain('e.address_fr')
  })

  it('البحث ما يفرّقش بين أ/ا، ة/ه، الشكل والحروف الفرنسية', () => {
    expect(fold('أحمد')).toBe(fold('احمد'))
    expect(fold('مَدْرَسَة')).toBe(fold('مدرسه'))
    expect(fold('Béton ÉLITE')).toBe('beton elite')
    expect(fold('إسمنت آجر')).toBe(fold('اسمنت اجر'))
    expect(read('app/[locale]/annuaire/page.tsx')).toContain('id="annuaire-search"')
    expect(read('components/ds/annuaire/AnnuaireFilter.tsx')).toContain('const words = fold(S.q)')
  })
})

describe('«احجز استشارة»', () => {
  const SQL = read('supabase/migrations/20270325090000_istichara.sql')
  const ACTION = read('lib/actions/consultation.ts')

  it('شاشة وحدها تحت الحاسبة، والزرّ تحت النتيجة بنفس المدخلات', () => {
    expect(read('components/HasibaResult.tsx')).toContain('id="h-consult" href={consultHref}')
    // التصميم (07/12/2026): الرابط تحت «التقدير المفصّل»، بنفس مدخلات التقدير
    // owner 10/12/2026: the gold button under the result, no fold
    expect(read('app/[locale]/simulateur/simulateur-view.tsx')).toContain('<Link className="wz-next sx-act" id="h-consult" href={`${path}/consultation?${query.toString()}`}>')
    const page = read('app/[locale]/simulateur/consultation/page.tsx')
    expect(page).toContain('return { ...NOINDEX, title: getDict(toLocale((await params).locale)).consult.title }')
    // + the optional pool's range (owner 14/12, tests/pool-estimate.test.ts)
    expect(page).toContain('<AmountWords amount={ok.result.low + poolIn.low}')
    expect(page).toContain('<AmountWords amount={ok.result.high + poolIn.high}')
    // الجواب فوق، والفورم يتخبّى بعد ما يوصل
    expect(page).toContain("const booked = one(sp.ok) === 'consult_booked'")
    expect(page).toContain('{!booked && (')
  })

  it('العنوان اللي يمشي مع الطلب: الأسماء المعروفة برك', () => {
    expect(consultQuery('kind=construction&type=maison&area=120&floors=1&stage=finitions&h_wil=82-djerba&opt_pool=1&ok=x&err=y&evil=1')).toBe(
      'kind=construction&type=maison&area=120&floors=1&stage=finitions&h_wil=82-djerba&opt_pool=1'
    )
    expect(consultQuery('area=' + '9'.repeat(50))).toBe('')
    expect(consultQuery('')).toBe('')
  })

  it('التقدير المسجّل يتقرا بحذر', () => {
    expect(readEstimate(null)).toBeNull()
    expect(readEstimate({ low: 1 })).toBeNull()
    const e = readEstimate({ type: 'maison', area: 120, floors: 1, stage: 'finitions', low: 100, high: 120, tax_mode: 'ht', query: 'area=120&evil=1', wilaya: '61' })
    expect(e?.query).toBe('area=120')
    expect(e?.method).toBeNull()
    expect(e?.tax_mode).toBe('ht')
  })

  it('الخادم يعاود يحسب التقدير؛ نفس حماية الفورمات؛ ولا SMS ولا إيميل للزائر', () => {
    expect(ACTION).toContain('await runSimulation(')
    expect(ACTION).toContain("if (str(form, 'company_url') !== '') redirect(done)")
    expect(ACTION).toContain('if (!(await humanCheck(form)))')
    expect(ACTION).toContain("await takeFormSlot('consultation')")
    expect(ACTION).not.toMatch(/from '@\/lib\/(sms|emails?|direct-email|notify-emails|email-core)'|queue_email|sendSms|sendEmail/)
    expect(SQL).not.toContain('queue_email')
    expect(FORM_LIMITS.consultation.perDay).toBeGreaterThan(FORM_LIMITS.consultation.perKey)
  })

  it('الجدول: مسكّر على العموم، الاختيارات نفس اختيارات الكود، وما يتمحى حتّى طلب', () => {
    expect(SQL).toContain('alter table consultation_requests enable row level security;')
    expect(SQL).toContain(`check (project_stage in (${CONSULT_STAGES.map((s) => `'${s}'`).join(', ')}))`)
    expect(SQL).toContain(`check (start_when in (${CONSULT_STARTS.map((s) => `'${s}'`).join(', ')}))`)
    expect(SQL).toContain(`check (status in (${CONSULT_STATUSES.map((s) => `'${s}'`).join(', ')}))`)
    expect(SQL).not.toMatch(/\bdelete from\b|\bdrop table\b/i)
    expect(ACTION).not.toMatch(/\.delete\(/)
  })

  it('الإشعار: للّي يتبعو المطالب، بالاسم، ويحلّ الطلب بعينو — والقائمة كاملة', () => {
    expect(SQL).toContain("insert into notification_routes (kind, permission_code) values ('staff.consultation', 'citizens.requests')")
    expect(SQL).toContain("perform notify_staff('citizens.requests', 'staff.consultation', jsonb_build_object('name', new.full_name), '/admin/consultations/' || new.id);")
    const list = SQL.slice(SQL.indexOf('add constraint notifications_kind_check'), SQL.indexOf('));', SQL.indexOf('add constraint notifications_kind_check')))
    const all = [
      'request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer', 'site_need_decided', 'story_mission', 'site_transport_decided', 'client_site_report',
      ...STAFF_NOTIFICATION_KINDS, ...PARTNER_NOTIFICATION_KINDS, ...SITE_PERSON_NOTIFICATION_KINDS, ...MONEY_PERSON_NOTIFICATION_KINDS, ...PARTNER_PERSON_NOTIFICATION_KINDS, ...CLIENT_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'lead_replied'), ...ACCOUNT_PERSON_NOTIFICATION_KINDS,
    ]
    for (const k of all) expect(list, k).toContain(`'${k}'`)
    expect(ar.notify.kinds['staff.consultation']).toBe('طلب استشارة من الحاسبة')
    expect(fr.notify.kinds['staff.consultation']).toBeTruthy()
    const line = notificationLine({ id: 1, kind: 'staff.consultation', request_id: null, payload: { name: 'سامي' }, link: '/admin/consultations/x', read_at: null, created_at: '2026-12-05T10:00:00Z' }, ar, 'ar')
    expect(line.text).toBe('طلب استشارة من الحاسبة: سامي')
    expect(line.ref).toBeNull()
  })

  it('الإدارة: للّي يتبعو المطالب، كلّ مبلغ بحروفو، والحالة بلا مسح', () => {
    const list = read('app/[locale]/admin/consultations/page.tsx')
    const one = read('app/[locale]/admin/consultations/[id]/page.tsx')
    expect(list).toContain("await requireStaff(locale, 'citizens.requests')")
    expect(one).toContain("await requireStaff(locale, 'citizens.requests')")
    expect(ACTION).toContain("const session = await requireStaff(locale, 'citizens.requests')")
    expect(one.split('formatMoney(').length).toBe(one.split('<AmountWords ').length)
    expect(ACTION).toContain("await audit(session, 'consultation.status'")
    // الطريق ليها: الجرس، صفحة المطالب، وإدارة الحاسبة (القائمة متاع الإدارة ما تتمسّش)
    expect(read('app/[locale]/admin/demandes/page.tsx')).toContain('href={`${base}/consultations`}')
    expect(read('app/[locale]/admin/hasiba/page.tsx')).toContain('href={`/${locale}/admin/consultations`}')
  })

  it('النصوص: بلا «الفريق الهندسي» وبلا أرقام في الاختيارات', () => {
    const texts = JSON.stringify(ar.consult) + JSON.stringify(ar.consultAdmin)
    expect(texts).not.toContain('الهندسي')
    for (const s of [...Object.values(ar.consult.stages), ...Object.values(ar.consult.starts)]) expect(s).not.toMatch(/[0-9]/)
  })
})
