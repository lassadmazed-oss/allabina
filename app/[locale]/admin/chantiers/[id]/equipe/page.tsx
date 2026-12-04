import { notFound } from 'next/navigation'
import { Card, Empty, Flash, PageHeader, btnDanger, btnPrimary } from '@/components/ui'
import { addSiteMemberAction, removeSiteMemberAction } from '@/lib/actions/sites'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getMembers, getSiteAccess, getSiteProject, getSiteStaff } from '@/lib/site-queries'
import { defaultSiteRole, SITE_ROLES } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.teamTitle }
}

/**
 * «نظّم الفريق» (04/12/2026، «باهي كمّل خفّف صفحة الحضيرة»): صفحة الحضيرة كانت تكتب نموذج لكلّ حساب ممكن
 * يتزاد (بقائمة الصفات) ونموذج لكلّ عضو. توّا الصفحة تورّي الفريق برك، والتبديل هنا. كلّ حفظ يرجع لهنا والنتيجة فوق.
 * لمن يكوّن فرق الحضائر برك، كيما قبل.
 */
export default async function SiteTeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'sites.team')
  if (!isUuid(id)) notFound()
  const access = await getSiteAccess(session, id)
  if (!access?.team) notFound()

  const [project, members, staff] = await Promise.all([getSiteProject(id), getMembers(id), getSiteStaff()])
  if (!project) notFound()
  const c = t.chantier
  const candidates = staff.filter((u) => !members.some((m) => m.user_id === u.id))
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={id} />
    </>
  )

  return (
    <>
      <PageHeader title={c.teamTitle} lede={`${project.ref} · ${project.name}`} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card title={c.teamTitle} hint={c.teamHint}>
        {members.length === 0 ? (
          <Empty>{c.noTeam}</Empty>
        ) : (
          <ul id="team-members" className="grid gap-2 sm:grid-cols-2">
            {members.map((m) => (
              <li key={m.user_id} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2.5">
                <div className="min-w-0">
                  <span className="block text-sm font-semibold break-words">{m.full_name}</span>
                  <span className="text-xs text-muted">{(c.siteRoles as Record<string, string>)[m.site_role] ?? m.site_role}</span>
                </div>
                <form action={removeSiteMemberAction}>
                  {hidden}
                  <input type="hidden" name="user_id" value={m.user_id} />
                  <button type="submit" className={`${btnDanger} min-h-11`}>
                    {t.common.remove}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={c.teamAdd} hint={c.teamAddHint} className="mt-4">
        {candidates.length === 0 ? (
          <Empty>{c.noCandidates}</Empty>
        ) : (
          <div id="team-candidates" className="grid gap-2">
            {candidates.map((u) => (
              <form key={u.id} action={addSiteMemberAction} className="grid items-center gap-2 rounded-lg bg-canvas p-2.5 sm:grid-cols-[minmax(0,1fr)_14rem_auto]">
                {hidden}
                <input type="hidden" name="user_id" value={u.id} />
                <span className="min-w-0 text-sm font-semibold break-words">{u.full_name}</span>
                <select id={`role-${u.id}`} name="site_role" defaultValue={defaultSiteRole(u.roles)} aria-label={`${c.siteRole} — ${u.full_name}`} className="ui-input">
                  {SITE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {c.siteRoles[r]}
                    </option>
                  ))}
                </select>
                <button type="submit" className={`${btnPrimary} min-h-11`}>
                  {c.addMember}
                </button>
              </form>
            ))}
          </div>
        )}
      </Card>
    </>
  )
}
