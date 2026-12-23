import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { LOCKED_PERMISSIONS, PERMISSIONS, RETIRED_PERMISSIONS, ROLE_MATRIX, effectivePermissions, overridesFor } from '@/lib/rbac'
import { RIGHTS_GROUPS } from '@/lib/rights'

/**
 * الصلاحيات بالشخص وبالتفصيل — صاحب المشروع، 24/11/2026 (كلام منطوق):
 *   «أنا عطيت الشيف دو بروجي صلاحيات … زدتو الأسعار، أنا ما نقصدش بالأسعار نقصد بالمصروف … يظهروا له كان
 *   المشاريع اللي عطيناهم له … نحب ندقق أكثر في الصلاحيات، نقسمهم أكثر ونوضحوهم أكثر … نجم نعطيه صلاحية
 *   باش يخلص خدام ولا ما يخلصش، واحد نعطيه وواحد ما نعطيهش … نشوفوا طريقة أخرى نوزعوا بها الأدوار تكون
 *   أسهل وأحسن.»
 *   ثمّ: «لا ما يزيدش رئيس المشروع عباد في خدمته … كل تاس تخرج لنا ويخرج لنا قدامها واش نعطيوها واش ما
 *   نعطيوهاش، ونحب تفصيل كبير في العمليات الكل.»
 *
 * الخطأ هنا يفتح باباً، فنحرس: الحساب، الأقفال في القاعدة، وأنّ الجلسة تقرأ من مصدر واحد.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270102093000_droits_personne.sql')
const AUTH = read('lib/auth.ts')
const ACTIONS = read('lib/actions/users.ts')
const SHEET = read('app/[locale]/admin/utilisateurs/[id]/page.tsx')
const LIST = read('app/[locale]/admin/utilisateurs/page.tsx')

describe('صلاحيات شخص = أدواره، ناقص ما نُزع منه، زائد ما زِيد له', () => {
  const chef = new Set<string>(ROLE_MATRIX.chef_projet)

  it('ما زِيد له يدخل، وما نُزع منه يخرج', () => {
    const held = effectivePermissions(chef, [
      { permission_code: 'budgets.read', granted: true },
      { permission_code: 'sites.pay', granted: false },
    ])
    expect(held.has('budgets.read')).toBe(true)
    expect(held.has('sites.pay')).toBe(false)
    expect(held.has('sites.costs')).toBe(true)
    // الأصل لا يتبدّل: أدوار غيره كما هي
    expect(chef.has('sites.pay')).toBe(true)
  })

  it('من اختيارات البطاقة: ما يُحفظ هو الفرق مع دوره', () => {
    // نفس ما في دوره: لا شيء يُحفظ
    expect(overridesFor(chef, [...chef])).toEqual({ grants: [], revokes: [] })
    // «يخلّص الخدّامة: لا» + «يرى الميزانية: نعم»
    const picked = [...chef].filter((p) => p !== 'sites.pay').concat('budgets.read')
    expect(overridesFor(chef, picked)).toEqual({ grants: ['projects.read', 'budgets.read'], revokes: ['sites.pay'] })
  })

  it('ما يستلزمه اختيارٌ يبقى: من يكتب الخدّامة يدخل الحضيرة ولو أُزيلت علامتها', () => {
    const picked = ['sites.pay']
    const { grants, revokes } = overridesFor(chef, picked)
    expect(revokes).toEqual(['expenses.analytics', 'sites.tasks', 'sites.costs', 'sites.supply', 'sites.receive', 'sites.transport'])
    expect(revokes).not.toContain('sites.work')
    expect(grants).toEqual([])
  })

  it('المقفولة والمقسَّمة والمجهولة لا تُكتب أبداً', () => {
    const { grants, revokes } = overridesFor(new Set(['sites.work', 'sites.manage']), ['sites.work', 'users.manage', 'supplier.self', 'sites.manage', 'x.y', '<script>'])
    expect(grants).toEqual([])
    expect(revokes).toEqual([])
    // والمدير العامّ: «إدارة الحسابات» لا تُنزع منه من البطاقة
    const admin = new Set<string>(ROLE_MATRIX.super_admin)
    expect(overridesFor(admin, []).revokes).not.toContain('users.manage')
  })
})

describe('القاعدة: الأقفال فيها، لا في الواجهة وحدها', () => {
  it('جدول الفرق مغلق على العموم، ولا تدخله الصلاحيتان المقفولتان', () => {
    expect(SQL).toContain('create table if not exists user_permissions (')
    expect(SQL).toContain('alter table user_permissions enable row level security;')
    expect(SQL).toContain("check (permission_code not in ('users.manage', 'supplier.self'))")
    expect([...LOCKED_PERMISSIONS]).toEqual(['users.manage', 'supplier.self'])
  })

  it('النظرة: لا يُنزع شيء من مدير عامّ، ولا يُزاد شيء لغير موظّف', () => {
    const view = SQL.slice(SQL.indexOf('create or replace view user_effective_permissions'), SQL.indexOf('-- بطاقة شخص تُكتب كلّها'))
    expect(view).toContain('with (security_invoker = true)')
    expect(view).toContain("where s.user_id = x.user_id and sr.code = 'super_admin'")
    expect(view).toContain("join users u on u.id = x.user_id and u.kind = 'staff'")
    expect(view).toContain('where x.granted;')
  })

  it('البطاقة تُكتب في عملية واحدة، والقاعدة ترفض: غير موظّف، مدير عامّ، مقفولة، مجهولة', () => {
    const fn = SQL.slice(SQL.indexOf('create or replace function set_user_permissions'), SQL.indexOf('-- إشعارات الفريق تتبع'))
    for (const refusal of ['user is not staff', 'user is locked', 'permission is locked', 'permission both granted and revoked', 'unknown permission']) expect(fn, refusal).toContain(`raise exception '${refusal}'`)
    expect(fn.indexOf('delete from user_permissions where user_id = p_user;')).toBeLessThan(fn.indexOf('insert into user_permissions'))
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })

  it('إشعارات الفريق تتبع الصلاحية الفعلية', () => {
    const fn = SQL.slice(SQL.indexOf('create or replace function notify_staff'), SQL.indexOf('-- ── 5.'))
    expect(fn).toContain('join user_effective_permissions e on e.user_id = u.id')
    expect(fn).not.toContain('role_permissions')
  })

  it('الصلاحية المقسَّمة تبقى في القاعدة (الكود المنشور قبلها يقرؤها) ولا تُمحى هنا', () => {
    expect([...RETIRED_PERMISSIONS]).toEqual(['sites.manage', 'expenses.manage', 'purchases.manage', 'citizens.manage', 'suppliers.manage', 'catalog.manage', 'projects.manage', 'estimates.manage', 'rates.manage', 'budgets.manage'])
    expect(SQL).not.toMatch(/delete from (role_)?permissions/)
    for (const code of RETIRED_PERMISSIONS) expect(PERMISSIONS as readonly string[], code).not.toContain(code)
  })

  it('«ما نقصدش بالأسعار نقصد بالمصروف»: الاسم يقول ما هي', () => {
    expect(SQL).toContain("('prices.manage', 'يسجّل أسعار الموادّ (لا المصاريف)'")
    expect(SQL).toContain("('expenses.manage', 'يسجّل الفواتير والدفوعات والمصاريف في الدفتر'")
    // كلّ صلاحية للموظّفين لها اسمها الواضح: المقسومة الجديدة في الإدراج، والباقي في التحيين
    // «يطلب سلعة» أُضيفت في ترحيل نهار رئيس المشروع، باسمها الواضح هي كذلك
    // وعمليات المال والشراءات المفصّلة في ترحيلها؛ و«يسجّل استلام السلعة في حضيرته» (25/11/2026) في ترحيلها
    const labels = SQL + read('supabase/migrations/20270103093000_chef_jour.sql') + read('supabase/migrations/20270104093000_droits_finances.sql') + read('supabase/migrations/20270106090000_reception_chantier.sql') + read('supabase/migrations/20270107090000_droits_fins.sql') + read('supabase/migrations/20270108090000_droits_etude.sql') + read('supabase/migrations/20270109090000_droits_budget.sql') + read('supabase/migrations/20270112090000_missions_architectes.sql') + read('supabase/migrations/20270113090000_naqla.sql') + read('supabase/migrations/20270114090000_montage.sql') + read('supabase/migrations/20270123090000_devis_perimetre.sql') + read('supabase/migrations/20270212090000_corbeille_clients.sql') + read('supabase/migrations/20270307090000_corbeille_projets.sql') + read('supabase/migrations/20270412180000_corbeille_partenaires.sql') + read('supabase/migrations/20270414090000_v4_expenses_analytics.sql') + read('supabase/migrations/20270416113700_fariq_malaf.sql') + read('supabase/migrations/20270516090000_ihsaiyat.sql')
    for (const code of PERMISSIONS.filter((p) => p !== 'supplier.self')) expect(labels, code).toContain(`('${code}', `)
  })
})

describe('الجلسة تقرأ من النظرة، ولا تحمل صلاحية مقسَّمة', () => {
  it('مصدر واحد: user_effective_permissions', () => {
    expect(AUTH).toContain("sb().from('user_effective_permissions').select('permission_code').eq('user_id', userId)")
    expect(AUTH).toContain('if (!RETIRED_PERMISSIONS.includes(row.permission_code)) permissions.add(row.permission_code)')
    expect(AUTH).not.toContain('role_permissions')
  })

  it('لا مكان في الكود يفحص الصلاحية المقسَّمة', () => {
    for (const file of ['lib/actions/sites.ts', 'lib/site-queries.ts', 'app/[locale]/admin/chantiers/page.tsx', 'app/[locale]/admin/chantiers/[id]/page.tsx', 'app/[locale]/admin/chantiers/[id]/histoire/page.tsx', 'app/[locale]/admin/chantiers/[id]/rapport/[date]/page.tsx']) {
      expect(read(file), file).not.toMatch(/sites\.manage'|access\.manager/)
    }
  })
})

describe('البطاقة: كلّ عملية وقدّامها علامتها', () => {
  it('كلّ صلاحية للموظّفين في مجموعة واحدة بالضبط', () => {
    const grouped = RIGHTS_GROUPS.flatMap((g) => [...g.codes] as string[])
    expect(new Set(grouped).size).toBe(grouped.length)
    expect([...grouped].sort()).toEqual(PERMISSIONS.filter((p) => p !== 'supplier.self').sort())
    for (const group of RIGHTS_GROUPS) {
      expect(ar.rights.groups[group.key], group.key).toBeTruthy()
      expect(fr.rights.groups[group.key], group.key).toBeTruthy()
    }
    // الحضيرة والمال قبل الكاتالوج: ما يُسأل عنه أوّلاً
    expect(RIGHTS_GROUPS.map((g) => g.key).slice(0, 2)).toEqual(['sites', 'money'])
  })

  it('لمن يدير الحسابات وحده؛ لا أحد يبدّل بطاقته، ولا بطاقة المدير العامّ', () => {
    expect(SHEET).toContain("const session = await requireStaff(locale, 'users.manage')")
    expect(SHEET).toContain('const editable = !self && !general')
    expect(SHEET).toContain('<input type="checkbox" name="grant" value={p.code} defaultChecked={on}')
    const target = ACTIONS.slice(ACTIONS.indexOf('async function sheetTarget'), ACTIONS.indexOf('async function writeOverrides'))
    expect(target).toContain("if (userId === actor.userId) redirect(withFlash(page, 'err', 'self_change'))")
    expect(target).toContain("if (!target || target.kind !== 'staff') redirect(withFlash(list, 'err', 'not_found'))")
    expect(target).toContain("if (roles.includes('super_admin')) redirect(withFlash(page, 'err', 'rights_locked'))")
  })

  it('الحفظ عبر الدالّة الواحدة، والفرق يُسجَّل في التدقيق', () => {
    expect(ACTIONS).toContain("sb().rpc('set_user_permissions', { p_user: userId, p_grants: next.grants, p_revokes: next.revokes, p_actor: actor.userId })")
    expect(ACTIONS).toContain('await audit(actor, action, \'user\', userId, { before, after: next })')
    for (const dict of [ar, fr]) {
      expect((dict.journal.actions as Record<string, string>)['user.permissions']).toBeTruthy()
      expect((dict.journal.actions as Record<string, string>)['user.permissions_reset']).toBeTruthy()
    }
  })

  it('القائمة تفتح بطاقة كلّ شخص، وجدول الأدوار يقول إنّه يبدّل الدور كلّه', () => {
    // صفحة الفريق على طريقة مزاد (02/12/2026): «كلّ عملية وحدها» في بطاقة كلّ عضو تفتح بطاقة صلاحياتو
    expect(LIST).toContain("detailsHref={`/${locale}/admin/utilisateurs/${u.id}`}")
    expect(LIST).toContain("p.module !== 'supplier' && !RETIRED_PERMISSIONS.includes(p.code)")
    expect(ar.users.matrixHint).toContain('هذا الجدول يبدّل الدور كلّه')
    expect(ar.users.matrixHint).toContain('لشخصٍ واحد افتح «صلاحياته»')
    expect(fr.users.matrixHint).toContain('Ce tableau modifie le rôle entier')
  })

  it('«يظهروا له كان المشاريع اللي عطيناهم له»: البطاقة تعرض حضائره', () => {
    expect(SHEET).toContain("sb().from('project_members').select('site_role, projects(id, ref, name, status)').eq('user_id', id)")
    expect(SHEET).toContain("hint={held.has('sites.all') ? r.sitesAll : r.sitesHint}")
  })
})
