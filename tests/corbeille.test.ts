import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getDict } from '@/lib/i18n'
import { PERMISSIONS, ROLE_MATRIX } from '@/lib/rbac'

/**
 * السلّة والمسح النهائي (29/11/2026، صاحب المشروع: «نفسخهم نعاود نرجعهم … حتى الكليون بحد ذاته … كله تجارب»؛
 * اختار «سلّة + مسح نهائي» و«كل شيء متاعو»).
 */
const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270212090000_corbeille_clients.sql')
const ACTIONS = read('lib/actions/corbeille.ts')
const TRASH = read('app/[locale]/admin/corbeille/page.tsx')
const PURGE = read('app/[locale]/admin/corbeille/[id]/page.tsx')
const BAR = read('components/TrashBar.tsx')
const fn = (name: string) => {
  const start = ACTIONS.indexOf(`export async function ${name}(`)
  const next = ACTIONS.indexOf('\nexport async function ', start + 10)
  return ACTIONS.slice(start, next < 0 ? undefined : next)
}

describe('العلامة', () => {
  it('citizens.delete: المدير العامّ برك، والإدارة تعطيها لشكون تحبّ', () => {
    expect(PERMISSIONS).toContain('citizens.delete')
    expect(ROLE_MATRIX.super_admin).toContain('citizens.delete')
    expect(ROLE_MATRIX.admin).not.toContain('citizens.delete')
    expect(SQL).toContain("('super_admin', 'citizens.delete')")
  })
  it('كلّ عملية تطلبها', () => {
    for (const a of ['trashCitizenAction', 'restoreCitizenAction', 'trashRequestAction', 'restoreRequestAction', 'purgeCitizenAction']) {
      expect(fn(a), a).toContain("await requireStaff(locale, 'citizens.delete')")
    }
  })
})

describe('السلّة', () => {
  it('الحريف ومطالبو بنفس الوقت؛ «رجّع» يرجّع اللي تحطّو معاه برك', () => {
    expect(fn('trashCitizenAction')).toContain(".update({ deleted_at: at, deleted_by: actor.userId }).eq('citizen_id', id).is('deleted_at', null)")
    expect(fn('restoreCitizenAction')).toContain(".eq('citizen_id', id).eq('deleted_at', c.deleted_at)")
  })
  it('مطلب حريف في السلّة يرجع مع الحريف', () => {
    expect(fn('restoreRequestAction')).toContain("redirect(withFlash(TRASH(locale), 'err', 'trash_citizen_first'))")
  })
  it('المخبّي ما يبانش في القوائم ولا في العدّادات', () => {
    expect(read('app/[locale]/admin/citoyens/page.tsx')).toContain(".is('deleted_at', null)")
    expect(read('app/[locale]/admin/demandes/page.tsx')).toContain(".is('deleted_at', null)")
    expect(read('lib/pipeline-queries.ts')).toContain(".is('deleted_at', null)")
    expect(read('lib/queries.ts')).toContain(".eq('status', 'pending_decision').is('deleted_at', null)")
    expect(read('lib/client-offer-queries.ts')).toContain(".is('request.deleted_at', null)")
  })
  it('البطاقة والمطلب: «احذف…» لشاشة تأكيد، ولّا «في السلّة» و«رجّع»', () => {
    expect(BAR).toContain('/supprimer')
    expect(BAR).toContain('id="trash-restore"')
    expect(read('app/[locale]/admin/citoyens/[id]/page.tsx')).toContain('<TrashBar kind="citizen"')
    expect(read('app/[locale]/admin/demandes/[id]/page.tsx')).toContain('<TrashBar kind="request"')
    expect((read('app/[locale]/admin/layout.tsx') + read('lib/admin-nav.ts'))).toContain("if (has('citizens.delete')) items.push({ href: `${base}/corbeille`")
  })
})

describe('المسح النهائي', () => {
  it('من السلّة برك، وبعد شاشة فيها كلّ اللي باش يتمسح', () => {
    expect(SQL).toContain("raise exception 'citizen is not in the trash'")
    expect(PURGE).toContain('if (!c || !c.deleted_at) notFound()')
    expect(PURGE).toContain('id="purge-confirm"')
    expect(fn('purgeCitizenAction')).toContain("if (str(form, 'confirm') !== 'yes')")
  })
  it('مشروع فيه حضيرة ولّا مربوط بحريف آخر يقعد', () => {
    expect(SQL).toContain('create or replace function project_has_site_activity(p_project uuid) returns boolean')
    expect(SQL).toContain('o.citizen_id <> p_citizen')
    expect(SQL).toContain('if project_has_site_activity(v_project) then')
  })
  it('الحراس يخلّيو المسح في وضع المسح النهائي برك (والتبديل يقعد ممنوع)', () => {
    for (const guard of ['append_only_guard', 'client_offers_guard', 'client_project_frozen', 'estimate_lines_guard', 'estimate_versions_guard', 'housing_requests_guard', 'metre_lines_guard', 'metres_guard']) {
      const at = SQL.indexOf(`create or replace function ${guard}()`)
      expect(at, guard).toBeGreaterThan(0)
      expect(SQL.slice(at, at + 900), guard).toContain("current_setting('labina.purge', true)")
    }
    expect(SQL).toContain("perform set_config('labina.purge', 'on', true);")
    // سجلّ المتابعة ما يتمسّش
    expect(SQL).not.toContain('audit_logs_append_only')
    expect(SQL).not.toMatch(/delete from audit_logs/)
  })
  it('حساب الدخول: يتسكّر ويتبدّل إيميلو كان حساب حريف برك (موش فريق، موش شركة)', () => {
    const purge = fn('purgeCitizenAction')
    expect(purge).toContain(".neq('roles.code', 'citoyen')")
    expect(purge).toContain("sb().from('suppliers').select('id').eq('user_id', done.user_id)")
    expect(purge).toContain("ban_duration: '876000h'")
    expect(purge).toContain("status: 'suspended'")
  })
  it('النتيجة فوق السلّة: شنوّة تمسح وشنوّة قعد', () => {
    expect(TRASH).toContain('id="trash-purged"')
    expect(TRASH).toContain('{x.keptProjects}')
  })
})

describe('النصوص', () => {
  it('بالعربي والفرنسي', () => {
    expect(getDict('ar').trash.title).toBe('المحذوفات')
    expect(getDict('ar').nav.trash).toBe('المحذوفات')
    expect(getDict('fr').trash.purgeConfirm).toContain('définitivement')
    for (const k of ['trashed', 'restored'] as const) expect((getDict('ar').msg as Record<string, string>)[k]).toBeTruthy()
    for (const k of ['trash_citizen_first', 'purge_confirm', 'purge_not_trashed'] as const) expect((getDict('fr').err as Record<string, string>)[k]).toBeTruthy()
  })
})
