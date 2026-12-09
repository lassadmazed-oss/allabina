import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { overridesFor, ROLE_MATRIX } from '@/lib/rbac'
import { RIGHTS_GROUPS, TEAM_SECTIONS, pickedFromSections, presetOf, sectionState } from '@/lib/rights'

const read = (p: string) => readFileSync(p, 'utf8')
const PAGE = read('app/[locale]/admin/utilisateurs/page.tsx')
const CARD = read('components/TeamAccess.tsx')
const ACTIONS = read('lib/actions/users.ts')
const ACTION = ACTIONS.slice(ACTIONS.indexOf('export async function saveTeamMemberAction('))

/** صفحة الفريق على طريقة مزاد — صاحب المشروع، 02/12/2026: «دونك كيف نتعامل معها كيف من هكاك … بالنظام هذاك» */
describe('الفريق على طريقة مزاد: الأقسام', () => {
  it('كلّ عملية للفريق في قسم واحد بالضبط، إلّا إدارة الحسابات المقفولة', () => {
    const inSections = TEAM_SECTIONS.flatMap((s) => s.codes as readonly string[])
    const staff = RIGHTS_GROUPS.flatMap((g) => g.codes as readonly string[]).filter((c) => c !== 'users.manage')
    expect([...inSections].sort()).toEqual([...staff].sort())
    expect(new Set(inSections).size).toBe(inSections.length)
    expect(inSections).not.toContain('users.manage')
  })

  it('المنشورات والمونتاج قسم وحدو (كيما «Réseaux»)، والأسماء بالزوز لغات', () => {
    expect(TEAM_SECTIONS[0]).toEqual({ key: 'publications', codes: ['media.publish'] })
    for (const s of TEAM_SECTIONS) {
      expect(ar.teamAccess.sections[s.key]).toBeTruthy()
      expect(fr.teamAccess.sections[s.key]).toBeTruthy()
    }
    expect(ar.teamAccess.custom).toBe('على القياس')
    expect(fr.teamAccess.custom).toBe('Sur mesure')
  })

  it('حالة القسم: كامل، جزئي، ولّا لا', () => {
    expect(sectionState(new Set(['purchases.read', 'purchases.request']), ['purchases.read', 'purchases.request'])).toBe('full')
    expect(sectionState(new Set(['purchases.read']), ['purchases.read', 'purchases.request'])).toBe('partial')
    expect(sectionState(new Set(), ['purchases.read'])).toBe('none')
  })

  it('من الأقسام للعمليات: المعلَّم كامل، «جزئي» يقعد كيما هو، والباقي يتنحّى؛ إدارة الحسابات ما تتمسّش', () => {
    const held = new Set(['users.manage', 'purchases.read', 'purchases.request', 'sites.work', 'sites.pay', 'media.publish'])
    const picked = pickedFromSections(held, ['money'], ['sites'])
    // المال الكلّ
    for (const c of RIGHTS_GROUPS[1].codes) expect(picked).toContain(c)
    // الحضيرة: جزئي كيما كان
    expect(picked).toContain('sites.work')
    expect(picked).toContain('sites.pay')
    expect(picked).not.toContain('sites.validate')
    // الشراءات والمنشورات موش معلَّمين
    expect(picked).not.toContain('purchases.request')
    expect(picked).not.toContain('media.publish')
    expect(picked).toContain('users.manage')
  })

  it('رئيس مشروع «على القياس» + المنشورات: تتزاد وحدها كفرق على دورو', () => {
    const fromRoles = new Set<string>(ROLE_MATRIX.chef_projet)
    // رئيس المشروع عندو من المال «تحليل المصاريف» برك (09/12/2026): القسم «جزئي»، يقعد كيما هو
    const picked = pickedFromSections(fromRoles, ['publications'], ['sites', 'money'])
    const { grants, revokes } = overridesFor(fromRoles, picked)
    expect(grants).toEqual(['media.publish'])
    expect(revokes).toEqual([])
  })

  it('الزرّ المعلَّم: دور واحد بلا تبديل ← هو؛ وإلّا «على القياس»', () => {
    expect(presetOf(['chef_projet'], false)).toBe('chef_projet')
    expect(presetOf(['chef_projet'], true)).toBe('custom')
    expect(presetOf(['admin', 'resp_achats'], false)).toBe('custom')
    expect(presetOf([], false)).toBe('custom')
  })
})

describe('الفريق على طريقة مزاد: البطاقة والحفظ', () => {
  it('الصفحة: بطاقة لكلّ عضو بالأزرار، ما عادش جدول الأدوار', () => {
    expect(PAGE).toContain('<TeamAccess')
    expect(PAGE).toContain('id={`m-${u.id}`}')
    expect(PAGE).not.toContain('setUserRolesAction')
    expect(PAGE).toContain("detailsHref={`/${locale}/admin/utilisateurs/${u.id}`}")
    // قوالب الأدوار (المصفوفة) تقعد تحت
    expect(PAGE).toContain('<RoleMatrix')
  })

  it('البطاقة: زرّ لكلّ دور + «على القياس»، «جزئي» نصف علامة، «سجّل» يتحلّ كي تتبدّل حاجة', () => {
    expect(CARD).toContain('onClick={() => setChoice(r.code)}')
    expect(CARD).toContain("onClick={() => setChoice('custom')}")
    expect(CARD).toContain("el.indeterminate = state === 'partial'")
    expect(CARD).toContain('disabled={!dirty}')
    expect(CARD).toContain('<input key={s.key} type="hidden" name="full" value={s.key} />')
    expect(CARD).toContain('<input key={s.key} type="hidden" name="keep" value={s.key} />')
    // المدير العامّ ما يتعملّوش على القياس
    expect(CARD).toContain('disabled={general}')
  })

  it('الحفظ: users.manage، موش روحو، دور بنقرة يمحي التبديلات، و«على القياس» ممنوع على المدير العامّ', () => {
    expect(ACTION).toContain("const actor = await requireStaff(locale, 'users.manage')")
    expect(ACTION).toContain("if (userId === actor.userId) redirect(withFlash(page, 'err', 'self_change'))")
    expect(ACTION).toContain("await writeOverrides(actor, userId, { grants: [], revokes: [] }, 'user.permissions_reset')")
    expect(ACTION).toContain("if (rolesBefore.includes('super_admin')) redirect(withFlash(page, 'err', 'rights_locked'))")
    expect(ACTION).toContain('overridesFor(fromRoles, pickedFromSections(held, full, keep))')
    // دور المزوّد متاع شركتو يقعد
    expect(ACTION).toContain(".in('role_id', staffIds).neq('role_id', ids[0])")
  })
})

/** «حسّن في الانترفاس بتاع البورتابل» (02/12/2026) */
describe('الفريق على التليفون', () => {
  it('البطاقة مطويّة على سطر (الدور توّا + «بدّل»)، محلولة ديما في الشاشة الكبيرة', () => {
    expect(CARD).toContain('<div className="flex items-center justify-between gap-3 sm:hidden">')
    expect(CARD).toContain("className={`${open ? 'mt-3 grid' : 'hidden'} gap-3 sm:mt-0 sm:grid`}")
    expect(CARD).toContain('{open ? labels.fold : labels.change}')
    expect(ar.teamAccess.change).toBe('بدّل')
    expect(fr.teamAccess.fold).toBe('Fermer')
  })

  it('أزرار الأدوار في سطر يتسحب على الجنب، والمختار يجي قدّام العين؛ «سجّل» بالعرض الكامل', () => {
    expect(CARD).toContain('flex snap-x gap-2 overflow-x-auto')
    expect(CARD).toContain("scrollIntoView({ block: 'nearest', inline: 'center' })")
    expect(CARD).toContain('${btnSmall} w-full sm:w-auto')
  })

  it('الحساب الجديد وقوالب الأدوار مطويّين تحت', () => {
    expect(PAGE).toContain('<details id="new-staff"')
    expect(PAGE).toContain('<details id="role-templates"')
    expect(PAGE).toContain('<RoleMatrix')
  })
})
