import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { localizedLink, notificationLine, pagePath } from '@/lib/notifications'

/**
 * إشعار المهمّة يحلّ المهمّة بالضبط (04/12/2026، «باهي اعمل إشعار المهمّة يحلّ المهمّة بالضبط»).
 * «تعطاتك مهمّة» و«كملت مهمّة» كانو يحلّو صفحة الحضيرة عند #taches؛ توّا شاشة المهمّة نفسها.
 * برشا مهامّ مع بعضها (مهامّ المرحلة) يقعدو إشعار واحد بعددها يحلّ ليستة المهامّ.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270311090000_notif_tache_precise.sql')
const TASK = read('app/[locale]/admin/chantiers/[id]/taches/[task]/page.tsx')
const ACCESS = read('scripts/check-access.mjs')
const fnBody = (name: string) => {
  const start = SQL.indexOf(`create or replace function ${name}()`)
  expect(start).toBeGreaterThan(-1)
  return SQL.slice(start, SQL.indexOf('end $$;', start))
}

describe('الترحيل: الرابط يحلّ المهمّة', () => {
  it('مهامّ جديدة: وحدة ← شاشتها ومعرّفها؛ برشا ← ليستة المهامّ بعددها', () => {
    const body = fnBody('on_site_tasks_added')
    expect(body).toContain("case when g.n = 1 then '/taches/' || g.task_id else '#taches' end")
    expect(body).toContain("case when g.n = 1 then jsonb_build_object('task_id', g.task_id) else '{}'::jsonb end")
    // نفس الترتيب للعنوان وللمعرّف: الإشعار يسمّي المهمّة اللي يحلّها
    expect(body).toContain('(array_agg(t.title order by t.due_date nulls last, t.title))[1] as title')
    expect(body).toContain('(array_agg(t.id order by t.due_date nulls last, t.title))[1] as task_id')
    // نفس الشروط اللي كانت: موش لصاحبها كي يعطيها لروحو، وموش لحساب موقوف
    expect(body).toContain('where t.assigned_to is distinct from t.created_by')
    expect(body).toContain("join users u on u.id = t.assigned_to and u.status = 'active'")
  })

  it('تبدّل صاحبها وكملت: الزوز يحلّو المهمّة، ومعرّفها في الـpayload', () => {
    const body = fnBody('on_site_task_changed')
    expect(body.match(/'\/admin\/chantiers\/' \|\| new\.project_id \|\| '\/taches\/' \|\| new\.id/g)?.length).toBe(2)
    expect(body.match(/'task_id', new\.id/g)?.length).toBe(2)
    expect(body).not.toContain('#taches')
    // نفس اللي يتلقّاو: اللي عملها ورؤساء الحضيرة والمشروع، موش اللي كمّلها
    expect(body).toContain("m.site_role in ('chef_projet', 'chef_chantier')")
    expect(body).toContain('x.uid is distinct from new.done_by')
  })

  it('الزنادات ما تتبدّلش: الدوال برك', () => {
    expect(SQL).not.toMatch(/create trigger|drop trigger/i)
  })

  it('الإشعارات القديمة: تتصلّح كي العنوان يدلّ على مهمّة وحدة في حضيرتها', () => {
    expect(SQL).toContain("n.kind in ('site_task_assigned', 'site_task_done')")
    expect(SQL).toContain("coalesce(n.payload ->> 'count', '1') = '1'")
    expect(SQL).toContain('having count(*) = 1')
    expect(SQL).toContain("set link = '/admin/chantiers/' || f.project_id || '/taches/' || f.task_id")
  })

  it('الدوال تقعد مسكّرة على المفتاح العمومي، كيما كلّ ترحيل', () => {
    expect(SQL.trimEnd().endsWith('grant execute on all functions in schema public to service_role;')).toBe(true)
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })
})

describe('الإشعار في الجرس', () => {
  const base = { id: 1, request_id: null, read_at: null, created_at: '2026-12-04T10:00:00Z' }
  const link = '/admin/chantiers/be4e82f7-abf2-46db-9f97-8d6f30d8c75a/taches/11111111-1111-4111-8111-111111111111'

  it('يحلّ شاشة المهمّة باللغة، وتتعلّم مقروّة كي تتحلّ الشاشة', () => {
    const line = notificationLine({ ...base, kind: 'site_task_done', payload: { site: 'دار المنزه', title: 'الحفر', name: 'علي', task_id: 'x' }, link }, ar, 'ar')
    expect(line.href).toBe(`/ar${link}`)
    expect(pagePath(line.href!)).toBe(`/ar${link}`)
    expect(localizedLink(link, 'fr')).toBe(`/fr${link}`)
  })

  it('المهمّة تعطات: النصّ كيما قبل (العنوان والحضيرة)، والـtask_id ما يبانش', () => {
    const line = notificationLine({ ...base, kind: 'site_task_assigned', payload: { site: 'دار المنزه', title: 'الحفر', count: 1, task_id: 'x' }, link }, ar, 'ar')
    expect(line.text).toContain('«الحفر»')
    expect(line.text).toContain('دار المنزه')
    expect(line.text).not.toContain('x»')
  })

  it('برشا مهامّ: يقعد يحلّ ليستة المهامّ في الحضيرة', () => {
    const line = notificationLine({ ...base, kind: 'site_task_assigned', payload: { site: 'دار المنزه', title: 'الحفر', count: 4 }, link: '/admin/chantiers/be4e82f7-abf2-46db-9f97-8d6f30d8c75a#taches' }, ar, 'ar')
    expect(line.href).toBe('/ar/admin/chantiers/be4e82f7-abf2-46db-9f97-8d6f30d8c75a#taches')
  })
})

describe('مهمّة تنحّات', () => {
  it('الإشعار القديم يرجّع لصفحة الحضيرة والسبب فوق، موش «ما لقيناهاش»', () => {
    expect(TASK).toContain("if (!task) redirect(withFlash(`/${locale}/admin/chantiers/${id}`, 'err', 'task_gone'))")
    expect(TASK).toContain('if (!project) notFound()')
    expect(ar.err.task_gone).toBe('هذه المهمّة تنحّات من الحضيرة.')
    expect(fr.err.task_gone).toContain('retirée')
  })

  it('check-access يستنّى الرجوع لصفحة الحضيرة لكلّ الفريق، واللي موش في الفريق 404', () => {
    expect(ACCESS).toContain('const gone = `→ /ar/admin/chantiers/${siteId}`')
    expect(ACCESS).toContain("{ direction: gone, chefprojet: gone, chantier: gone, architecte: gone, ingenieur: '404', achats: 'forbidden'")
  })
})
