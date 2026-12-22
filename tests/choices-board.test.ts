import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { boardTotals } from '@/lib/board'
import { FREE_ARTICLES, MAX_ARTICLE_PHOTOS, articleAllowance, articleSlug, cleanQuantity, defaultQuantity, lineAmount, refFromArticleSlug, sumAmounts } from '@/lib/choices'
import { citizenNext } from '@/lib/form'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * المراحل 2 و3 و4 من وجهة صاحب المشروع (18/11/2026):
 *  · «يدخل ويختار نوع الدهن، نوع البيبان … يشوف السوم ويختار، ويتزادلو ويشوف الأثر على المجموع»
 *  · «الجيني سيفيل ما عندو ما يختار» · «كلّ كليون عندو انترفاس يقعد هو ومرتو يختار»
 *  · «البوردرو حسب اختياراتو … اللَّبنة هي اللي تعمل الإكزيكيسيون»
 */

const read = (file: string) => readFileSync(file, 'utf8')
const CATALOGUE = read('supabase/migrations/20261122100000_catalogue_choix.sql')
const BOARD = read('supabase/migrations/20261122110000_mon_projet.sql')
const ESTIMATE = read('supabase/migrations/20261122120000_choix_vers_devis.sql')
const bodyOf = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}
const SIM = { rates: { gros_oeuvre_m2: 650, second_oeuvre_m2: 340, finitions_m2: 410 }, typeFactor: 1, floorExtraRate: 0 }

describe('كاتالوج الاختيارات: ما يراه الحريف مرّ على الفريق', () => {
  const ARTICLES = read('lib/actions/articles.ts')

  it('لا صنف للأشغال الكبرى: الاختيار يبدأ بعدها', () => {
    const codes = [...CATALOGUE.matchAll(/^\s+\('([a-z-]+)',\s+'[^']+',\s+'[^']+',\s+'(area|count|fixed)'/gm)].map((m) => m[1])
    expect(codes).toEqual(['peinture', 'revetement-sol', 'portes', 'fenetres', 'eclairage', 'cuisine', 'sanitaire', 'mobilier', 'jardin'])
    for (const forbidden of ['gros', 'structure', 'fondation', 'beton', 'ciment', 'fer']) expect(codes.join(' '), forbidden).not.toContain(forbidden)
  })

  it('العموم يقرأ نظرة واحدة: قطعة منشورة لشريكٍ له باك جارٍ', () => {
    expect(CATALOGUE).toMatch(/create view choice_catalogue\s+with \(security_invoker = true\)/)
    expect(CATALOGUE).toContain('join partner_directory d on d.supplier_id = a.supplier_id')
    expect(CATALOGUE).toContain("where a.status = 'published';")
    for (const file of ['app/[locale]/choix/choix-view.tsx', 'app/[locale]/choix/[ref]/page.tsx']) {
      expect(read(file), file).not.toContain("from('partner_articles')")
    }
    expect(read('lib/choice-queries.ts').match(/from\('choice_catalogue'\)/g)?.length).toBeGreaterThanOrEqual(3)
  })

  it('كلّ قطعة جديدة أو معدَّلة تنتظر الفريق؛ والقرار للفريق وحده', () => {
    expect(CATALOGUE).toContain("status text not null default 'pending'")
    const save = bodyOf(ARTICLES, 'saveArticleAction')
    expect(save).toContain("status: 'pending', refuse_reason: null, decided_by: null, decided_at: null")
    expect(save).not.toContain("status: 'published'")
    const decide = bodyOf(ARTICLES, 'decideArticleAction')
    expect(decide).toContain("requireStaff(locale, 'suppliers.content')")
    expect(decide).toContain("if (!publish && reason.length < 3)")
    expect(decide).toContain(".eq('status', 'pending')")
  })

  it('الشريك يتصرّف في قطعه هو، وفي حدود باكه', () => {
    for (const name of ['saveArticleAction', 'setArticleArchivedAction', 'uploadArticlePhotoAction', 'removeArticlePhotoAction']) {
      const body = bodyOf(ARTICLES, name)
      expect(body, name).toContain('await requireSupplier(locale, { house: true })')
      expect(body, name).not.toMatch(/str\(form, 'supplier_id'\)/)
    }
    expect(read('lib/choice-queries.ts')).toContain(".eq('id', id).eq('supplier_id', supplierId)")
    // الحدّ من دالّة واحدة: باك مدفوع ← حدّه؛ بلا باك أو على المجّاني ← ما يحضّر به كاتالوجه
    expect(bodyOf(ARTICLES, 'saveArticleAction')).toContain('articleAllowance(pack, settings.free_articles)')
    expect(articleAllowance(null)).toBe(FREE_ARTICLES)
    expect(articleAllowance({ max_articles: 60 })).toBe(60)
    expect(articleAllowance({ max_articles: 0, is_free: true })).toBe(FREE_ARTICLES)
    expect(bodyOf(ARTICLES, 'uploadArticlePhotoAction')).toContain('MAX_ARTICLE_PHOTOS')
    expect(FREE_ARTICLES).toBeGreaterThan(0)
    expect(MAX_ARTICLE_PHOTOS).toBeGreaterThan(0)
  })

  it('رابط القطعة من مرجعها، ولا شيء آخر يُقبل', () => {
    expect(articleSlug('ART-00012')).toBe('art-00012')
    expect(refFromArticleSlug('art-00012')).toBe('ART-00012')
    for (const bad of ['', 'art-12', '../x', 'art-00012/..', 'frn-0001']) expect(refFromArticleSlug(bad), bad).toBeNull()
  })

  it('كلّ ثمن يراه الحريف يقول إنّه دون أداءات، ووحدته بجانبه', () => {
    for (const file of ['app/[locale]/choix/choix-view.tsx', 'app/[locale]/choix/[ref]/page.tsx', 'components/BoardView.tsx']) {
      expect(read(file), file).toContain('t.sim.taxHt')
      expect(read(file), file).toContain('c.unit[')
    }
    for (const mode of ['area', 'count', 'fixed'] as const) {
      expect(ar.choices.unit[mode]).toBeTruthy()
      expect(fr.choices.unit[mode]).toBeTruthy()
    }
  })
})

describe('الكمّيات: مقترحة من المساحة، والحريف يبدّلها', () => {
  it('للمتر: المساحة × المعامل · للقطعة: عدد لكلّ مئة متر · جزافي: واحد', () => {
    expect(defaultQuantity({ quantity_mode: 'area', area_factor: 3, count_per_100m2: 0 }, 120)).toBe(360)
    expect(defaultQuantity({ quantity_mode: 'area', area_factor: 1, count_per_100m2: 0 }, 87.5)).toBe(87.5)
    expect(defaultQuantity({ quantity_mode: 'count', area_factor: 1, count_per_100m2: 6 }, 120)).toBe(8)
    expect(defaultQuantity({ quantity_mode: 'count', area_factor: 1, count_per_100m2: 12 }, 120)).toBe(15)
    // صنفٌ بلا عدد مقترح: قطعة واحدة على الأقلّ
    expect(defaultQuantity({ quantity_mode: 'count', area_factor: 1, count_per_100m2: 0 }, 500)).toBe(1)
    expect(defaultQuantity({ quantity_mode: 'fixed', area_factor: 1, count_per_100m2: 0 }, 500)).toBe(1)
  })

  it('ما يكتبه الحريف يُضبط: عدد صحيح للقطع، جزافي = 1، وما لا يُفهم يرجع للمقترح', () => {
    expect(cleanQuantity('count', '6', 8)).toBe(6)
    expect(cleanQuantity('count', '6,7', 8)).toBe(7)
    expect(cleanQuantity('count', '0', 8)).toBe(8)
    expect(cleanQuantity('count', 'abc', 8)).toBe(8)
    expect(cleanQuantity('area', '132,456', 360)).toBe(132.46)
    expect(cleanQuantity('area', '-5', 360)).toBe(360)
    expect(cleanQuantity('fixed', '9', 1)).toBe(1)
    expect(cleanQuantity('count', '99999999', 8)).toBe(100000)
  })

  it('ثمن × كمّية بالملّيم', () => {
    expect(lineAmount(12, 360)).toBe(4320)
    expect(lineAmount(450, 6)).toBe(2700)
    expect(lineAmount(19.999, 3)).toBe(59.997)
    expect(lineAmount(0.333, 87.5)).toBe(29.138)
    expect(sumAmounts([4320, 2700, 4800])).toBe(11820)
  })
})

describe('«مشروعي»: ما لا اختيار فيه + اختياراته', () => {
  const house = { housing_type: 'maison' as const, area_m2: 120, floors: 1 }
  const lines = [
    { amount: 4320, available: true },
    { amount: 2700, available: true },
    { amount: 4800, available: true },
  ]

  it('120 م²: الأشغال الكبرى والثانوية من المحاكي، والاختيارات فوقها', () => {
    const t = boardTotals(house, lines, SIM)
    expect([t.gros_oeuvre, t.second_oeuvre, t.base]).toEqual([78000, 40800, 118800])
    expect(t.choices).toBe(11820)
    expect(t.total).toBe(130620)
    expect(t.perM2).toBe(1088.5)
    // للمقارنة فقط: «تشطيب كامل» القياسي
    expect(t.standardFini).toBe(168000)
  })

  it('التشطيبات لا تُحسب مرّتين: سعرها القياسي لا يدخل المجموع', () => {
    const empty = boardTotals(house, [], SIM)
    expect(empty.total).toBe(118800)
    expect(empty.total).toBe(empty.base)
    expect(empty.standardFini - empty.base).toBe(120 * 410)
  })

  it('قطعة لم تعد معروضة تبقى في القائمة ولا تُحسب', () => {
    const t = boardTotals(house, [...lines, { amount: 9999, available: false }], SIM)
    expect(t.choices).toBe(11820)
  })

  it('الحريف يتصرّف في لوحته هو: تُقرأ من الجلسة، والثمن من الكاتالوج المنشور', () => {
    const actions = read('lib/actions/board.ts')
    for (const name of ['saveBoardAction', 'chooseArticleAction', 'removeChoiceAction', 'chooseArchitectAction', 'sendBoardAction']) {
      const body = bodyOf(actions, name)
      expect(body, name).toContain('await requireCitizen(locale)')
      expect(body, name).not.toMatch(/str\(form, '(project_id|citizen_id|price|amount|total)'\)/)
    }
    const choose = bodyOf(actions, 'chooseArticleAction')
    // السلّة تُفتح بأوّل اختيار (19/11/2026): تُقرأ من الجلسة أو تُنشأ لصاحب الجلسة — لا لغيره
    // the pick itself in lib/pick.ts (09/12/2026, the catalogue's button that stays on the page uses it too)
    // a project's cart (one open cart per request, 09/12/2026): its request from the form, read as a uuid — the cart is
    // still found by the session's file id (lib/pick.ts)
    expect(choose).toContain("pickForCitizen(session.citizenId, articleId, form.get('quantity'), cartOf(form))")
    expect(actions).toMatch(/function cartOf\(form: FormData\): string \| undefined \{\s*const id = str\(form, 'request_id'\)\s*return isUuid\(id\) \? id : undefined/)
    const core = readFileSync('lib/pick.ts', 'utf8')
    expect(core).toContain('ensureDraft(citizenId)')
    // بمعطيات مقترحة غير مؤكَّدة — أو بداره هو إن حملها من التقدير (مسار واحد، 21/11/2026)
    // فتح اللوحة خارج ملفّ العمليات منذ 23/11/2026 (lib/board-draft.ts): لا يُصدَّر من ملفّ 'use server'
    expect(readFileSync('lib/board-draft.ts', 'utf8')).toMatch(/async function ensureDraft\(citizenId: string\)[\s\S]*?getMyDraft\(citizenId\)[\s\S]*?\{ \.\.\.BASKET_DEFAULTS, details_confirmed: false \}[\s\S]*?insert\(\{ \.\.\.start, citizen_id: citizenId \}\)/)
    expect(core).toContain('getCatalogueByIds([articleId])')
    expect(bodyOf(actions, 'chooseArchitectAction')).toContain("eq('trade', 'architecte')")
    // لا معرّف مشروع في عنوان صفحته
    expect(read('app/[locale]/client/(espace)/projet/page.tsx')).toContain('getMyBoard(session.citizenId)')
  })

  it('سلّة واحدة قيد التحضير لكلّ مطلب (وواحدة بلا مطلب)، وما بُعث يتجمّد — في القاعدة', () => {
    expect(BOARD).toContain("create unique index client_projects_one_draft on client_projects (citizen_id) where status = 'draft';")
    // 09/12/2026 (the owner's yes): one open cart per request, the cart with no request still one per client
    const perRequest = read('supabase/migrations/20270415090000_one_cart_per_request.sql')
    expect(perRequest).toContain('drop index if exists client_projects_one_draft;')
    expect(perRequest).toMatch(/create unique index if not exists client_projects_one_draft_per_request\s+on client_projects \(citizen_id, request_id\)\s+where status = 'draft' and request_id is not null;/)
    expect(perRequest).toMatch(/create unique index if not exists client_projects_one_loose_draft\s+on client_projects \(citizen_id\)\s+where status = 'draft' and request_id is null;/)
    expect(BOARD).toContain("raise exception 'client_projects: a sent project is frozen'")
    expect(BOARD).toContain("raise exception 'client_project_choices: a sent project is frozen'")
    expect(BOARD).toContain('before insert or update or delete on client_project_choices')
    const send = bodyOf(read('lib/actions/board.ts'), 'sendBoardAction')
    expect(send).toContain("rpc('create_housing_request'")
    expect(send).toContain('sent_snapshot: snapshot')
    expect(send).toContain("if (!board.lines.some((l) => l.available))")
  })

  it('رابط المشاركة: للقراءة وحدها، برمزٍ عشوائي طويل', () => {
    expect(BOARD).toContain("share_token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')")
    expect(read('lib/board-queries.ts')).toContain('if (!/^[0-9a-f]{64}$/.test(token)) return null')
    const page = read('app/[locale]/projet/[token]/page.tsx')
    expect(page).not.toContain('<form')
    expect(page).not.toContain('editable')
    expect(page).toContain('robots: { index: false, follow: false }')
  })

  it('بعد الدخول يرجع الحريف إلى الكاتالوج الذي جاء منه — لا إلى عنوان آخر', () => {
    expect(citizenNext('/ar/choix?categorie=portes', 'ar')).toBe('/ar/choix?categorie=portes')
    expect(citizenNext('/ar/client/projet?modele=x', 'ar')).toBe('/ar/client/projet?modele=x')
    expect(citizenNext('/ar/admin', 'ar')).toBe('/ar/client')
    expect(citizenNext('https://evil.example/ar/choix', 'ar')).toBe('/ar/client')
    expect(citizenNext('/ar/choix//evil.example', 'ar')).toBe('/ar/client')
  })
})

describe('من الاختيارات إلى الديفي', () => {
  it('سطر الديفي قد يكون قطعة اختارها الحريف: اسمٌ مكتوب بدل مادّة من الكاتالوج', () => {
    expect(ESTIMATE).toContain('alter table estimate_item_materials alter column material_id drop not null;')
    expect(ESTIMATE).toContain("check (material_id is not null or length(trim(coalesce(label, ''))) >= 2)")
    expect(ESTIMATE).toContain("check (price_origin in ('reference', 'indicative', 'manual', 'choice'))")
    expect(ar.estimates.origin.choice).toBeTruthy()
    expect(fr.estimates.origin.choice).toBeTruthy()
    // الشاشة وورقة الطباعة تعرضان الاسم المكتوب
    expect(read('components/EstimateParts.tsx')).toContain("m.materials ? nameOf(locale, m.materials) : (m.label ?? '')")
    expect(read('components/EstimateDocument.tsx')).toContain("m.materials ? nameOf(locale, m.materials) : (m.label ?? '')")
  })

  it('الإصدار الجديد ينسخ الاسم والقطعة: لا سطر يضيع بين الإصدارات', () => {
    expect(ESTIMATE).toContain('create or replace function new_estimate_version')
    expect(ESTIMATE).toContain('item_id, material_id, label, article_id, unit_code, quantity, waste_rate, unit_price, price_origin, price_ref_id, sort')
    expect(ESTIMATE).toContain('select v_item, m.material_id, m.label, m.article_id, m.unit_code')
  })

  it('التحويل من اللقطة المحفوظة يوم البعث، بصلاحيتي الديفي والمشروع', () => {
    const body = bodyOf(read('lib/actions/board-admin.ts'), 'boardToEstimateAction')
    expect(body).toContain("await requireStaff(locale, 'estimates.prepare')")
    expect(body).toContain("actor.permissions.has('projects.file')")
    expect(body).toContain("board.project.status !== 'sent'")
    expect(body).toContain("rpc('create_estimate'")
    // الاختيارات في نفس الديفي (26/11/2026): القطع من اللقطة («مادّة» اختيار الحريف بثمن يوم البعث)
    expect(body).toContain('applyChoices(versionId, sent.choices, locale)')
    const apply = read('lib/choice-devis-apply.ts')
    expect(apply).toContain("price_origin: 'choice'")
    expect(apply).toContain('unit_price: m.unit_price')
    expect(apply).toContain('price: Number(l.price)')
    // لا ثمن ولا كمّية من النموذج
    expect(body).not.toMatch(/str\(form, '(price|quantity|amount)'\)/)
    // ديفي واحد: الإصدار المفتوح للمشروع قبل ما يتفتح ديفي جديد، والقطع الموجودة ما تتعاودش
    expect(body).toContain('const latest = await latestVersionOf(projectId, board.project.estimate_id)')
  })

  it('الفايونس (20/11/2026): صنفٌ وحده بعد الأرضيات، للمتر المربّع، في لوط التغطية', () => {
    const FAIENCE = read('supabase/migrations/20261201090000_faience.sql')
    expect(FAIENCE).toContain("('faience', 'الفايونس', 'Faïence', 'area', 0.4, 0, 3, true, 'revetements')")
    expect(FAIENCE).toContain("update choice_categories set sort = sort + 1 where sort >= 3 and code <> 'faience';")
    expect(read('supabase/migrations/20261117110000_construction.sql')).toContain("('revetements',")
  })

  it('كلّ صنف اختيارات له لوط أشغال موجود في الزرع', () => {
    const lots = [...ESTIMATE.matchAll(/when '([a-z-]+)' then '([a-z]+)'/g)].map((m) => m[2])
    expect(lots.length).toBe(9)
    const seeded = read('supabase/migrations/20261117110000_construction.sql')
    for (const lot of new Set(lots)) expect(seeded, lot).toContain(`('${lot}',`)
  })
})
