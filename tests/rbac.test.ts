import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PERMISSIONS, RETIRED_PERMISSIONS, ROLES, ROLE_MATRIX, STAFF_ROLES, isPermission, permissionsOfRoles } from '@/lib/rbac'

/**
 * الأدوار والصلاحيات — كرّاس الشروط §11.1 والسيناريو 15 («Les droits d'accès
 * sont respectés entre les trois espaces»).
 *
 * الخطأ هنا لا يُسقط صفحة: يفتح باباً. فنحرس ثلاثة أشياء: أنّ المصفوفة في
 * الشفرة هي ما يزرعه الترحيل، أنّ كلّ صلاحية تُفحص موجودة فعلاً، وأنّ
 * الفضاءات لا تتداخل.
 */

// البذرة موزَّعة على ترحيلات: المرحلة 1، صلاحيات المراحل 2–4، أدوار الميدان وصلاحيات الحضائر، ثمّ تقسيم
// صلاحيات الحضيرة (24/11/2026). الصلاحية المقسَّمة (`sites.manage`) تبقى في البذرة القديمة ولا تُحسب.
const seeds = ['20261117090200_reference_data.sql', '20261117110000_construction.sql', '20261118090000_gestion.sql', '20261118100000_citoyens.sql', '20261123090000_chantiers.sql', '20270102093000_droits_personne.sql', '20270103093000_chef_jour.sql', '20270105090000_equipe_histoire.sql', '20270106090000_reception_chantier.sql', '20270113090000_naqla.sql', '20270114090000_montage.sql', '20270123090000_devis_perimetre.sql', '20270212090000_corbeille_clients.sql', '20270307090000_corbeille_projets.sql', '20270412180000_corbeille_partenaires.sql', '20270414090000_v4_expenses_analytics.sql', '20270416113700_fariq_malaf.sql', '20270516090000_ihsaiyat.sql'].map((f) =>
  readFileSync(`supabase/migrations/${f}`, 'utf8')
)

// تقسيم صلاحيات المال والشراءات (24/11/2026)، ثمّ الحرفاء والشركاء والكاتالوج (25/11/2026): الترحيل لا يزرع إسناداً
// باسم الدور — يعطي كلّ من يحمل الصلاحية القديمة أقسامها. فنقرأ منهما الصلاحيات الجديدة، ونشتقّ الإسناد من جدول
// التقسيم في كلٍّ منهما.
const SPLITS = ['20270104093000_droits_finances.sql', '20270107090000_droits_fins.sql', '20270108090000_droits_etude.sql', '20270109090000_droits_budget.sql', '20270112090000_missions_architectes.sql'].map((f) => readFileSync(`supabase/migrations/${f}`, 'utf8'))
const splits = SPLITS.flatMap((sql) =>
  [...sql.slice(sql.indexOf('insert into permission_splits'), sql.indexOf('insert into role_permissions')).matchAll(/\('([a-z]+\.[a-z_]+)',\s*'([a-z]+\.[a-z_]+)'\)/g)].map((m) => ({ from: m[1], to: m[2] }))
)

// «عون تجاري» = الشركات برك (11/12/2026): ترحيل يقصّ الدور لصلاحية وحدة — اللي زرعوه قبل يتنحّى
const NARROW = readFileSync('supabase/migrations/20270419090000_agent_commercial_partners.sql', 'utf8')
const narrowed = [...NARROW.matchAll(/r\.code = '([a-z_]+)'\s+and rp\.permission_code <> '([a-z]+\.[a-z_]+)'/g)].map((m) => ({ role: m[1], keep: m[2] }))

const block = (startMarker: string, endMarker: string, sources: string[] = seeds) => {
  const parts = sources
    .filter((sql) => sql.includes(startMarker))
    .map((sql) => {
      const start = sql.indexOf(startMarker)
      const end = sql.indexOf(endMarker, start)
      expect(end, `النهاية: ${endMarker}`).toBeGreaterThan(start)
      return sql.slice(start, end)
    })
  expect(parts.length, `البداية: ${startMarker}`).toBeGreaterThan(0)
  return parts.join(' ')
}

describe('البذرة في الترحيل = المصفوفة في الشفرة', () => {
  it('نفس الأدوار', () => {
    const sql = block('insert into roles', 'on conflict (code) do nothing')
    const codes = [...sql.matchAll(/\(\s*'([a-z_]+)'\s*,/g)].map((m) => m[1])
    expect(codes.sort()).toEqual([...ROLES].sort())
  })

  it('نفس الصلاحيات', () => {
    const sql = block('insert into permissions', 'on conflict (code) do nothing', [...seeds, ...SPLITS])
    const codes = [...sql.matchAll(/\(\s*'([a-z]+\.[a-z_]+)'\s*,/g)].map((m) => m[1]).filter((code) => !RETIRED_PERMISSIONS.includes(code))
    expect(codes.sort()).toEqual([...PERMISSIONS].sort())
  })

  it('نفس الإسناد: دور ← صلاحية', () => {
    const sql = block('insert into role_permissions', 'as m (role_code, permission_code)')
    const pairs = [...sql.matchAll(/\('([a-z_]+)',\s*'([a-z]+\.[a-z_]+)'\)/g)].map((m) => ({ role: m[1], code: m[2] }))
    expect(splits.length).toBe(46)
    // من يحمل القديمة يحمل أقسامها — والقديمة المقسَّمة نفسها لا تُحسب
    const once = pairs.flatMap((p) => splits.filter((s) => s.from === p.code).map((s) => ({ role: p.role, code: s.to })))
    // ومهام المعماريين (25/11/2026) تُنسخ من «يفتح مشروعاً» اللي هي بدورها قسم من القديمة: دورة ثانية
    const derived = [...once, ...once.flatMap((p) => splits.filter((s) => s.from === p.code).map((s) => ({ role: p.role, code: s.to })))]
    expect(narrowed).toEqual([{ role: 'agent_commercial', keep: 'suppliers.read' }])
    const kept = (p: { role: string; code: string }) => !narrowed.some((n) => n.role === p.role && n.keep !== p.code)
    const seeded = [...new Set([...pairs, ...derived].filter((p) => !RETIRED_PERMISSIONS.includes(p.code) && kept(p)).map((p) => `${p.role}:${p.code}`))]
    const coded = ROLES.flatMap((role) => ROLE_MATRIX[role].map((p) => `${role}:${p}`))
    expect(seeded.sort()).toEqual(coded.sort())
  })
})

describe('الفضاءات الثلاثة لا تتداخل', () => {
  it('المزوّد لا يملك أيّ صلاحية إدارية', () => {
    const supplier = permissionsOfRoles(['fournisseur'])
    expect([...supplier]).toEqual(['supplier.self'])
  })

  it('ولا موظّف يتصرّف باسم مزوّد', () => {
    for (const role of STAFF_ROLES) {
      expect(ROLE_MATRIX[role], role).not.toContain('supplier.self')
    }
  })

  it('والمواطن لا صلاحية له في الإدارة ولا عند المزوّدين', () => {
    expect(ROLE_MATRIX.citoyen).toEqual([])
  })

  it('إدارة الحسابات عند المدير العامّ وحده', () => {
    const holders = ROLES.filter((r) => ROLE_MATRIX[r].includes('users.manage'))
    expect(holders).toEqual(['super_admin'])
  })

  it('من يثبّت السعر المرجعي يقرأ الأسعار أصلاً', () => {
    for (const role of ROLES) {
      if (ROLE_MATRIX[role].includes('prices.validate')) {
        expect(ROLE_MATRIX[role], role).toContain('prices.read')
      }
    }
  })
})

describe('كلّ صلاحية تُفحص في الشفرة موجودة في القاعدة', () => {
  const files: string[] = []
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const p = join(dir, entry)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.tsx?$/.test(p)) files.push(p)
    }
  }
  walk('app')
  walk('lib')
  walk('components')

  it('لا رمز صلاحية مكتوب خطأً — «prices.validat» يمرّ بصمت ويمنع الجميع', () => {
    const used = new Set<string>()
    for (const f of files) {
      const src = readFileSync(f, 'utf8')
      for (const m of src.matchAll(/(?:requireStaff\(\s*locale\s*,|\bhas\(|permissions\.has\()\s*'([a-z]+\.[a-z_]+)'/g)) {
        used.add(m[1])
      }
    }
    expect(used.size).toBeGreaterThan(5)
    for (const code of used) expect(isPermission(code), `صلاحية غير معروفة: ${code}`).toBe(true)
  })

  // ما قبل الهويّة: الدخول والخروج، التسجيل، وطلب استرجاع كلمة السرّ وتثبيتها برمز
  // devLoginAction: دخول سريع على جهاز التطوير وحده — أقفاله الثلاثة محروسة في tests/guards.test.ts
  // startChoicesAction («الخطوة الجاية» بعد التقدير، 21/11/2026): الزائر لا يكتب في القاعدة شيئاً — داره في كعكة
  // متصفّحه هو؛ والحريف يُحال إلى saveBoardAction المحروسة. محروس في tests/parcours-unique.test.ts
  // requestQuoteAction («اطلب ديفي من اللَّبنة»، المرحلة 5، 21/11/2026): عمومية كيما sendPartnerLeadAction — الزائر يكتب
  // اسمو ورقمو بلا حساب؛ خانة للروبوتات وحدّ بالساعة لكلّ رقم. محروسة في tests/catalogue.test.ts
  // الدخول بكود SMS (23/11/2026): طلب الكود، «عاود ابعث» والتثبّت عمومية — الزائر ما عندوش حساب بعد. محروسة
  // بخانة للروبوتات وبحدود الأكواد (tests/sms-code.test.ts)
  // resetByEmailAction · resetByAgentAction (استرجاع كلمة السرّ، 23/11/2026): قبل الهويّة كطلب الاسترجاع نفسه؛ الرمز
  // يمشي وحده للإيميل المسجّل في الحساب فقط — محروستان في tests/recuperation.test.ts
  // confirmPartnerEmailAction · resendPartnerConfirmAction (تأكيد إيميل الشريك، 24/11/2026): قبل الهويّة — الشريك ما
  // يدخل حتّى يأكّد. الأولى مفتاحها الرابط (32 بايت، بصمة، مرّة، يومين)، والثانية محدودة ونفس الجواب لكلّ إيميل —
  // محروستان في tests/confirmation-email.test.ts
  // bookConsultationAction («احجز استشارة»، 05/12/2026): عمومية كيما sendPartnerLeadAction — خانة للروبوتات، حدّ بالساعة
  // للرقم، Turnstile وحدّ الجهاز. ما تبعث للزائر شيء. محروسة في tests/qararat-0512.test.ts
  // askCallAction («كلّموني»، 28/12/2026): كيف كيف — اسم ورقم، خانة للروبوتات، حدّ بالساعة للرقم، Turnstile وحدّ الجهاز،
  // والتقدير يتحسب في الخادم. ما تبعث للزائر شيء. محروسة في tests/kallmouni-2812.test.ts
  // maisonPicksAction (16/12/2026): reads only the visitor's own basket cookie and the public catalogue, writes nothing.
  // sendMaisonEcoAction («المنزل الاقتصادي السريع»، 15/12/2026): نفس الاستشارة — خانة للروبوتات، حدّ بالساعة للرقم،
  // Turnstile وحدّ الجهاز، الدار تتقرا من الكاتالوج. ما تبعث للزائر شيء. محروسة في tests/maison-eco-live-1512.test.ts
  // sendEstimateAction · verifyEstimateCodeAction · resendEstimateCodeAction («ابعثلنا» من التقدير بلا كلمة سرّ، V4
  // 07/12/2026): قبل الهويّة كالتسجيل — خانة للروبوتات، Turnstile، حدّ الجهاز، والكود يثبت الرقم كي يكون محلول.
  // داخل حسابو: requireCitizen وملفّو هو. محروسة في tests/v4-send-estimate.test.ts
  const PUBLIC = ['sendEstimateAction', 'verifyEstimateCodeAction', 'resendEstimateCodeAction', 'requestPhoneCodeAction', 'resendPhoneCodeAction', 'emailPhoneCodeAction', 'verifyPhoneCodeAction', 'loginAction', 'logoutAction', 'devLoginAction', 'sendPartnerLeadAction', 'supplierSignupAction', 'citizenSignupAction', 'requestPasswordResetAction', 'redeemCodeAction', 'submitProApplicationAction', 'submitAdRequestAction', 'startChoicesAction', 'requestQuoteAction', 'pickArticleAction', 'unpickArticleAction', 'togglePickAction', 'resetByEmailAction', 'resetByAgentAction', 'resetBySmsAction', 'confirmPartnerEmailAction', 'resendPartnerConfirmAction', 'bookConsultationAction', 'sendMaisonEcoAction', 'maisonPicksAction', 'askCallAction']

  it('كلّ عملية تطلب صلاحيتها هي، لا صلاحية أخفّ', () => {
    // الجدول مكتوب باليد عمداً: من يُرخي صلاحية عملية يجب أن يبدّل هذا السطر أيضاً
    const REQUIRED: Record<string, string> = {
      saveCategoryAction: "requireStaff(locale, 'catalog.structure')",
      toggleCategoryAction: "requireStaff(locale, 'catalog.structure')",
      saveMaterialAction: "requireStaff(locale, 'catalog.materials')",
      // العائلات والمراجع (26/11/2026): مرجع جديد تحت عائلة
      addReferenceAction: "requireStaff(locale, 'catalog.materials')",
      setMaterialStatusAction: "requireStaff(locale, 'catalog.validate')",
      saveSpecAction: "requireStaff(locale, 'catalog.materials')",
      deleteSpecAction: "requireStaff(locale, 'catalog.materials')",
      uploadMaterialPhotoAction: "requireStaff(locale, 'catalog.materials')",
      setPrimaryPhotoAction: "requireStaff(locale, 'catalog.materials')",
      deleteMaterialPhotoAction: "requireStaff(locale, 'catalog.materials')",
      uploadMaterialDocumentAction: "requireStaff(locale, 'catalog.materials')",
      deleteMaterialDocumentAction: "requireStaff(locale, 'catalog.materials')",
      saveUnitAction: "requireStaff(locale, 'catalog.structure')",
      toggleUnitAction: "requireStaff(locale, 'catalog.structure')",
      saveConversionAction: "requireStaff(locale, 'catalog.structure')",
      setConversionStatusAction: "requireStaff(locale, 'catalog.structure')",
      recordIndicativeAction: "requireStaff(locale, 'prices.manage')",
      setReferenceAction: "requireStaff(locale, 'prices.reference')",
      decidePriceAction: "requireStaff(locale, 'prices.validate')",
      saveSupplierAction: "requireStaff(locale, 'suppliers.file')",
      saveSupplierShowcaseAction: "requireStaff(locale, 'suppliers.file')",
      setSupplierStatusAction: "requireStaff(locale, 'suppliers.approve')",
      rejectSupplierAction: "requireStaff(locale, 'suppliers.approve')",
      verifySupplierAction: "requireStaff(locale, 'suppliers.approve')",
      pinSupplierAction: "requireStaff(locale, 'suppliers.approve')",
      // استرجاع الدخول لشريك يدخل بالإيميل (تكملة #5، 11/12/2026): فريق الشركاء، بعد تثبّتٍ بالتليفون
      issuePartnerCodeAction: "requireStaff(locale, 'suppliers.approve')",
      setSupplierCategoriesAction: "requireStaff(locale, 'suppliers.file')",
      saveSupplierZoneAction: "requireStaff(locale, 'suppliers.file')",
      removeSupplierZoneAction: "requireStaff(locale, 'suppliers.file')",
      createStaffAction: "requireStaff(locale, 'users.manage')",
      openAdminAction: "requireStaff(locale, 'users.manage')",
      // قصّة النجاح: تصاور بالكاميرا وفيديو لقاء (24/11/2026) — من يحضّر القصّة
      // القصّة مهمّة وحدها (25/11/2026): الهويّة لمن يدخل فضاء الحضائر، والباب بعدها storyGate — مكلَّف بقصّة هذه
      // الحضيرة، أو يحمل «يحضّر قصّة النجاح» في حضيرة يدخلها. محروس في tests/histoire-equipe.test.ts
      uploadStoryPhotosAction: "requireStaff(locale, 'sites.work')",
      prepareStoryVideoAction: "requireStaff(locale, 'sites.work')",
      saveStoryVideoAction: "requireStaff(locale, 'sites.work')",
      closeAdminAction: "requireStaff(locale, 'users.manage')",
      setUserRolesAction: "requireStaff(locale, 'users.manage')",
      setUserStatusAction: "requireStaff(locale, 'users.manage')",
      // بطاقة صلاحيات الشخص (24/11/2026)
      setUserPermissionsAction: "requireStaff(locale, 'users.manage')",
      resetUserPermissionsAction: "requireStaff(locale, 'users.manage')",
      saveTeamMemberAction: "requireStaff(locale, 'users.manage')",
      saveProjectAction: "requireStaff(locale, 'projects.file')",
      setProjectStatusAction: "requireStaff(locale, 'projects.status')",
      // الأقساط (بطاقة المشروع، 24/11/2026): الباب للموظّف الذي يرى المشاريع، ثمّ في السطر الذي بعده
      // «يدير المشاريع أو الميزانية» — الفحص نفسه محروس في tests/fiche-projet.test.ts
      addInstallmentAction: "requireStaff(locale, 'projects.read')",
      removeInstallmentAction: "requireStaff(locale, 'projects.read')",
      addClientPaymentAction: "requireStaff(locale, 'projects.read')",
      cancelClientPaymentAction: "requireStaff(locale, 'projects.read')",
      saveLotAction: "requireStaff(locale, 'projects.lots')",
      toggleLotAction: "requireStaff(locale, 'projects.lots')",
      deleteLotAction: "requireStaff(locale, 'projects.lots')",
      createEstimateAction: "requireStaff(locale, 'estimates.prepare')",
      saveEstimateParamsAction: "requireStaff(locale, 'estimates.prepare')",
      addItemAction: "requireStaff(locale, 'estimates.prepare')",
      saveItemAction: "requireStaff(locale, 'estimates.prepare')",
      deleteItemAction: "requireStaff(locale, 'estimates.prepare')",
      addItemMaterialAction: "requireStaff(locale, 'estimates.prepare')",
      saveItemMaterialAction: "requireStaff(locale, 'estimates.prepare')",
      deleteItemMaterialAction: "requireStaff(locale, 'estimates.prepare')",
      moveEstimateAction: "requireStaff(locale, 'estimates.prepare')",
      newVersionAction: "requireStaff(locale, 'estimates.prepare')",
      // أسوام سطور الديفي (26/11/2026): المالية تعتمد، والتحديث من المكتبة لمن يحضّر
      confirmItemPricesAction: "requireStaff(locale, 'estimates.prices')",
      refreshItemPricesAction: "requireStaff(locale, 'estimates.prepare')",
      // نسبة ربح الشركة: يكتبها من يدير الأسعار
      saveEstimateSettingsAction: "requireStaff(locale, 'rates.margin')",
      // الميتري: يكتبه من يحضّر الديفيات، ويصادق عليه من يصادق عليها (المسؤول التقني)
      createMetreAction: "requireStaff(locale, 'estimates.metre')",
      saveMetreAction: "requireStaff(locale, 'estimates.metre')",
      addMetreLineAction: "requireStaff(locale, 'estimates.metre')",
      saveMetreLineAction: "requireStaff(locale, 'estimates.metre')",
      deleteMetreLineAction: "requireStaff(locale, 'estimates.metre')",
      importMetreAction: "requireStaff(locale, 'estimates.metre')",
      trashCitizenAction: "requireStaff(locale, 'citizens.delete')",
      restoreCitizenAction: "requireStaff(locale, 'citizens.delete')",
      trashRequestAction: "requireStaff(locale, 'citizens.delete')",
      restoreRequestAction: "requireStaff(locale, 'citizens.delete')",
      purgeCitizenAction: "requireStaff(locale, 'citizens.delete')",
      estimativeFromRequestAction: "requireStaff(locale, 'estimates.prepare')",
      finalFromEstimativeAction: "requireStaff(locale, 'estimates.prepare')",
      saveEstimateRatiosAction: "requireStaff(locale, 'rates.workitems')",
      uploadMetreAction: "requireStaff(locale, 'estimates.metre')",
      saveBordereauAction: "requireStaff(locale, 'estimates.read')",
      fillBaremeAction: "requireStaff(locale, 'estimates.prices')",
      setBordereauScopeAction: "requireStaff(locale, 'estimates.metre')",
      sendBordereauAction: "requireStaff(locale, 'estimates.prepare')",
      approveBordereauAction: "requireStaff(locale, 'estimates.validate')",
      validateMetreAction: "requireStaff(locale, 'estimates.validate')",
      generateDevisAction: "requireStaff(locale, 'estimates.prepare')",
      decideEstimateAction: "requireStaff(locale, 'estimates.validate')",
      saveLaborCategoryAction: "requireStaff(locale, 'rates.labor')",
      toggleLaborCategoryAction: "requireStaff(locale, 'rates.labor')",
      setLaborRateAction: "requireStaff(locale, 'rates.labor')",
      setEquipmentRateAction: "requireStaff(locale, 'rates.labor')",
      savePhaseAction: "requireStaff(locale, 'projects.phases')",
      adoptBudgetAction: "requireStaff(locale, 'budgets.adopt')",
      reviseBudgetAction: "requireStaff(locale, 'budgets.revise')",
      // المال مفصّل (24/11/2026): فاتورة · دفعة · مصروف مباشر · إلغاء
      recordInvoiceAction: "requireStaff(locale, 'expenses.invoice')",
      recordPaymentAction: "requireStaff(locale, 'expenses.pay')",
      cancelPaymentAction: "requireStaff(locale, 'expenses.cancel')",
      recordExpenseAction: "requireStaff(locale, 'expenses.direct')",
      cancelExpenseAction: "requireStaff(locale, 'expenses.cancel')",
      uploadProjectDocumentAction: "requireStaff(locale, 'purchases.read')",
      // الشراءات مفصّلة (24/11/2026): مطلب · مصادقة · طلبية · استلام
      createRequestAction: "requireStaff(locale, 'purchases.request')",
      addRequestItemAction: "requireStaff(locale, 'purchases.request')",
      deleteRequestItemAction: "requireStaff(locale, 'purchases.request')",
      setRequestSuppliersAction: "requireStaff(locale, 'purchases.request')",
      moveRequestAction: "requireStaff(locale, 'purchases.request')",
      decideRequestAction: "requireStaff(locale, 'purchases.validate')",
      createOrderAction: "requireStaff(locale, 'purchases.order')",
      saveOrderAction: "requireStaff(locale, 'purchases.order')",
      saveOrderItemAction: "requireStaff(locale, 'purchases.order')",
      moveOrderAction: "requireStaff(locale, 'purchases.order')",
      recordDeliveryAction: "requireStaff(locale, 'purchases.receive')",
      saveCitizenAction: "requireStaff(locale, 'citizens.register')",
      saveFinancialProfileAction: "requireStaff(locale, 'citizens.finance')",
      createHousingRequestAction: "requireStaff(locale, 'citizens.requests')",
      moveHousingRequestAction: "requireStaff(locale, 'citizens.requests')",
      decideHousingRequestAction: "requireStaff(locale, 'citizens.decide')",
      saveHousingRequestAction: "requireStaff(locale, 'citizens.requests')",
      addHistoryNoteAction: "requireStaff(locale, 'citizens.requests')",
      uploadApplicationDocumentAction: "requireStaff(locale, 'citizens.requests')",
      // «وثائقي» (08/12/2026): the team asks the client for a paper, then accepts, refuses or drops it
      askDocumentAction: "requireStaff(locale, 'citizens.requests')",
      reviewDocumentAskAction: "requireStaff(locale, 'citizens.requests')",
      issueAccountCodeAction: "requireStaff(locale, 'citizens.access')",
      emailResetCodeAction: "requireStaff(locale, 'citizens.access')",
      requestCitizenDetailsAction: "requireStaff(locale, 'citizens.requests')",
      // عرض الأشغال للحريف: يبعثه ويسحبه من له قرار المطالب، ويجاوب عنه الحريف
      sendClientOfferAction: "requireStaff(locale, 'citizens.offer')",
      withdrawClientOfferAction: "requireStaff(locale, 'citizens.offer')",
      respondClientOfferAction: 'requireCitizen(locale)',
      saveOfferAction: "requireStaff(locale, 'citizens.models')",
      setOfferStatusAction: "requireStaff(locale, 'citizens.models')",
      saveModelAction: "requireStaff(locale, 'citizens.models')",
      setModelStatusAction: "requireStaff(locale, 'citizens.models')",
      // عدد النماذج في الصفحات العمومية (30/11/2026)
      saveModelSettingsAction: "requireStaff(locale, 'citizens.models')",
      uploadModelImageAction: "requireStaff(locale, 'citizens.models')",
      deleteModelImageAction: "requireStaff(locale, 'citizens.models')",
      saveWorkItemPricesAction: "requireStaff(locale, 'rates.workitems')",
      saveWorkItemAction: "requireStaff(locale, 'rates.workitems')",
      saveSimulatorRatesAction: "requireStaff(locale, 'rates.simulator')",
      saveFaciliteAction: "requireStaff(locale, 'rates.simulator')",
      saveConstructionMethodAction: "requireStaff(locale, 'rates.simulator')",
      saveSimulatorOptionsAction: "requireStaff(locale, 'rates.simulator')",
      publishSimulatorAction: "requireStaff(locale, 'rates.publish')",
      saveDoorEmailAction: 'requireCitizen(locale)',
      submitComplementAction: 'requireCitizen(locale)',
      saveSimulationAction: 'requireCitizen(locale)',
      depositRequestAction: 'requireCitizen(locale)',
      uploadMyDocumentAction: 'requireCitizen(locale)',
      sendAskedDocumentAction: 'requireCitizen(locale)',
      addMyFileAction: 'requireCitizen(locale)',
      markNotificationsReadAction: 'requireCitizen(locale)',
      // «الإعدادات» (08/12/2026): الحريف يبدّل تفاصيلو، كلمة السرّ، رقمو (بكود SMS) ولّا يسكّر حسابو — حسابو هو برك
      saveMyDetailsAction: 'requireCitizen(locale)',
      setMyPasswordAction: 'requireCitizen(locale)',
      requestPhoneChangeAction: 'requireCitizen(locale)',
      resendPhoneChangeAction: 'requireCitizen(locale)',
      cancelPhoneChangeAction: 'requireCitizen(locale)',
      confirmPhoneChangeAction: 'requireCitizen(locale)',
      closeMyAccountAction: 'requireCitizen(locale)',
      // الجرس في كلّ الفضاءات (21/11/2026): إشعارات صاحب الجلسة، أيّاً كان
      markMyNotificationsReadAction: 'requireSession(locale)',
      // «العرض» (21/11/2026): كلّ واحد يسجّل اختياراتو في حسابو هو
      saveDisplayAction: 'requireSession(locale)',
      // «سجّل شركتك» وهو داخل (الحساب الواحد، 26/11/2026): الشركة تتربط بحسابو هو
      linkCompanyAction: 'requireSession(locale)',
      // الوثائق الكبار (30/11/2026): عنوان رفع لـ«pending/» برك — العملية اللي تسجّل الوثيقة تفحص المطلب ولّا المشروع
      prepareLargeUploadAction: 'requireSession(locale)',
      openClientSpaceAction: 'requireSession(locale)',
      // «أكمل إيميلك» (10/12/2026): his own e-mail, on his own files; the team is refused inside
      savePersonEmailAction: 'requireSession(locale)',
      // البحث في الإدارة (10/12/2026): قراءة برك؛ كلّ مجموعة تتقرا كان لمولى صلاحية صفحتها (SEARCH_RIGHT)
      adminSearchAction: 'requireStaff(locale)',
      setRolePermissionsAction: "requireStaff(locale, 'users.manage')",
      resetRolePermissionsAction: "requireStaff(locale, 'users.manage')",
      saveCompanyAction: 'requireSupplier(locale)',
      addProductAction: 'requireSupplier(locale)',
      proposePriceAction: 'requireSupplier(locale)',
      removeProductAction: 'requireSupplier(locale)',
      saveMyCategoriesAction: 'requireSupplier(locale)',
      saveMyZoneAction: 'requireSupplier(locale)',
      removeMyZoneAction: 'requireSupplier(locale)',
      proposeMaterialAction: 'requireSupplier(locale)',
      uploadProductDocumentAction: 'requireSupplier(locale)',
      deleteProductDocumentAction: 'requireSupplier(locale)',
      submitQuoteAction: 'requireSupplier(locale)',
      markSupplierNotificationsReadAction: 'requireSupplier(locale)',
      // «حسابي» للشركة/المعماري (10/12/2026): الاسم وكلمة السرّ — حسابو هو برك (requireSupplier)
      saveMyAccountNameAction: 'requireSupplier(locale)',
      setMyAccountPasswordAction: 'requireSupplier(locale)',
      requestMyPhoneChangeAction: 'requireSupplier(locale)',
      resendMyPhoneChangeAction: 'requireSupplier(locale)',
      cancelMyPhoneChangeAction: 'requireSupplier(locale)',
      confirmMyPhoneChangeAction: 'requireSupplier(locale)',
      requestMyEmailChangeAction: 'requireSupplier(locale)',
      resendMyEmailChangeAction: 'requireSupplier(locale)',
      cancelMyEmailChangeAction: 'requireSupplier(locale)',
      confirmMyEmailChangeAction: 'requireSupplier(locale)',
      // الشركاء والباكات (المرحلة 1 من وجهة 18/11/2026)
      savePackAction: "requireStaff(locale, 'suppliers.packs')",
      savePackSettingsAction: "requireStaff(locale, 'suppliers.packs')",
      subscribePartnerAction: "requireStaff(locale, 'suppliers.subscribe')",
      giftPartnerMonthsAction: "requireStaff(locale, 'suppliers.subscribe')",
      // طلبات الباكات (21/11/2026): القبول والتنحية لمن يسيّر الشركاء
      approvePackRequestAction: "requireStaff(locale, 'suppliers.subscribe')",
      dismissPackRequestAction: "requireStaff(locale, 'suppliers.subscribe')",
      // «التجربة 3 شهور» (14/12/2026): الفريق يبداها، والمزوّد يطلبها من صفحتو
      startTrialAction: "requireStaff(locale, 'suppliers.subscribe')",
      cancelSubscriptionAction: "requireStaff(locale, 'suppliers.subscribe')",
      startSubscriptionNowAction: "requireStaff(locale, 'suppliers.subscribe')",
      markPackInvoicePaidAction: "requireStaff(locale, 'suppliers.invoices')",
      cancelPackInvoiceAction: "requireStaff(locale, 'suppliers.invoices')",
      setPartnerTradeAction: "requireStaff(locale, 'suppliers.approve')",
      savePartnerProfileAction: 'requireSupplier(locale)',
      uploadPartnerPhotoAction: 'requireSupplier(locale)',
      removePartnerPhotoAction: 'requireSupplier(locale)',
      addCoverPhotoAction: 'requireSupplier(locale)',
      setCoverPhotoAction: 'requireSupplier(locale)',
      addPartnerBranchAction: 'requireSupplier(locale)',
      removePartnerBranchAction: 'requireSupplier(locale)',
      requestPackAction: 'requireSupplier(locale)',
      // «صفحتي للعموم» (05/12/2026): الحفظ، النشر، قطعة في سطر، والفعل اللي يقعد في الشاشة
      savePartnerPageAction: 'requireSupplier(locale)',
      publishPartnerPageAction: 'requireSupplier(locale)',
      requestTrialAction: 'requireSupplier(locale)',
      quickArticleAction: 'requireSupplier(locale)',
      stayPartnerPageAction: 'requireSupplier(locale)',
      // فضاء الشريك كيما «استوديو التصميم» (P1–P5، 07/12/2026): الخطوات، القطع، النموذج، الردّ على الطلب
      savePageStepAction: 'requireSupplier(locale)',
      quickItemAction: 'requireSupplier(locale, { house: true })',
      quickDraftItemAction: 'requireSupplier(locale, { house: true })',
      publishItemAction: 'requireSupplier(locale, { house: true })',
      draftItemAction: 'requireSupplier(locale, { house: true })',
      itemPriceAction: 'requireSupplier(locale, { house: true })',
      quickModelAction: 'requireSupplier(locale)',
      replyLeadAction: 'requireSupplier(locale)',
      declineLeadAction: 'requireSupplier(locale)',
      stayEspaceAction: 'requireSupplier(locale, { house: true })',
      resubmitCompanyAction: 'requireSupplier(locale)',
      markLeadsSeenAction: 'requireSupplier(locale)',
      // «باش ما نضيّعو حدّ» (19/11/2026): مستوى جديد، ومتابعة الشركاء
      createPackAction: "requireStaff(locale, 'suppliers.packs')",
      addPartnerFollowupAction: "requireStaff(locale, 'suppliers.followup')",
      // الإيميل للشركاء (19/11/2026): تذكير من لوحة المتابعة، ورسالة تجربة
      sendPartnerReminderAction: "requireStaff(locale, 'suppliers.email')",
      sendTestEmailAction: "requireStaff(locale, 'suppliers.email')",
      // الإيميلات (21/11/2026): الأدوار والتجربة لمن يسيّر الحسابات، والمكتوب باليد حسب لمن
      saveEmailSettingsAction: "requireStaff(locale, 'users.manage')",
      sendTestToAction: "requireStaff(locale, 'users.manage')",
      // الرسائل القصيرة (23/11/2026): مفتوح أو مسكّر، اسم المرسل، الحدود — لمن يسيّر الحسابات
      saveSmsSettingsAction: "requireStaff(locale, 'users.manage')",
      sendDirectEmailAction: "requireStaff(locale, audience === 'client' ? 'citizens.email' : 'suppliers.email')",
      // البانيير الإشهاري وطلبات المهنيين (19/11/2026، مساءً)
      saveBannerSloganAction: 'requireSupplier(locale)',
      decideBannerSloganAction: "requireStaff(locale, 'suppliers.content')",
      setProApplicationStatusAction: "requireStaff(locale, 'suppliers.followup')",
      // «شركات نتّصل بها» (20/11/2026)، ثمّ الـCRM متاع الشركاء (25/11/2026): البطاقة، المرحلة، الاتصال، الربط
      addProspectAction: "requireStaff(locale, 'suppliers.followup')",
      saveProspectCardAction: "requireStaff(locale, 'suppliers.followup')",
      // «عندك شي مقرّ آخر؟» (04/12/2026)
      addProspectBranchAction: "requireStaff(locale, 'suppliers.followup')",
      removeProspectBranchAction: "requireStaff(locale, 'suppliers.followup')",
      setProspectStageAction: "requireStaff(locale, 'suppliers.followup')",
      addProspectContactAction: "requireStaff(locale, 'suppliers.followup')",
      linkProspectPartnerAction: "requireStaff(locale, 'suppliers.followup')",
      // الدفعة الثانية (25/11/2026): التوزيع، إدخال قائمة، الدعوة
      assignProspectsAction: "requireStaff(locale, 'suppliers.followup')",
      // مهمّة من الإدارة للعون (11/12/2026)
      createProspectMissionAction: "requireStaff(locale, 'suppliers.followup')",
      // قصّة النجاح متاع العون (11/12/2026): العون يكتب (صاحب البطاقة، يتفحص في العملية)، اللي يتابع الشركاء يقرّر
      saveStoryTextAction: "requireStaff(locale, 'suppliers.read')",
      uploadAgentStoryPhotosAction: "requireStaff(locale, 'suppliers.read')",
      prepareAgentStoryVideoAction: "requireStaff(locale, 'suppliers.read')",
      saveAgentStoryVideoAction: "requireStaff(locale, 'suppliers.read')",
      removeStoryMediaAction: "requireStaff(locale, 'suppliers.read')",
      sendStoryAction: "requireStaff(locale, 'suppliers.read')",
      reviewStoryAction: "requireStaff(locale, 'suppliers.followup')",
      cancelProspectMissionAction: "requireStaff(locale, 'suppliers.followup')",
      importProspectsAction: "requireStaff(locale, 'suppliers.followup')",
      inviteProspectAction: "requireStaff(locale, 'suppliers.followup')",
      // مهام المعماريين (25/11/2026): الفريق يكلّف ويقرّر، والمعماري يجاوب على مهامو هو
      createMissionAction: "requireStaff(locale, 'projects.missions')",
      shareMissionDocumentsAction: "requireStaff(locale, 'projects.missions')",
      decideMissionAction: "requireStaff(locale, 'projects.missions')",
      offerMissionAction: 'requireSupplier(locale)',
      declineMissionAction: 'requireSupplier(locale)',
      uploadMissionDocumentAction: 'requireSupplier(locale)',
      deliverMissionAction: 'requireSupplier(locale)',
      // الإحالات وجاهزية الفتح (25/11/2026): الشريك يعرّفنا بشريك، والمنسّق يختار الأصناف الأساسية
      referPartnerAction: 'requireSupplier(locale)',
      saveOpeningSettingsAction: "requireStaff(locale, 'suppliers.followup')",
      // تقرير الجمعة بالإيميل للمدير العامّ (25/11/2026)
      sendWeeklyReportAction: "requireStaff(locale, 'suppliers.followup')",
      // «مخابر ومكاتب مراقبة» (20/11/2026): لمشاريع الشركة
      setProviderStatusAction: "requireStaff(locale, 'projects.providers')",
      addProviderAction: "requireStaff(locale, 'projects.providers')",
      // المساحات الإشهارية (19/11/2026، ليلاً): الإعلانات، أثمان المساحتين، وطلبات المعلنين
      createAdAction: "requireStaff(locale, 'suppliers.ads')",
      setAdActiveAction: "requireStaff(locale, 'suppliers.ads')",
      saveAdSpaceAction: "requireStaff(locale, 'suppliers.ads')",
      setAdRequestStatusAction: "requireStaff(locale, 'suppliers.ads')",
      // المعماري في الصدارة (19/11/2026): شعار الشريك، وتصاميم المعماري باسمه
      uploadPartnerLogoAction: 'requireSupplier(locale)',
      removePartnerLogoAction: 'requireSupplier(locale)',
      saveMyModelAction: 'requireSupplier(locale)',
      uploadMyModelImageAction: 'requireSupplier(locale)',
      deleteMyModelImageAction: 'requireSupplier(locale)',
      submitMyModelAction: 'requireSupplier(locale)',
      refuseModelProposalAction: "requireStaff(locale, 'citizens.models')",
      // «حسابي»: كلّ موظّف يبدّل كلمة سرّه — وهي العملية الوحيدة المفتوحة لمن دخل بكلمة مؤقّتة
      changeStaffPasswordAction: 'requireStaff(locale, undefined, { allowTemporary: true })',
      // كاتالوج الاختيارات (المرحلة 2)
      // كونتوات المنتوجات متاع الإدارة (22/12/2026): المدير وحدو
      createHouseAccountAction: "requireStaff(locale, 'users.manage')",
      setTeamProductsAction: "requireStaff(locale, 'users.manage')",
      addTeamProductAction: 'requireHouseTeam(locale)',
      saveTeamProductAction: 'requireHouseTeam(locale)',
      archiveTeamProductAction: 'requireHouseTeam(locale)',
      addTeamProductPhotoAction: 'requireHouseTeam(locale)',
      removeTeamProductPhotoAction: 'requireHouseTeam(locale)',
      setHousePasswordAction: "requireStaff(locale, 'users.manage')",
      setHouseStatusAction: "requireStaff(locale, 'users.manage')",
      saveArticleAction: 'requireSupplier(locale, { house: true })',
      setArticleArchivedAction: 'requireSupplier(locale, { house: true })',
      uploadArticlePhotoAction: 'requireSupplier(locale, { house: true })',
      removeArticlePhotoAction: 'requireSupplier(locale, { house: true })',
      decideArticleAction: "requireStaff(locale, 'suppliers.content')",
      publishArticlesAction: "requireStaff(locale, 'suppliers.content')",
      saveChoiceCategoryAction: "requireStaff(locale, 'suppliers.choices')",
      // «مشروعي» (المرحلة 3)
      saveBoardAction: 'requireCitizen(locale)',
      chooseArticleAction: 'requireCitizen(locale)',
      removeChoiceAction: 'requireCitizen(locale)',
      setPickQuantityAction: 'requireCitizen(locale)',
      chooseArchitectAction: 'requireCitizen(locale)',
      sendBoardAction: 'requireCitizen(locale)',
      // التشطيبات لكلّ مشروع (08/12/2026): سلّته تولّي سلّة مطلب من مطالبه
      pickProjectAction: 'requireCitizen(locale)',
      // من الاختيارات إلى الديفي (المرحلة 4)
      boardToEstimateAction: "requireStaff(locale, 'estimates.prepare')",
      // «اعمل مشروع من المطلب» (26/11/2026): يفتح مشروعاً، ويلزمو زادة يعالج المطالب
      projectFromRequestAction: "requireStaff(locale, 'projects.file')",
      // متابعة الحضيرة: الفريق والمهامّ والقصّة لمن يدير؛ تقرير اليوم وصوره لمن يعمل؛
      // المصادقة (المصاريف تدخل الدفتر) والنشر لمن يصادق
      addSiteMemberAction: "requireStaff(locale, 'sites.team')",
      removeSiteMemberAction: "requireStaff(locale, 'sites.team')",
      saveSiteTaskAction: "requireStaff(locale, 'sites.tasks')",
      assignSiteTaskAction: "requireStaff(locale, 'sites.tasks')",
      loadPhaseTasksAction: "requireStaff(locale, 'sites.tasks')",
      deleteSiteTaskAction: "requireStaff(locale, 'sites.tasks')",
      setSiteTaskStatusAction: "requireStaff(locale, 'sites.work')",
      setPhaseProgressAction: "requireStaff(locale, 'sites.tasks')",
      saveReportDayAction: "requireStaff(locale, 'sites.work')",
      // الخدّامة بأسمائهم (24/11/2026): الباب للداخل إلى الحضيرة، ثمّ costsGate يطلب «يكتب خدّامة اليوم»
      addReportWorkerAction: "requireStaff(locale, 'sites.work')",
      saveCrewAction: "requireStaff(locale, 'sites.work')",
      copyLastCrewAction: "requireStaff(locale, 'sites.work')",
      sendSiteNeedAction: "requireStaff(locale, 'sites.supply')",
      // استلام السلعة من الحضيرة (25/11/2026): علامتها هي، ثمّ باب الحضيرة — لا «يسجّل استلام» الشراءات
      recordSiteDeliveryAction: "requireStaff(locale, 'sites.receive')",
      uploadDeliveryNoteAction: "requireStaff(locale, 'sites.receive')",
      decideSiteNeedAction: "requireStaff(locale, 'purchases.needs')",
      // «اطلب ديفي» من طلب الشيف (11/12/2026): يعمل مطلب شراء؛ الموافقة على الطلب اللي يستنّى تطلب purchases.needs زادة
      askNeedQuotesAction: "requireStaff(locale, 'purchases.request')",
      // «اختار الشركة هذي» (القطعة 3أ): يعمل الطلبية ويبعثها؛ المطلب اللي يستنّى يحتاج purchases.validate زادة
      chooseNeedSupplierAction: "requireStaff(locale, 'purchases.order')",
      // «أخذت السلعة وخلّصت من عهدتي» (الشراءات 3ب-1): فريق الحضيرة اللي يستلم السلعة (+ getSiteAccess().receive)
      payPickupFromFloatAction: "requireStaff(locale, 'sites.receive')",
      // «عمّر السوم اللي عطاتهولنا الشركة» (الشراءات 3ب-2): اللي يبعث طلب الديفي
      enterOfficeQuoteAction: "requireStaff(locale, 'purchases.request')",
      // النقلة كطلب وحدها (25/11/2026): يطلبها من أُعطي ذلك، يقرّر فيها من أُعطي القرار، وتُسجَّل في المصاريف بباب التقرير
      sendSiteTransportAction: "requireStaff(locale, 'sites.transport')",
      decideSiteTransportAction: "requireStaff(locale, 'purchases.transport')",
      recordTransportCostAction: "requireStaff(locale, 'sites.work')",
      addSiteAdvanceAction: "requireStaff(locale, 'expenses.advance')",
      // طلب العهدة (30/11/2026): الطلب والإلغاء من الحضيرة (باب الحضيرة + يسيّرها + في فريقها)، والقرار لمن يعطي العهدة
      requestSiteAdvanceAction: "requireStaff(locale, 'sites.work')",
      // سلّة المشاريع (30/11/2026)
      trashProjectAction: "requireStaff(locale, 'projects.delete')",
      restoreProjectAction: "requireStaff(locale, 'projects.delete')",
      purgeProjectAction: "requireStaff(locale, 'projects.delete')",
      trashPartnersAction: "requireStaff(locale, 'suppliers.delete')",
      restorePartnersAction: "requireStaff(locale, 'suppliers.delete')",
      purgePartnersAction: "requireStaff(locale, 'suppliers.delete')",
      // خدّامة الحضيرة وخلاص السبت (30/11/2026): باب الحضيرة + يكتب الخدّامة (ولّا يصادق للأجرة)
      addSiteWorkerAction: "requireStaff(locale, 'sites.work')",
      editSiteWorkerAction: "requireStaff(locale, 'sites.work')",
      setWorkerRateAction: "requireStaff(locale, 'sites.validate')",
      payWorkerAction: "requireStaff(locale, 'sites.work')",
      advanceWorkerAction: "requireStaff(locale, 'sites.work')",
      recordWorkerMoveAction: "requireStaff(locale, 'sites.work')",
      cancelWorkerPaymentAction: "requireStaff(locale, 'expenses.cancel')",
      // كشف الحساب (30/11/2026): خلاص من المكتب، رجوع فلوس من العهدة، وإلغاؤه
      recordOfficePaymentAction: "requireStaff(locale, 'expenses.pay')",
      recordFloatReturnAction: "requireStaff(locale, 'expenses.advance')",
      cancelFloatReturnAction: "requireStaff(locale, 'expenses.cancel')",
      cancelSiteAdvanceRequestAction: "requireStaff(locale, 'sites.work')",
      decideSiteAdvanceRequestAction: "requireStaff(locale, 'expenses.advance')",
      cancelSiteAdvanceAction: "requireStaff(locale, 'expenses.cancel')",
      addReportCostAction: "requireStaff(locale, 'sites.work')",
      removeReportCostAction: "requireStaff(locale, 'sites.work')",
      uploadSitePhotosAction: "requireStaff(locale, 'sites.work')",
      addSiteVideoAction: "requireStaff(locale, 'sites.work')",
      prepareReportVideoAction: "requireStaff(locale, 'sites.work')",
      saveReportVideoAction: "requireStaff(locale, 'sites.work')",
      removeSiteMediaAction: "requireStaff(locale, 'sites.work')",
      submitSiteReportAction: "requireStaff(locale, 'sites.work')",
      returnSiteReportAction: "requireStaff(locale, 'sites.validate')",
      validateSiteReportAction: "requireStaff(locale, 'sites.validate')",
      // نفس الباب (storyDoor)، ثمّ «مسؤول النشر والمونتاج» وحدو (access.publisher، 25/11/2026) — محروس في tests/montage.test.ts
      saveStoryAction: "requireStaff(locale, 'sites.work')",
      setStoryMediaAction: "requireStaff(locale, 'sites.work')",
      addStoryMemberAction: "requireStaff(locale, 'sites.team')",
      removeStoryMemberAction: "requireStaff(locale, 'sites.team')",
      // «ما فما حتى واحد ينشر … إلا اللي مش نعطيوه البوبليكاسيون» (25/11/2026)
      publishStoryAction: "requireStaff(locale, 'media.publish')",
      // المونتاج والنشر (25/11/2026): ينحّي ويرجّع، الفيديو النهائي، وروابط المنشورات
      discardMediaAction: "requireStaff(locale, 'media.publish')",
      prepareFinalVideoAction: "requireStaff(locale, 'media.publish')",
      saveFinalVideoAction: "requireStaff(locale, 'media.publish')",
      savePostAction: "requireStaff(locale, 'media.publish')",
      removePostAction: "requireStaff(locale, 'media.publish')",
      // الربط مع Meta (25/11/2026): النشر المباشر على فيسبوك وإنستغرام، وفكّ الربط — محروس في tests/meta.test.ts
      publishFacebookAction: "requireStaff(locale, 'media.publish')",
      publishInstagramAction: "requireStaff(locale, 'media.publish')",
      finishInstagramAction: "requireStaff(locale, 'media.publish')",
      disconnectMetaAction: "requireStaff(locale, 'media.publish')",
      // المنشورات (30/11/2026): مسؤول النشر والمونتاج
      saveSocialTextAction: "requireStaff(locale, 'media.publish')",
      approveSocialAction: "requireStaff(locale, 'media.publish')",
      refuseSocialAction: "requireStaff(locale, 'media.publish')",
      reopenSocialAction: "requireStaff(locale, 'media.publish')",
      retrySocialAction: "requireStaff(locale, 'media.publish')",
      confirmInstagramAction: "requireStaff(locale, 'media.publish')",
      markSocialDoneAction: "requireStaff(locale, 'media.publish')",
      // «الحاسبة الذكية»، مرصد الأسوام ودليل الشركات (05/12/2026): نفس أبواب المحاكي، الأسوام ومتابعة الشركاء
      saveHasibaAction: "requireStaff(locale, 'rates.simulator')",
      toggleHasibaAction: "requireStaff(locale, 'rates.publish')",
      resetHasibaAction: "requireStaff(locale, 'rates.simulator')",
      // برنامج «لبنة بلبنة»: نفس صلاحيات الحاسبة — الأرقام لصاحب الأسوام، والفتح والغلق لمن ينشر
      saveLbinaAction: "requireStaff(locale, 'rates.simulator')",
      toggleLbinaAction: "requireStaff(locale, 'rates.publish')",
      resetLbinaAction: "requireStaff(locale, 'rates.simulator')",
      savePriceWatchAction: "requireStaff(locale, 'prices.manage')",
      togglePriceWatchAction: "requireStaff(locale, 'prices.manage')",
      saveDirectoryAction: "requireStaff(locale, 'suppliers.followup')",
      setConsultationStatusAction: "requireStaff(locale, 'citizens.requests')",
      // «بطاقة اللّبنة» (11/12/2026): الحريف يطلب، الشريك يحطّ تخفيضو، والفريق يصلّحو ويتبع الطلبات
      requestCardAction: 'requireCitizen(locale)',
      // Saif 17/12/2026: البطاقة مخبّية حتّى يكثرو الشركاء — نفس باب «لبنة بلبنة» (الفتح والغلق)
      setCardPublicAction: "requireStaff(locale, 'rates.publish')",
      saveMyCardDiscountAction: 'requireSupplier(locale)',
      // «بطاقاتي المجّانية» (12/12/2026): الشريك يعطي بطاقات باكو ويلغيها، متاعو هو برك
      givePackCardAction: 'requireSupplier(locale)',
      cancelPackCardAction: 'requireSupplier(locale)',
      recordCardUseAction: 'requireSupplier(locale)',
      decideCardUseAction: 'requireCitizen(locale)',
      saveSupplierCardAction: "requireStaff(locale, 'suppliers.file')",
      setCardRequestStatusAction: "requireStaff(locale, 'citizens.requests')",
  activateCardAction: "requireStaff(locale, 'citizens.requests')",
  cancelCardAction: "requireStaff(locale, 'citizens.requests')",
      // التجديد (11/12/2026): الحريف يطلب التجديد، والفريق يقبض ويجدّد
      requestCardRenewalAction: 'requireCitizen(locale)',
      renewCardAction: "requireStaff(locale, 'citizens.requests')",
      // «اقتراحي وتجربتي» (06/12/2026): الحريف يبعث تقييمه وفيديو تجربته، والمونتاج يدير النشر
      prepareIqtirahiVideoAction: 'requireCitizen(locale)',
      submitIqtirahiAction: 'requireCitizen(locale)',
      updateIqtirahiStatusAction: "requireStaff(locale, 'media.publish')",
      // المرحلة 1 — ملفّ الأعمال، كاتالوغات ومشاريع المزوّد، والردود الأربعة على الطلبات والمهام
      createCollectionAction: 'requireSupplier(locale)',
      deleteCollectionAction: 'requireSupplier(locale)',
      createCatalogAction: 'requireSupplier(locale)',
      deleteCatalogAction: 'requireSupplier(locale)',
      createPartnerProjectAction: 'requireSupplier(locale)',
      deletePartnerProjectAction: 'requireSupplier(locale)',
      uploadProjectPhotoAction: 'requireSupplier(locale)',
      removeProjectPhotoAction: 'requireSupplier(locale)',
      requestRfqDetailsAction: 'requireSupplier(locale)',
      declineRfqAction: 'requireSupplier(locale)',
      addAlternativeSupplierAction: "requireStaff(locale, 'purchases.request')",
      replyRfqMessageAction: "requireStaff(locale, 'purchases.request')",
      clarifyMissionAction: 'requireSupplier(locale)',
      provisionalMissionAction: 'requireSupplier(locale)',
      replyMissionMessageAction: "requireStaff(locale, 'projects.missions')",
      // المرحلة 2 — طلب لقاء المعماري من ملفّ الحريف، واعتماد عرض المزوّد لإدخاله في الديفي
      requestArchitectMeetingAction: 'requireCitizen(locale)',
      importQuoteToDevisAction: "requireStaff(locale, 'estimates.prepare')",
      // باك-أوفيس «استوديو التصميم» (07/12/2026): الباك المعروض على الشريك (A2)، ومحضر التسليم (A4: + المصادقة ولّا الحضائر الكلّ)
      offerPackAction: "requireStaff(locale, 'suppliers.followup')",
      saveHandoverAction: "requireStaff(locale, 'sites.work')",
      // المهام بالكعبة (T0 … T8، 07/12/2026): المدير يعطي المهام؛ وكلّ عملية مهمّة تطلب مهمّتها هي (مخزّنة للشخص، والورشة
      // في نطاقها) — tests/espaces-equipe.test.ts. تقرير الجمعة يصادق عليه صاحب «يصادق» كيما تقرير اليوم (requireRapport).
      saveUserTasksAction: "requireStaff(locale, 'users.manage')",
      tachePhotoUploadAction: "requireTask(locale, 'photo')",
      tacheVideoPrepareAction: "requireTask(locale, 'photo')",
      tacheVideoSaveAction: "requireTask(locale, 'photo')",
      tacheStoryMediaAction: "requireTask(locale, 'histoires')",
      tacheStorySaveAction: "requireTask(locale, 'histoires')",
      tacheStorySendAction: "requireTask(locale, 'histoires')",
      tacheStoryPublishAction: "requireTask(locale, 'histoires')",
      tacheFeedbackAction: "requireTask(locale, 'histoires')",
      tacheProspectCreateAction: "requireTask(locale, 'commercial')",
      tachePackOfferAction: "requireTask(locale, 'commercial')",
      tacheVisitResultAction: "requireTask(locale, 'commercial')",
      tacheAttendanceAction: "requireTask(locale, 'khlas')",
      tacheAttendanceSendAction: "requireTask(locale, 'khlas')",
      tacheAdvanceAction: "requireTask(locale, 'khlas')",
      tachePayAction: "requireTask(locale, 'khlas')",
      tacheFloatRequestAction: "requireTask(locale, 'khlas')",
      tacheNeedAction: "requireTask(locale, 'besoins')",
      tacheNeedArrivedAction: "requireTask(locale, 'besoins')",
      tacheOrderAction: "requireTask(locale, 'achats')",
      tacheTruckAction: "requireTask(locale, 'achats')",
      tacheNeedRefuseAction: "requireTask(locale, 'achats')",
      tacheWeeklySendAction: "requireTask(locale, 'rapport')",
      tacheWeeklyDecideAction: 'requireRapport(locale)',
      tacheMetreQtyAction: "requireTask(locale, 'devis')",
      tacheMetreAddAction: "requireTask(locale, 'devis')",
      tacheMetrePasteAction: "requireTask(locale, 'devis')",
      tacheMetreSendAction: "requireTask(locale, 'devis')",
      // ملفّ الموظّف (فريق اللّبنة، المرحلة الأولى)
      openStaffFileAction: "requireStaff(locale, 'staff.manage')",
      assignStaffAction: "requireStaff(locale, 'staff.manage')",
      saveStaffFileAction: "requireStaff(locale, 'staff.manage')",
      leaveStaffAction: "requireStaff(locale, 'staff.manage')",
      savePositionAction: "requireStaff(locale, 'staff.manage')",
      saveDepartmentAction: "requireStaff(locale, 'staff.manage')",
      // قواعد البريم (11/12/2026)
      savePrimeRuleAction: "requireStaff(locale, 'staff.manage')",
      setPrimeRuleActiveAction: "requireStaff(locale, 'staff.manage')",
      savePrimeSettingsAction: "requireStaff(locale, 'staff.manage')",
      // السطور اليدوية (القطعة 2، 11/12/2026)
      addPrimeLineAction: "requireStaff(locale, 'staff.manage')",
      removePrimeLineAction: "requireStaff(locale, 'staff.manage')",
      // كشف البريم (القطعة 3أ، 11/12/2026): التسكير والمراجعة والقبول بـstaff.manage (والقبول للمدير العامّ في الشفرة)، والخلاص بحقّ الخلاص
      closePrimeQuarterAction: "requireStaff(locale, 'staff.manage')",
      addPrimeAdjustmentAction: "requireStaff(locale, 'staff.manage')",
      removePrimeAdjustmentAction: "requireStaff(locale, 'staff.manage')",
      approvePrimeStatementAction: "requireStaff(locale, 'staff.manage')",
      reopenPrimeStatementAction: "requireStaff(locale, 'staff.manage')",
      payPrimeRowAction: "requireStaff(locale, 'expenses.pay')",
      // «الفريق» (12/12/2026): قواعد النقاط والأخبار للمدير برك
      savePointRuleAction: "requireStaff(locale, 'staff.manage')",
      removePointRuleAction: "requireStaff(locale, 'staff.manage')",
      postTeamNewsAction: "requireStaff(locale, 'staff.manage')",
      closeMonthAction: "requireStaff(locale, 'staff.manage')",
      reopenMonthAction: "requireStaff(locale, 'staff.manage')",
      updateTeamNewsAction: "requireStaff(locale, 'staff.manage')",
    }
    const seen: string[] = []
    for (const f of files.filter((p) => p.replace(/\\/g, '/').startsWith('lib/actions/'))) {
      const src = readFileSync(f, 'utf8')
      for (const m of src.matchAll(/export async function (\w+)\(/g)) {
        const name = m[1]
        if (PUBLIC.includes(name)) continue
        seen.push(name)
        expect(REQUIRED[name], `عملية جديدة بلا سطر في الجدول: ${name}`).toBeTruthy()
        const head = src.slice(m.index, m.index + 600)
        expect(head.includes(`await ${REQUIRED[name]}`), `${name} يجب أن يطلب ${REQUIRED[name]}`).toBe(true)
      }
    }
    expect(seen.sort()).toEqual(Object.keys(REQUIRED).sort())
  })

  it('كلّ عملية (server action) تبدأ بفحص الهويّة', () => {
    for (const f of files.filter((p) => p.replace(/\\/g, '/').startsWith('lib/actions/'))) {
      const src = readFileSync(f, 'utf8')
      const actions = [...src.matchAll(/export async function (\w+)\(/g)].map((m) => m[1])
      for (const name of actions) {
        // الدخول والخروج والتسجيل هي ما قبل الهويّة — كلّ ما عداها محروس
        if (PUBLIC.includes(name)) continue
        const body = src.slice(src.indexOf(`export async function ${name}(`))
        const head = body.slice(0, 600)
        // requireTask / requireRapport (المهام بالكعبة): الجلسة أوّلاً، ثمّ المهمّة ونطاقها (lib/tache-access.ts)
        expect(/await require(Staff|Supplier|Citizen|Session|Task|Rapport|HouseTeam)\(/.test(head), `${f}: ${name} بلا فحص هويّة`).toBe(true)
      }
    }
  })
})
