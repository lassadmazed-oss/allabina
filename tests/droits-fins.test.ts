import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { STAFF_NOTIFICATION_KINDS } from '@/lib/notifications'
import { FIELD_ROLES, PERMISSIONS, RETIRED_PERMISSIONS, ROLES, ROLE_MATRIX, isPermission, normalizeGrant, overridesFor } from '@/lib/rbac'
import { RIGHTS_GROUPS } from '@/lib/rights'

/**
 * تفصيل صلاحيات الحرفاء والشركاء والكاتالوج — صاحب المشروع، 25/11/2026:
 *   «باهي كمّل تفصيل صلاحيات الحرفاء والشركاء والكاتالوج».
 * وقبلها (24/11/2026): «كل تاس تخرج لنا ويخرج لنا قدامها واش نعطيوها واش ما نعطيوهاش، ونحب تفصيل كبير في
 * العمليات الكل».
 *
 * الخطأ هنا لا يُسقط صفحة: يفتح باباً (من يكتب ملاحظة متابعة يفعّل حساب شريك) أو يقفل آخر (من كان يسجّل
 * الحرفاء لا يجد نموذجه). نحرس أنّ كلّ عملية بعلامتها هي، أنّ لا أحد يخسر ولا يربح يوم التبديل، وأنّ الإشعار
 * يتبع العلامة التي خلفت القديمة.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270107090000_droits_fins.sql')
const A = 'app/[locale]/admin'
const bodyOf = (file: string, name: string) => {
  const source = read(file)
  const start = source.indexOf(`export async function ${name}(`)
  expect(start, `${file}: ${name}`).toBeGreaterThan(-1)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}
const gate = (code: string) => `await requireStaff(locale, '${code}')`

const CLIENTS = ['citizens.register', 'citizens.requests', 'citizens.access', 'citizens.email', 'citizens.models'] as const
const PARTNERS = ['suppliers.file', 'suppliers.approve', 'suppliers.packs', 'suppliers.subscribe', 'suppliers.invoices', 'suppliers.followup', 'suppliers.email', 'suppliers.content', 'suppliers.choices', 'suppliers.ads'] as const
const CATALOG = ['catalog.materials', 'catalog.validate', 'catalog.structure'] as const
const NEW = [...CLIENTS, 'citizens.offer', ...PARTNERS, ...CATALOG, 'prices.reference'] as const
const SPLIT_OF: Record<string, readonly string[]> = {
  'citizens.manage': CLIENTS,
  'citizens.decide': ['citizens.offer'],
  'suppliers.manage': PARTNERS,
  'catalog.manage': CATALOG,
  'prices.validate': ['prices.reference'],
}
const holders = (code: string) => ROLES.filter((r) => (ROLE_MATRIX[r] as readonly string[]).includes(code)).sort()

describe('العلامات: عشرون جديدة، ثلاث مقسَّمة، واثنتان ضاقتا', () => {
  it('كلّ علامة جديدة معروفة، والثلاث القديمة لا تُفحص ولا تُعرض', () => {
    expect(NEW.length).toBe(20)
    for (const code of NEW) expect(isPermission(code), code).toBe(true)
    for (const code of ['citizens.manage', 'suppliers.manage', 'catalog.manage']) {
      expect(RETIRED_PERMISSIONS, code).toContain(code)
      expect(isPermission(code), code).toBe(false)
    }
    // الاثنتان اللتان ضاقتا باقيتان
    expect(isPermission('citizens.decide') && isPermission('prices.validate')).toBe(true)
  })

  it('في بطاقة الشخص: كلّ واحدة في مجموعة خدمتها', () => {
    const group = (key: string) => [...(RIGHTS_GROUPS.find((g) => g.key === key)?.codes ?? [])] as string[]
    // السلّة والمسح النهائي (29/11/2026)
    expect(group('clients')).toEqual(['citizens.read', ...CLIENTS, 'citizens.finance', 'citizens.decide', 'citizens.offer', 'citizens.delete'])
    expect(group('partners')).toEqual(['suppliers.read', ...PARTNERS, 'suppliers.delete'])
    expect(group('catalogue')).toEqual(['catalog.read', ...CATALOG, 'prices.read', 'prices.manage', 'prices.validate', 'prices.reference'])
    for (const g of RIGHTS_GROUPS) for (const code of g.codes) expect(RETIRED_PERMISSIONS, code).not.toContain(code)
  })

  it('كلّ علامة تجرّ معها الاطّلاع على خدمتها وحده — لا علامة أخرى', () => {
    const readOf = (code: string) => `${code.split('.')[0]}.read`
    for (const code of NEW) {
      const granted = normalizeGrant('chef_chantier', [code]) ?? []
      expect([...granted].sort(), code).toEqual([readOf(code), code].sort())
    }
    // من يكتب ملاحظة متابعة لا يفعّل حساباً، ومن يسجّل حريفاً لا يولّد رمز دخوله
    expect(normalizeGrant('chef_chantier', ['suppliers.followup'])).not.toContain('suppliers.approve')
    expect(normalizeGrant('chef_chantier', ['citizens.register'])).not.toContain('citizens.access')
  })

  it('من البطاقة: نزع قسمٍ واحد يُحفظ وحده', () => {
    const manager = new Set<string>(ROLE_MATRIX.admin)
    const picked = [...manager].filter((p) => p !== 'citizens.access')
    expect(overridesFor(manager, picked)).toEqual({ grants: [], revokes: ['citizens.access'] })
    const buyer = new Set<string>(ROLE_MATRIX.resp_achats)
    expect(overridesFor(buyer, [...buyer].filter((p) => p !== 'suppliers.invoices' && p !== 'suppliers.approve'))).toEqual({ grants: [], revokes: ['suppliers.approve', 'suppliers.invoices'] })
  })
})

describe('القالب: من كان يحمل القديمة يحمل أقسامها، لا أكثر', () => {
  it('الحرفاء: المدير العامّ والمدير — العون التجاري للشركات برك من 11/12/2026، ولا يقرّر ولا يبعث العرض', () => {
    for (const code of CLIENTS) expect(holders(code), code).toEqual(['admin', 'super_admin'])
    expect(holders('citizens.offer')).toEqual(holders('citizens.decide'))
    expect(holders('citizens.offer')).toEqual(['admin', 'super_admin'])
  })

  it('الشركاء: المدير العامّ، المدير، ومسؤول الشراءات', () => {
    for (const code of PARTNERS) expect(holders(code), code).toEqual(['admin', 'resp_achats', 'super_admin'])
  })

  it('الكاتالوج: المدير العامّ، المدير، والمسؤول التقني؛ والسعر المرجعي عند من كان يصادق على الأسعار', () => {
    for (const code of CATALOG) expect(holders(code), code).toEqual(['admin', 'resp_technique', 'super_admin'])
    expect(holders('prices.reference')).toEqual(holders('prices.validate'))
    expect(holders('prices.reference')).toEqual(['admin', 'resp_achats', 'super_admin'])
  })

  it('أدوار الميدان لم تأخذ شيئاً من المكتب', () => {
    // إلّا «تحليل المصاريف» لرئيس المشروع (صاحب المشروع، 09/12/2026: «Faten … and anyone with her role»): قراءة برك
    for (const role of FIELD_ROLES) expect(ROLE_MATRIX[role].every((p) => p.startsWith('sites.') || (role === 'chef_projet' && p === 'expenses.analytics')), role).toBe(true)
  })
})

describe('كلّ عملية بعلامتها: من يفعل هذا ليس من يفعل ذاك', () => {
  it('الحرفاء: التسجيل، المعالجة، رمز الدخول، الإيميل، القرار، والعرض — ستّ علامات', () => {
    expect(bodyOf('lib/actions/citizens.ts', 'saveCitizenAction')).toContain(gate('citizens.register'))
    for (const name of ['createHousingRequestAction', 'saveHousingRequestAction', 'moveHousingRequestAction', 'addHistoryNoteAction', 'uploadApplicationDocumentAction', 'requestCitizenDetailsAction']) {
      expect(bodyOf('lib/actions/citizens.ts', name), name).toContain(gate('citizens.requests'))
    }
    for (const name of ['issueAccountCodeAction', 'emailResetCodeAction']) expect(bodyOf('lib/actions/citizens.ts', name), name).toContain(gate('citizens.access'))
    expect(bodyOf('lib/actions/citizens.ts', 'decideHousingRequestAction')).toContain(gate('citizens.decide'))
    for (const name of ['sendClientOfferAction', 'withdrawClientOfferAction']) expect(bodyOf('lib/actions/client-offers.ts', name), name).toContain(gate('citizens.offer'))
    expect(read('lib/actions/emails.ts')).toContain("await requireStaff(locale, audience === 'client' ? 'citizens.email' : 'suppliers.email')")
    expect(read('components/DirectEmailPage.tsx')).toContain("await requireStaff(locale, audience === 'client' ? 'citizens.email' : 'suppliers.email')")
  })

  it('نماذج الدور (والعروض السكنية المخبّاة) علامة وحدها', () => {
    for (const name of ['saveModelAction', 'setModelStatusAction', 'uploadModelImageAction', 'deleteModelImageAction', 'refuseModelProposalAction']) {
      expect(bodyOf('lib/actions/models.ts', name), name).toContain(gate('citizens.models'))
    }
    for (const name of ['saveOfferAction', 'setOfferStatusAction']) expect(bodyOf('lib/actions/offers.ts', name), name).toContain(gate('citizens.models'))
    // والمسودّة تُرى ممّن يدير النماذج، لا ممّن يعالج المطالب
    expect(read('app/api/files/[kind]/[id]/route.ts').split("permissions.has('citizens.models')").length - 1).toBe(2)
  })

  it('الشركاء: البطاقة ليست التفعيل، والاشتراك ليس الفاتورة، والمتابعة ليست الإيميل', () => {
    const S = 'lib/actions/suppliers.ts'
    const P = 'lib/actions/partners.ts'
    for (const name of ['saveSupplierAction', 'setSupplierCategoriesAction', 'saveSupplierZoneAction', 'removeSupplierZoneAction']) expect(bodyOf(S, name), name).toContain(gate('suppliers.file'))
    for (const name of ['setSupplierStatusAction', 'verifySupplierAction']) expect(bodyOf(S, name), name).toContain(gate('suppliers.approve'))
    // تبديل نوع الشريك يفتح له هواتف الحرفاء (معماري، بنك): مع التفعيل، لا مع البطاقة
    expect(bodyOf(P, 'setPartnerTradeAction')).toContain(gate('suppliers.approve'))
    for (const name of ['savePackAction', 'createPackAction', 'savePackSettingsAction']) expect(bodyOf(P, name), name).toContain(gate('suppliers.packs'))
    for (const name of ['subscribePartnerAction', 'approvePackRequestAction', 'dismissPackRequestAction', 'cancelSubscriptionAction']) expect(bodyOf(P, name), name).toContain(gate('suppliers.subscribe'))
    for (const name of ['markPackInvoicePaidAction', 'cancelPackInvoiceAction']) expect(bodyOf(P, name), name).toContain(gate('suppliers.invoices'))
    expect(bodyOf(P, 'addPartnerFollowupAction')).toContain(gate('suppliers.followup'))
    for (const name of ['sendPartnerReminderAction', 'sendTestEmailAction']) expect(bodyOf(P, name), name).toContain(gate('suppliers.email'))
    expect(bodyOf(P, 'decideBannerSloganAction')).toContain(gate('suppliers.content'))
    expect(bodyOf('lib/actions/articles.ts', 'decideArticleAction')).toContain(gate('suppliers.content'))
    expect(bodyOf('lib/actions/articles.ts', 'saveChoiceCategoryAction')).toContain(gate('suppliers.choices'))
    expect(bodyOf('lib/actions/pros.ts', 'setProApplicationStatusAction')).toContain(gate('suppliers.followup'))
    for (const name of ['addProspectAction', 'saveProspectCardAction', 'setProspectStageAction', 'addProspectContactAction', 'linkProspectPartnerAction', 'assignProspectsAction', 'importProspectsAction', 'inviteProspectAction']) expect(bodyOf('lib/actions/prospects.ts', name), name).toContain(gate('suppliers.followup'))
    for (const name of ['createAdAction', 'setAdActiveAction', 'saveAdSpaceAction', 'setAdRequestStatusAction']) expect(bodyOf('lib/actions/ads.ts', name), name).toContain(gate('suppliers.ads'))
  })

  it('قبول طلب الباك لا يفعّل حساباً بيد من لا يفعّل الحسابات', () => {
    const approve = bodyOf('lib/actions/partners.ts', 'approvePackRequestAction')
    expect(approve).toContain("if (supplier.status === 'pending' && !actor.permissions.has('suppliers.approve')) redirect(fail('partner_inactive'))")
    expect(approve.indexOf("!actor.permissions.has('suppliers.approve')")).toBeLessThan(approve.indexOf("update({ status: 'active' })"))
  })

  it('الكاتالوج: بطاقة المادّة، المصادقة عليها، والأصناف والوحدات — ثلاث علامات؛ والسعر المرجعي وحده', () => {
    const C = 'lib/actions/catalog.ts'
    for (const name of ['saveMaterialAction', 'saveSpecAction', 'deleteSpecAction']) expect(bodyOf(C, name), name).toContain(gate('catalog.materials'))
    for (const name of ['uploadMaterialPhotoAction', 'setPrimaryPhotoAction', 'deleteMaterialPhotoAction', 'uploadMaterialDocumentAction', 'deleteMaterialDocumentAction']) {
      expect(bodyOf('lib/actions/media.ts', name), name).toContain(gate('catalog.materials'))
    }
    expect(bodyOf(C, 'setMaterialStatusAction')).toContain(gate('catalog.validate'))
    for (const name of ['saveCategoryAction', 'toggleCategoryAction']) expect(bodyOf(C, name), name).toContain(gate('catalog.structure'))
    for (const name of ['saveUnitAction', 'toggleUnitAction', 'saveConversionAction', 'setConversionStatusAction']) expect(bodyOf('lib/actions/units.ts', name), name).toContain(gate('catalog.structure'))
    expect(bodyOf('lib/actions/prices.ts', 'setReferenceAction')).toContain(gate('prices.reference'))
    expect(bodyOf('lib/actions/prices.ts', 'decidePriceAction')).toContain(gate('prices.validate'))
    expect(bodyOf('lib/actions/prices.ts', 'recordIndicativeAction')).toContain(gate('prices.manage'))
  })

  it('لا ملفّ يفحص علامة مقسَّمة', () => {
    const files: string[] = []
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const p = `${dir}/${entry.name}`
        if (entry.isDirectory()) walk(p)
        else if (/\.tsx?$/.test(entry.name)) files.push(p)
      }
    }
    for (const dir of ['app', 'lib', 'components']) walk(dir)
    expect(files.length).toBeGreaterThan(100)
    for (const file of files) {
      if (file === 'lib/rbac.ts') continue
      expect(read(file), file).not.toMatch(/(?:requireStaff\(\s*locale\s*,|\bhas\(|permissions\.has\()\s*'(?:citizens|suppliers|catalog)\.manage'/)
    }
  })
})

describe('الصفحات: كلّ نموذج يظهر لمن يحمل علامته', () => {
  it('بطاقة الشريك: التعديل، التفعيل، الاشتراك، المتابعة، والإيميل', () => {
    // V4 (agent 4): the account's page is the partner file; the rare forms are its "more" sections
    const page = [read('components/admin/areas/partners/PartnerFile.tsx'), read('components/admin/areas/partners/FileSection.tsx')].join('\n')
    expect(page).toContain("const canManage = session.permissions.has('suppliers.file')")
    expect(page).toContain("const canApprove = session.permissions.has('suppliers.approve')")
    expect(page).toContain("{id && session.permissions.has('suppliers.email') ? <MoreItem href={`${base}/fournisseurs/${id}/email`}")
    expect(page).toContain('{canApprove && id ? (\n        <MoreItem label={w.account}>')
    expect(page).toContain("rights={{ trade: canApprove, subscribe: session.permissions.has('suppliers.subscribe'), followup: session.permissions.has('suppliers.followup'), money: seesPartnerMoney(session.permissions) }}")
    const card = read('components/PartnerPackCard.tsx')
    expect(card).toContain('rights: { trade: boolean; subscribe: boolean; followup: boolean; /** the invoices (lib/partner-office.ts): not the sales agent\'s */ money?: boolean }')
    expect(card).toContain('disabled={!rights.trade}')
    expect(card).toContain('{rights.subscribe &&\n            (supplier.status')
    expect(card).toContain('{rights.followup && (\n            <form action={addPartnerFollowupAction}')
    expect(card).toContain(') : rights.subscribe && s.ends_on > today ? (')
    expect(card).not.toMatch(/\beditable\b/)
  })

  it('طلبات الباكات، الباكات، الفواتير، الاختيارات، الإشهار، والمتابعة', () => {
    const requests = read(`${A}/abonnements/page.tsx`)
    expect(requests).toContain('{canFollow && <div className="mt-3">{noteForm(r)}</div>}')
    // «التجربة 3 شهور» (14/12/2026): زرّ التجربة والباكات في نفس الخانة، والزوز لمن يحمل suppliers.subscribe
    expect(requests).toContain('{canSubscribe && (\n                        <div className="grid gap-2">\n                        {askedTrial && <TrialStart ')
    expect(requests).toContain("{canEmail && (r.kind === 'never' || r.kind === 'ended' || r.kind === 'ending') && (")
    const packs = read(`${A}/packs/page.tsx`)
    expect(packs).toContain("const canManage = session.permissions.has('suppliers.packs')")
    expect(packs).toContain('{canContent && (\n                      <div className="flex flex-wrap items-center gap-1.5">\n                        <form action={decideBannerSloganAction}>')
    expect(packs).toContain('{canEmail && (\n                  <form action={sendTestEmailAction}>')
    expect(read(`${A}/factures/[id]/page.tsx`)).toContain("session.permissions.has('suppliers.invoices')")
    const choices = read(`${A}/choix/page.tsx`)
    expect(choices).toContain("const canDecide = session.permissions.has('suppliers.content')")
    expect(choices).toContain("const canManage = session.permissions.has('suppliers.choices')")
    expect(choices).toContain('{canDecide && (\n                    <div className="grid gap-2">\n                      <form action={decideArticleAction}>')
    expect(read(`${A}/publicite/page.tsx`)).toContain("session.permissions.has('suppliers.ads')")
    // V4 (agent 4): the CRM list and the applications are the Partners board now
    expect(read('components/admin/areas/partners/PartnersBoard.tsx')).toContain("const canManage = session.permissions.has('suppliers.followup')")
    // V4 (agent 4): the list is the Partners board; "a partner with an account, directly" sits behind "more"
    expect(read('components/admin/areas/partners/PartnersBoard.tsx')).toContain("const canFile = session.permissions.has('suppliers.file')")
  })

  it('بطاقة الحريف ومطلبه: التسجيل، رمز الدخول، المطلب، الإيميل، القرار، والعرض', () => {
    const sheet = read(`${A}/citoyens/[id]/page.tsx`)
    expect(sheet).toContain("const canManage = has('citizens.register')")
    // admin compact (08/12): «ابعث إيميل» sits on the title row and «مطلب جديد» opens in a sheet; the same two permissions
    expect(sheet).toContain("has('citizens.email') ? (\n            <Link id=\"compose-email\"")
    expect(sheet).toContain('{canAccess && citizen.user_id && (\n                <form action={emailResetCodeAction}')
    expect(sheet).toMatch(/\{canRequests && \(\n\s*<Sheet id=\{REQUEST_SHEET\}[^\n]*\n\s*<form action=\{createHousingRequestAction\}/)
    const list = read(`${A}/citoyens/page.tsx`)
    expect(list).toContain("const canManage = session.permissions.has('citizens.register')")
    expect(list).toContain("canAccess\n      ? sb().from('password_reset_requests')")
    const request = read(`${A}/demandes/[id]/page.tsx`)
    expect(request).toContain("const canManage = has('citizens.requests')")
    expect(request).toContain("const canDecide = has('citizens.decide')")
    expect(request).toContain("canWithdraw={has('citizens.offer')}")
    expect(read(`${A}/devis/[id]/page.tsx`)).toContain("const canSendOffer = has('citizens.offer')")
    expect(read(`${A}/devis/[id]/offre/page.tsx`)).toContain("requireStaff(locale, 'citizens.offer')")
    expect(read(`${A}/reponses/page.tsx`)).toContain("canWithdraw={session.permissions.has('citizens.offer')}")
    for (const page of ['modeles/page.tsx', 'modeles/[id]/page.tsx', 'offres/page.tsx', 'offres/[id]/page.tsx']) expect(read(`${A}/${page}`), page).toContain("session.permissions.has('citizens.models')")
  })

  it('بطاقة المادّة: التعديل، المصادقة، معاملات التحويل، والسعر المرجعي', () => {
    const page = read(`${A}/materiaux/[id]/page.tsx`)
    expect(page).toContain("const canManage = has('catalog.materials')")
    expect(page).toContain("const canValidate = has('catalog.validate')")
    // compact (09/12/2026): the decision on the title row, «refuse» and «set the reference» in a sheet
    expect(page).toMatch(/\{canValidate && \(\s*<>\s*\{status === 'pending' && \(/)
    expect(page).toContain("canManage={has('catalog.structure')}")
    expect(page).toContain("const canSetReference = canPrices && status === 'validated' && has('prices.reference')")
    expect(page).toMatch(/\{canSetReference && \(\s*<Sheet id=\{REFERENCE_SHEET\}/)
    expect(page).toContain("{isDecidable(p) ? (has('prices.validate') && (")
    expect(page).toContain("status === 'validated' && has('prices.reference') && (")
    expect(read(`${A}/materiaux/nouveau/page.tsx`)).toContain("requireStaff(locale, 'catalog.materials')")
    for (const page2 of ['categories', 'unites']) expect(read(`${A}/${page2}/page.tsx`), page2).toContain("session.permissions.has('catalog.structure')")
  })

  it('اللوحة والقائمة: كلّ رقم لمن يتصرّف فيه', () => {
    // «اليوم» (V3، 02/12/2026): كلّ رقم يتحسب كان لمن عندو صلاحيتو، وسطرو يمشي لشاشتو
    const home = read('lib/today-queue.ts')
    // speed 09/12/2026: the menu's counters come from the menu's cache (adminCounts), under the same conditions
    expect(home).toContain("when(has('suppliers.read') && has('suppliers.content'), () => counts.then((c) => c.articles), 0),")
    expect(home).toContain("when(has('citizens.read') && has('citizens.models'), () => counts.then((c) => c.proposals), 0),")
    expect(home).toContain("when(has('citizens.read') && has('citizens.access'), () => counts.then((c) => c.resets), 0),")
    expect(home).toContain("when(has('suppliers.approve'), () => countRows('suppliers', (q) => q.eq('status', 'pending')), 0),")
    expect(home).toContain("when(has('catalog.validate'), () => countRows('materials', (q) => q.eq('status', 'pending')), 0),")
    for (const href of ['/citoyens#resets`', '/fournisseurs?status=pending`', '/materiaux?status=pending`']) expect(home, href).toContain(href)
    const menu = (read(`${A}/layout.tsx`) + read('lib/admin-nav.ts'))
    // العدّادات مخبّية (lib/admin-nav-counts.ts، 09/12/2026): الشرط في القائمة والعدّاد في الكاش، مربوطين بالاسم
    const counts = read('lib/admin-nav-counts.ts')
    expect(menu).toContain("resets: has('citizens.read') && has('citizens.access'),")
    expect(counts).toContain("when('resets', () => countPendingResets(), 0),")
    expect(menu).toContain("proposals: has('citizens.read') && has('citizens.models'),")
    expect(counts).toContain("when('proposals', () => countModelProposals(), 0),")
    expect(menu).toContain("articles: has('suppliers.read') && has('suppliers.content'),")
    expect(counts).toContain("when('articles', () => countArticlesToDecide(), 0),")
  })
})

describe('القاعدة', () => {
  const splits = [...SQL.slice(SQL.indexOf('insert into permission_splits'), SQL.indexOf('insert into role_permissions')).matchAll(/\('([a-z]+\.[a-z_]+)',\s*'([a-z]+\.[a-z_]+)'\)/g)].map((m) => ({ from: m[1], to: m[2] }))

  it('العشرون في الإدراج، بأسمائها، كلٌّ في خدمته', () => {
    const block = SQL.slice(SQL.indexOf('insert into permissions'), SQL.indexOf('on conflict (code) do nothing'))
    const rows = [...block.matchAll(/\('([a-z]+\.[a-z_]+)', '([a-z]+)', '([^']+)', '([^']+)'\)/g)].map((m) => ({ code: m[1], module: m[2], ar: m[3], fr: m[4] }))
    expect(rows.map((r) => r.code).sort()).toEqual([...NEW].sort())
    for (const r of rows) {
      expect(r.module, r.code).toBe(r.code.split('.')[0])
      expect(r.ar.length, r.code).toBeGreaterThan(8)
      // لا رقم في الاسم العربي
      expect(/[0-9]/.test(r.ar), r.ar).toBe(false)
    }
    expect(SQL).toContain("label_ar = 'يقرّر قبول مطلب الحريف أو رفضه',")
    expect(SQL).toContain("label_ar = 'يصادق على سعر اقترحه مزوّد أو يرفضه',")
  })

  it('جدول التقسيم: كلّ قديمة بأقسامها، ولا قسم يتيم', () => {
    expect(splits.length).toBe(20)
    for (const [old, parts] of Object.entries(SPLIT_OF)) expect(splits.filter((s) => s.from === old).map((s) => s.to), old).toEqual([...parts])
    expect(splits.map((s) => s.to).sort()).toEqual([...NEW].sort())
  })

  it('لا أحد يخسر ولا يربح: الأدوار كما هي في القاعدة، ثمّ ما زِيد لشخص أو نُزع منه', () => {
    expect(SQL).toContain('select rp.role_id, s.new_code\nfrom role_permissions rp\njoin permission_splits s on s.old_code = rp.permission_code\non conflict do nothing;')
    expect(SQL).toContain('select x.user_id, s.new_code, x.granted, x.set_by, x.set_at\nfrom user_permissions x\njoin permission_splits s on s.old_code = x.permission_code\non conflict (user_id, permission_code) do nothing;')
    // القديمة تبقى: الكود المنشور قبل الترحيل يقرؤها
    expect(SQL).not.toMatch(/delete from (role_|user_)?permissions/)
    expect(SQL).not.toContain("as m (role_code, permission_code)")
  })

  it('من يُشعَر بماذا: جدول واحد، مغلق على العموم، وعلامته تخلف المكتوبة في دالّة الحدث', () => {
    expect(SQL).toContain('create table notification_routes (')
    expect(SQL).toContain('alter table notification_routes enable row level security;')
    expect(SQL).toContain('and e.permission_code = coalesce((select r.permission_code from notification_routes r where r.kind = p_kind), p_permission)')
    expect(SQL).toContain("where u.kind = 'staff' and u.status = 'active'")
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')

    const routes = [...SQL.slice(SQL.indexOf('insert into notification_routes'), SQL.indexOf('on conflict (kind) do nothing')).matchAll(/\('(staff\.[a-z_]+)', '([a-z]+\.[a-z_]+)'\)/g)].map((m) => ({ kind: m[1], code: m[2] }))
    expect(routes.length).toBe(10)
    const triggers = readdirSync('supabase/migrations')
      .filter((f) => f < '20270107')
      .map((f) => read(`supabase/migrations/${f}`))
      .join('\n')
    for (const route of routes) {
      expect(STAFF_NOTIFICATION_KINDS as readonly string[], route.kind).toContain(route.kind)
      expect(isPermission(route.code), route.code).toBe(true)
      // «نسيت كلمة السرّ» يُنادى من الكود (lib/reset-flow.ts)، والباقي من دوالّ الأحداث في القاعدة
      const old = route.kind === 'staff.password_reset' ? 'citizens.manage' : triggers.match(new RegExp(`notify_staff\\('([a-z]+\\.[a-z_]+)',\\s*'${route.kind.replace('.', '\\.')}'`))?.[1]
      expect(old, route.kind).toBeTruthy()
      // لا أحد جديد يُشعَر يوم التبديل: علامة الطريق قسمٌ من العلامة المكتوبة في الدالّة
      expect(SPLIT_OF[old as string], `${route.kind}: ${old} ← ${route.code}`).toContain(route.code)
    }
    expect(read('lib/reset-flow.ts')).toContain("p_permission: 'citizens.access', p_kind: 'staff.password_reset'")
  })
})

describe('القائمة كاملة', () => {
  it('الصلاحيات بلا المقسَّمة، ولا واحدة مكرَّرة (العدد في tests/droits-etude.test.ts)', () => {
    for (const code of RETIRED_PERMISSIONS) expect(PERMISSIONS as readonly string[], code).not.toContain(code)
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length)
  })
})
