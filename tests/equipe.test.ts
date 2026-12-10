import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * الفريق من حساب عادي — صاحب المشروع (24/11/2026): «يعمل كونت نتاعو عادي … وأنا نلوّج على النمرو هذاك …
 * وقت اللي نحبّ نفتحو، وقت نحبّ نحّي».
 *
 * ما يُحرس هنا: الإدارة تتحلّ وتتسكّر بيد مدير عندو users.manage وحدو، على حساب عادي مفعَّل عندو ملفّ
 * بالتليفون؛ ما يمسّش حسابو هو؛ والحساب يرجع عادي كيما كان (ملفّو ما يتفسخش).
 */

const read = (file: string) => readFileSync(file, 'utf8')
const TEAM = read('lib/actions/team.ts')
const PAGE = read('app/[locale]/admin/utilisateurs/page.tsx')
const CARD = read('components/TeamOpen.tsx')
const bodyOf = (name: string): string => {
  const start = TEAM.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = TEAM.indexOf('\nexport ', start + 10)
  return TEAM.slice(start, next === -1 ? undefined : next)
}

describe('حلّ الإدارة لحساب عادي', () => {
  const open = bodyOf('openAdminAction')

  it('مدير عندو users.manage، وموش على حسابو هو', () => {
    expect(open.indexOf("requireStaff(locale, 'users.manage')")).toBeGreaterThan(-1)
    expect(open.indexOf("requireStaff(locale, 'users.manage')")).toBeLessThan(open.indexOf("from('users')"))
    expect(open).toContain("if (userId === actor.userId) redirect(withFlash(back, 'err', 'self_change'))")
  })

  it('حساب حريف عادي، مفعَّل، وعندو ملفّ — والدور دور فريق', () => {
    expect(open).toContain("if (!profile || profile.kind !== 'citizen' || profile.status !== 'active')")
    expect(open).toContain("from('citizens').select('id, phone').eq('user_id', userId)")
    expect(open).toContain('if (!(STAFF_ROLES as readonly string[]).includes(role))')
  })

  it('الدور قبل النوع، والنوع يتبدّل بشرط — كان ما تبدّلش الدور يتنحّى', () => {
    expect(open.indexOf("from('user_roles')\n    .upsert(")).toBeLessThan(open.indexOf(".update({ kind: 'staff' })"))
    expect(open).toContain(".update({ kind: 'staff' }).eq('id', userId).eq('kind', 'citizen').eq('status', 'active')")
    expect(open).toContain("await sb().from('user_roles').delete().eq('user_id', userId).eq('role_id', staffRole)")
    expect(open).toContain("await audit(actor, 'user.team_add', 'user', userId")
    // لا شيء يتفسخ، ولا كلمة سرّ تتبدّل
    expect(open).not.toMatch(/deleteUser|updateUserById|from\('citizens'\)\.(delete|update)/)
  })
})

describe('سكّر الإدارة: يرجع حساب عادي', () => {
  const close = bodyOf('closeAdminAction')

  it('مدير عندو users.manage، موش حسابو، وعضو جاء من حساب عادي', () => {
    expect(close.indexOf("requireStaff(locale, 'users.manage')")).toBeLessThan(close.indexOf("from('users')"))
    expect(close).toContain("if (userId === actor.userId) redirect(withFlash(page, 'err', 'self_change'))")
    expect(close).toContain("if (!profile || profile.kind !== 'staff')")
    expect(close).toContain("from('citizens').select('id, phone').eq('user_id', userId)")
  })

  it('دور الحريف يرجع قبل، ثمّ النوع، ثمّ أدوار الفريق تتنحّى', () => {
    const back = close.indexOf('role_id: clientRole')
    const kind = close.indexOf(".update({ kind: 'citizen' }).eq('id', userId).eq('kind', 'staff')")
    // أدوار الفريق برك (الحساب الواحد، 26/11/2026): دور المزوّد متاع شركتو يقعد
    const drop = close.indexOf("await sb().from('user_roles').delete().eq('user_id', userId).in('role_id', staffIds)")
    expect(close).toContain("await sb().from('roles').select('id').eq('kind', 'staff')")
    expect(close).not.toContain(".neq('role_id', clientRole)")
    expect(back).toBeGreaterThan(-1)
    expect(back).toBeLessThan(kind)
    expect(kind).toBeLessThan(drop)
    expect(close).toContain("await audit(actor, 'user.team_remove', 'user', userId")
    expect(close).not.toMatch(/deleteUser|updateUserById/)
  })
})

describe('الشاشة', () => {
  it('النومرو في «الحسابات والأدوار»، والنتيجة فوقو', () => {
    expect(PAGE).toContain("const session = await requireStaff(locale, 'users.manage')")
    expect(PAGE).toContain("from('citizens').select('user_id, phone, email, phone_verified_at').eq('phone', tel)")
    expect(PAGE.indexOf('<TeamOpen')).toBeLessThan(PAGE.indexOf('<table>'))
    expect(CARD.indexOf('{found && (')).toBeLessThan(CARD.indexOf('<input id="team-tel"'))
    // دور من قائمة وحدة
    expect(CARD).toContain('<select id="team-role" name="role" required defaultValue=""')
  })

  it('يقول للمدير كان النومرو ما ثبتش بكود', () => {
    expect(CARD).toContain('{found.phoneProven ? m.phoneProven : m.phoneNotProven}')
    expect(ar.team.phoneNotProven).toContain('ثبّت معاه بالتليفون')
  })

  it('«سكّرلو الإدارة» للّي جاو من حساب عادي، موش لحسابو هو', () => {
    // صفحة الفريق على طريقة مزاد (02/12/2026): الزرّ في بطاقة العضو، وبطاقتك إنت بلا أزرار
    expect(PAGE).toContain("leave={u.status !== 'active' ? 'reactivate' : fileOf(u) ? 'close' : 'suspend'}")
    expect(PAGE).toContain('{self ? (')
    expect(read('components/TeamAccess.tsx')).toContain('formAction={closeAdminAction}')
  })

  it('استرجاع كلمة السرّ بالتليفون يرجّع عضو الفريق للإدارة', () => {
    const portal = read('lib/actions/citizen-portal.ts')
    // والشركة ولّا المهندس اللي تسجّل بالرقم يرجع لصفحة الشركة، كيما كي يرجّعها بالإيميل (المدير، 10/12/2026 —
    // السلوك مجرّب في tests/reset-all-accounts-1012.test.ts)
    expect(portal).toContain("redirect(withFlash(owner?.kind === 'staff' ? `/${locale}/admin/compte` : owner?.kind === 'supplier' ? `/${locale}/fournisseur/entreprise` : `/${locale}/citoyen`, 'ok', 'password_set'))")
  })
})

describe('النصوص', () => {
  it('كلّ نصّ بالعربية والفرنسية', () => {
    const keys = Object.keys(ar.team) as (keyof typeof ar.team)[]
    expect(keys.length).toBeGreaterThan(10)
    for (const key of keys) expect(fr.team[key], key).toBeTruthy()
    for (const dict of [ar, fr]) {
      for (const msg of ['team_added', 'team_removed']) expect((dict.msg as Record<string, string>)[msg], msg).toBeTruthy()
      for (const action of ['user.team_add', 'user.team_remove']) expect((dict.journal.actions as Record<string, string>)[action], action).toBeTruthy()
    }
  })
})
