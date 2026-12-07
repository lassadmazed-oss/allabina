import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BASKET_DEFAULTS } from '@/lib/board'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { DESIGN_STATES, designState } from '@/lib/models'
import { LEAD_KINDS, LOAN_YEARS, SPECIALTIES, TRADES, cleanSpecialties, isSpecialty, leadKindOf } from '@/lib/partners'

/**
 * المعماري في الصدارة، البنوك شريكاً، كاتالوج كلّ شركة، وسلّة الاختيارات — طلب 19/11/2026.
 *
 * ما يُحرس: أنّ تصميم المعماري لا يظهر بلا مصادقة ولا يتصرّف فيه غير صاحبه، أنّ نوع طلب
 * الاتّصال يتبع مهنة الشريك (لا ما يقوله النموذج)، أنّ البنك لا يصله إلّا ما كتبه صاحب الطلب،
 * وأنّ السلّة تُفتح لصاحب الجلسة ولا تُبعث بمساحة مقترحة.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const sql = read('supabase/migrations/20261124090000_architectes_banques.sql')
const bodyOf = (file: string, name: string) => {
  const src = read(file)
  const start = src.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = src.indexOf('\nexport async function ', start + 10)
  return src.slice(start, next === -1 ? undefined : next)
}

describe('المعماري: اختصاصاته وتصاميمه', () => {
  it('الاختصاصات: نفس القائمة في الشفرة، قيد القاعدة والنصوص', () => {
    const list = sql.match(/specialties <@ array\[([^\]]*)\]/)
    expect(list).toBeTruthy()
    expect([...list![1].matchAll(/'([a-z]+)'/g)].map((m) => m[1])).toEqual([...SPECIALTIES])
    for (const s of SPECIALTIES) {
      expect(ar.archi.specialties[s], s).toBeTruthy()
      expect(fr.archi.specialties[s], s).toBeTruthy()
    }
    expect(isSpecialty('sante')).toBe(true)
    expect(isSpecialty('pont')).toBe(false)
  })

  it('ما يُختار في النموذج: المعروف وحده، بلا تكرار، بترتيب القائمة', () => {
    expect(cleanSpecialties(['interieur', 'villa', 'villa', '<script>', 'pont'])).toEqual(['villa', 'interieur'])
    expect(cleanSpecialties([])).toEqual([])
  })

  it('حالة التصميم كما يراها صاحبه', () => {
    expect(designState({ status: 'draft', submitted_at: null, refuse_reason: null })).toBe('draft')
    expect(designState({ status: 'draft', submitted_at: '2026-11-19T10:00:00Z', refuse_reason: null })).toBe('pending')
    expect(designState({ status: 'draft', submitted_at: null, refuse_reason: 'صور ناقصة' })).toBe('refused')
    expect(designState({ status: 'published', submitted_at: '2026-11-19T10:00:00Z', refuse_reason: null })).toBe('published')
    expect(designState({ status: 'archived', submitted_at: null, refuse_reason: null })).toBe('archived')
    for (const s of DESIGN_STATES) {
      expect(ar.archi.status[s], s).toBeTruthy()
      expect(fr.archi.status[s], s).toBeTruthy()
    }
  })

  it('تصميمه هو: المعرّف من الجلسة، والمهنة «معماري»، ولا يُنشر من فضائه', () => {
    const file = 'lib/actions/architect-models.ts'
    const src = read(file)
    for (const name of ['saveMyModelAction', 'uploadMyModelImageAction', 'deleteMyModelImageAction', 'submitMyModelAction']) {
      const body = bodyOf(file, name)
      expect(body, name).toContain('await requireSupplier(locale)')
      expect(body, name).toContain('await architectGate(session, locale)')
      expect(body, name).toContain('session.supplierId')
      // لا معرّف شركة يُقبل من النموذج
      expect(body, name).not.toMatch(/str\(form, '(architect_id|supplier_id)'\)/)
    }
    expect(src).toContain("if (data?.trade !== 'architecte') redirect(")
    // فضاء المعماري لا يكتب حالة «منشور» أبداً: النشر قرار الفريق
    expect(src).not.toMatch(/status: 'published'/)
    expect(src).not.toContain('published_at')
    expect(bodyOf(file, 'saveMyModelAction')).toContain("status: 'draft'")
    // ما بُعث أو نُشر لا يُعدَّل من هنا
    expect(src).toContain("model.status === 'draft' && model.submitted_at === null")
    expect(bodyOf(file, 'submitMyModelAction')).toContain("'design_no_image'")
  })

  it('صورة تصميم لم يُنشر: لصاحبه ولمن يدير النماذج فقط', () => {
    const route = read('app/api/files/[kind]/[id]/route.ts')
    const block = route.slice(route.indexOf("if (kind === 'model') {"), route.indexOf("if (kind === 'partner') {"))
    expect(block).toContain('viewer.supplierId === model?.architect_id')
    expect(block).toContain('if (!owner && !staff) return notFound()')
  })

  it('في الإدارة: صاحب التصميم شريكٌ مهنته «معماري»، والردّ بسبب', () => {
    expect(bodyOf('lib/actions/models.ts', 'saveModelAction')).toContain("eq('trade', 'architecte')")
    const refuse = bodyOf('lib/actions/models.ts', 'refuseModelProposalAction')
    expect(refuse).toContain("await requireStaff(locale, 'citizens.models')")
    expect(refuse).toContain("'reason_required'")
    expect(refuse).toContain('submitted_at: null')
  })
})

describe('طلب الاتّصال يتبع مهنة الشريك', () => {
  it('معماري ومعماري داخلي ← استشارة · بنك ← تمويل · غيرهم ← اتّصال', () => {
    expect(leadKindOf('architecte')).toBe('consultation')
    expect(leadKindOf('architecteinterieur')).toBe('consultation')
    expect(leadKindOf('banque')).toBe('financing')
    for (const trade of TRADES.filter((x) => x !== 'architecte' && x !== 'architecteinterieur' && x !== 'banque')) expect(leadKindOf(trade), trade).toBe('contact')
    const kinds = sql.match(/kind in \('contact', 'consultation', 'financing'\)/)
    expect(kinds).toBeTruthy()
    for (const k of LEAD_KINDS) {
      expect(ar.partners.leadKinds[k], k).toBeTruthy()
      expect(fr.partners.leadKinds[k], k).toBeTruthy()
    }
  })

  it('النوع لا يُقرأ من النموذج، والتصميم المسؤول عنه لهذا المعماري بالذات', () => {
    const body = bodyOf('lib/actions/partners.ts', 'sendPartnerLeadAction')
    expect(body).toContain('const kind = leadKindOf(partner.trade as string)')
    expect(body).not.toContain("str(form, 'kind')")
    expect(body).toContain("eq('architect_id', partner.supplier_id)")
    expect(body).toContain("eq('status', 'published')")
  })

  it('البنك: المبلغ والمدّة يكتبهما صاحب الطلب — ولا شيء من ملفّه', () => {
    const body = bodyOf('lib/actions/partners.ts', 'sendPartnerLeadAction')
    expect(body).toContain("'loan_amount'")
    expect(body).toContain("'loan_duration'")
    expect(body).toContain('LOAN_YEARS')
    // لا قراءة من الملفّ المالي للمواطن ولا من مطالبه
    expect(body).not.toMatch(/financial|housing_requests|citizen_financial|income/)
    expect(LOAN_YEARS.every((y) => y >= 1 && y <= 40)).toBe(true)
    expect(sql).toContain('duration_years is null or duration_years between 1 and 40')
    // والصفحة تقول من يقرّر
    expect(ar.bank.notAdvice).toContain('عند البنك')
  })
})

describe('الشعار ومجموعات الكاتالوج', () => {
  it('شعار واحد لكلّ شريك، خارج معرض أعماله وعدد صور باكه', () => {
    expect(sql).toContain('create unique index partner_media_logo_idx on partner_media (supplier_id) where is_logo')
    const queries = read('lib/partner-queries.ts')
    expect(queries.match(/\.eq\('is_logo', false\)/g)?.length).toBeGreaterThanOrEqual(2)
    expect(bodyOf('lib/actions/partners.ts', 'uploadPartnerPhotoAction')).toContain(".eq('is_logo', false)")
    const upload = bodyOf('lib/actions/partners.ts', 'uploadPartnerLogoAction')
    expect(upload).toContain("storeUpload('partner'")
    expect(upload).toContain('is_logo: true')
    expect(upload).toContain("eq('supplier_id', session.supplierId)")
  })

  it('الظهور للعموم ما زال يُقرَّر في النظرتين، بصلاحية القارئ', () => {
    for (const view of ['partner_directory', 'choice_catalogue']) {
      expect(sql).toMatch(new RegExp(`create or replace view ${view}\\s+with \\(security_invoker = true\\)`))
    }
    expect(sql).toContain("where s.status = 'active'")
    expect(sql).toContain("where a.status = 'published'")
  })

  it('الصنف يفتح على شركاته، والشركة على كاتالوجها بمجموعاته', () => {
    const page = read('app/[locale]/choix/choix-view.tsx')
    // العرض الجديد (المرحلة 5، 21/11/2026): الشركات من الترشيح الجاري، ومجموعات الشركة من قطعها المعروضة
    expect(page).toContain('brandsOf(inCategory)')
    expect(page).toContain('byFamily(shown)')
    // الشركة المفتوحة من شركات الصنف المعروض، لا أيّ مرجع في العنوان
    expect(page).toContain('brands.find((b) => b.partner_ref === partnerRef)')
    expect(page).toContain('refFromSlug(sp.partenaire')
  })
})

describe('السلّة تُفتح بأوّل اختيار', () => {
  it('بمعطيات مقترحة يقبلها قيد القاعدة', () => {
    expect(BASKET_DEFAULTS).toEqual({ housing_type: 'maison', area_m2: 120, floors: 1 })
    expect(sql).toContain('add column details_confirmed boolean not null default true')
  })

  it('معطيات الدار تثبّتها، وتُعاد الكمّيات على مساحتها مرّة واحدة', () => {
    const save = bodyOf('lib/actions/board.ts', 'saveBoardAction')
    expect(save).toContain('details_confirmed: true')
    expect(save).toContain('if (draft && !draft.details_confirmed)')
    expect(save).toContain('defaultQuantity(article, payload.area_m2)')
  })

  it('ولا تُبعث للَّبنة بمساحة مقترحة', () => {
    const send = bodyOf('lib/actions/board.ts', 'sendBoardAction')
    expect(send).toContain("if (!board.project.details_confirmed) redirect(withFlash(page, 'err', 'details_required'))")
    expect(send.indexOf('details_required')).toBeLessThan(send.indexOf("rpc('create_housing_request'"))
    expect(read('app/[locale]/citoyen/(espace)/projet/page.tsx')).toContain('!board.project.details_confirmed')
  })

  it('اختيار المعماري من صفحته يرجع إليها، ولا يقبل إلّا معمارياً ظاهراً', () => {
    const choose = bodyOf('lib/actions/board.ts', 'chooseArchitectAction')
    expect(choose).toContain('ensureDraft(session.citizenId)')
    expect(choose).toContain("from('partner_directory')")
    expect(choose).toContain("eq('trade', 'architecte')")
    // الرجوع لصفحة من المنصّة وحدها
    expect(read('lib/actions/board.ts')).toContain('(citoyen/projet|choix|partenaires|architectes|modeles)')
  })
})

describe('الصفحات', () => {
  it('دليل المعماريين وصفحة التمويل يقرآن الدليل وحده', () => {
    for (const [page, trade] of [
      // صفحة المعماريين تعرض نوعين (معماري، معماري داخلي) — architectes.html (07/12/2026): الزوز مع بعضهم، والفرز في المتصفّح
      ['app/[locale]/architectes/architectes-view.tsx', "'architecte'"],
      ['app/[locale]/architectes/architectes-view.tsx', "'architecteinterieur'"],
      ['app/[locale]/financement/page.tsx', "'banque'"],
    ] as const) {
      const src = read(page)
      expect(read('lib/public-cache.ts')).toContain('getDirectory({ trade, governorate, specialty })')
      expect(src, page).toContain(`publicDirectory(${trade}`)
      expect(src, page).not.toMatch(/from\('suppliers'\)/)
    }
  })

  it('النموذج يحمل اسم صاحبه؛ صفحته وشعاره متى كان ظاهراً', () => {
    const page = read('app/[locale]/modeles/[slug]/page.tsx')
    expect(page).toContain('publicVisibleByIds([model.architect_id])')
    expect(page).toContain('model.architect_name')
    expect(read('components/ModelCard.tsx')).toContain('model.architect_name')
  })

  it('القائمة الرئيسية: المعماريون، التمويل، وسلّة الحريف', () => {
    const header = read('components/PublicHeader.tsx')
    for (const path of ['/architectes', '/financement']) expect(header).toContain(path)
    // السلّة وعددها (lib/header-account.ts): في الخادم، ولّا في المتصفّح للصفحات المخبّية
    const account = read('lib/header-account.ts')
    expect(account).toContain("basketHref: session ? '/citoyen/projet' : '/projet',")
    expect(account).toContain('const basket = session?.citizenId ? await countMyChoices(session.citizenId)')
  })
})
