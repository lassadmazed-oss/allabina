import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { accessOf } from '@/lib/sites'

/**
 * الحضيرة بلا إشعارات، والمصادقة عند الإدارة (28/11/2026، صاحب المشروع: «الحظيرة … ما عندهاش علاش يظهر لها
 * النوتيفيكاسيون. دونك نحي النوتيفيكاسيون من الحظيرة … كان الإدارة تصادق … هو عون إداري صحيح في الإدارة، أما ما
 * يصدقش.»).
 */

const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270202090000_chantier_sans_notifs.sql')
const ACTIONS = read('lib/actions/sites.ts')
const QUERIES = read('lib/site-queries.ts')
const LAYOUT = (read('app/[locale]/admin/layout.tsx') + read('lib/admin-nav.ts') + read('lib/admin-nav-counts.ts'))
const DASHBOARD = read('lib/today-queue.ts')
const perms = (...codes: string[]) => new Set(codes)
const slice = (src: string, from: string, to?: string) => src.slice(src.indexOf(from), to ? src.indexOf(to, src.indexOf(from) + from.length) : undefined)

describe('1. إشعار على حضيرة ما يوصلش لفريقها', () => {
  it('قبل ما يتكتب: الرابط /admin/chantiers/<uuid> والمستلم في project_members ← ما يتكتبش', () => {
    const guard = slice(SQL, 'create or replace function notifications_site_team_guard()', '$$;')
    expect(guard).toContain("substring(coalesce(new.link, '') from '^/admin/chantiers/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})')")
    expect(guard).toContain('exists (select 1 from project_members m where m.project_id = site::uuid and m.user_id = new.user_id)')
    expect(guard).toContain('return null')
    expect(SQL).toContain('create trigger notifications_site_team_trg before insert on notifications')
  })
  it('مفتاح مسكّر، ما يتنحّى حتّى شيء: كي يتحلّ، كلّ شيء يرجع', () => {
    expect(SQL).toContain('site_team boolean not null default false')
    expect(SQL).toContain("if coalesce((select s.site_team from notification_settings s where s.id), false) then\n    return new;")
    expect(SQL).not.toMatch(/delete from notifications/i)
    expect(SQL).not.toMatch(/drop trigger if exists (site_|project_members_added|site_tasks)/)
  })
  it('اللي وصل قبل لفريق الحضيرة وما تقراش يتعلّم مقروء، موش يتمسح', () => {
    expect(SQL).toMatch(/update notifications n\s+set read_at = now\(\)/)
    expect(SQL).toContain('n.read_at is null')
  })
})

describe('2. المصادقة عند الإدارة', () => {
  it('عضو في فريق الحضيرة ما يصادقش عليها حتّى كان دورو فيه «يصادق»؛ برّا الفريق يصادق', () => {
    expect(accessOf(perms('sites.work', 'sites.validate'), 'chef_projet')?.validator).toBe(false)
    expect(accessOf(perms('sites.work', 'sites.all', 'sites.validate'), 'chef_projet')?.validator).toBe(false)
    expect(accessOf(perms('sites.work', 'sites.all', 'sites.validate'), null)?.validator).toBe(true)
    expect(accessOf(perms('sites.work', 'sites.all'), null)?.validator).toBe(false)
  })
  it('المصادقة والإرجاع يفحصو نفس القاعدة في الخادم', () => {
    for (const fn of ['export async function validateSiteReportAction(', 'export async function returnSiteReportAction(']) {
      const body = slice(ACTIONS, fn, '\n}\n')
      expect(body, fn).toContain('const access = await gate(actor, locale, projectId)')
      expect(body, fn).toContain("if (!access.validator) redirect(withFlash(page, 'err', 'validate_member'))")
    }
    expect(ar.err.validate_member).toContain('الإدارة')
    expect(fr.err.validate_member.length).toBeGreaterThan(10)
  })
  it('الشارة واللوحة وقائمة الحضائر ما يحسبوش تقارير حضيرة هو في فريقها', () => {
    const count = slice(QUERIES, 'export async function countReportsToValidate(', '\n}\n')
    expect(count).toContain("sb().from('project_members').select('project_id').eq('user_id', userId)")
    expect(count).toContain("query = query.not('project_id', 'in', `(${own.join(',')})`)")
    // العدّادات مخبّية (09/12/2026): تقارير الحضاير الوحيدة بمفتاح صاحب الحساب
    expect(LAYOUT).toContain("when('reports', () => countReportsToValidate(reportsFor ?? ''), 0),")
    expect(LAYOUT).toContain('await readAdminCounts(keys, want.reports ? session.userId : null, tunisToday())')
    expect(DASHBOARD).toContain("when(has('sites.work'), () => getSites(session, today), [])")
    expect(DASHBOARD).toContain('if (c.toValidate > 0) {')
    expect(QUERIES).toContain('toValidate: storyOnly || member ? 0 : count(')
  })
})
