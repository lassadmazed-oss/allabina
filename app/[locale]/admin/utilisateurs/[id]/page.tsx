import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import TaskPanel, { type Grant } from '@/components/tache/TaskPanel'
import { TacheFlash } from '@/components/tache/Parts'
import { Banner, Card, Empty, Flash, PageHeader, Pill, btnGhost, btnPrimary } from '@/components/ui'
import { resetUserPermissionsAction, setUserPermissionsAction } from '@/lib/actions/users'
import { requireStaff } from '@/lib/auth'
import { normalizePhone } from '@/lib/citizens'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { equipeDict } from '@/lib/i18n/esp-equipe'
import { LOCKED_PERMISSIONS, RETIRED_PERMISSIONS, effectivePermissions } from '@/lib/rbac'
import { RIGHTS_GROUPS } from '@/lib/rights'
import { sb } from '@/lib/supabase'
import { DIRECTOR_PERMISSION, TACHE_DEFS, hasTeamRights, type TacheKey } from '@/lib/tache'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).rights.title }
}

type PermissionRow = { code: string; label_ar: string; label_fr: string; module: string }
type RoleRow = { roles: { code: string; name_ar: string; name_fr: string; role_permissions: { permission_code: string }[] } | null }
type SiteRow = { site_role: string; projects: { id: string; ref: string; name: string; status: string } | null }

/**
 * بطاقة صلاحيات الشخص — صاحب المشروع، 24/11/2026: «نحب ندقق أكثر في الصلاحيات … كل تاس تخرج لنا ويخرج لنا
 * قدامها واش نعطيوها واش ما نعطيوهاش … واحد نعطيه وواحد ما نعطيهش».
 *
 * الدور نقطة بداية: العلامات تأتي معمَّرة بما يعطيه دوره، وما يُبدَّل هنا يخصّ هذا الشخص وحده.
 * المدير العامّ وصاحب الجلسة يريان البطاقة ولا يبدّلانها.
 */
export default async function UserRightsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string; tel?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'users.manage')
  if (!isUuid(id)) notFound()

  const [{ data: user }, { data: roleData }, { data: overrideData }, { data: permissionData }, { data: siteData }] = await Promise.all([
    sb().from('users').select('id, full_name, email, kind, status').eq('id', id).maybeSingle(),
    sb().from('user_roles').select('roles(code, name_ar, name_fr, role_permissions(permission_code))').eq('user_id', id),
    sb().from('user_permissions').select('permission_code, granted').eq('user_id', id),
    sb().from('permissions').select('code, label_ar, label_fr, module').order('code'),
    sb().from('project_members').select('site_role, projects(id, ref, name, status)').eq('user_id', id),
  ])
  // المهام بالكعبة (T0): تتعطى حتّى لحساب عادي (حريف) — بطاقة الصلاحيات تقعد للفريق برك
  if (!user || (user.kind !== 'staff' && user.kind !== 'citizen')) notFound()
  const w = equipeDict(locale)

  // «ولّا لقى حساب عادي بنومرو التليفون»: يمشي لبطاقتو
  const tel = sp.tel !== undefined ? normalizePhone(sp.tel.slice(0, 30)) : null
  if (tel) {
    const { data: file } = await sb().from('citizens').select('user_id').eq('phone', tel).not('user_id', 'is', null).maybeSingle()
    if (file?.user_id) redirect(`/${locale}/admin/utilisateurs/${file.user_id}#taches`)
  }
  const [{ data: taskRows }, { data: openSites }, { data: peopleData }, { data: taskPeople }] = await Promise.all([
    sb().from('user_tasks').select('task, project_id').eq('user_id', id),
    sb().from('projects').select('id, ref, name').neq('status', 'archived').is('deleted_at', null).order('created_at', { ascending: false }).limit(200),
    sb().from('users').select('id, full_name').eq('kind', 'staff').eq('status', 'active').order('full_name').limit(60),
    sb().from('user_tasks').select('user_id, users!user_tasks_user_id_fkey(id, full_name)').limit(500),
  ])
  const initial: Partial<Record<TacheKey, Grant>> = {}
  for (const row of (taskRows ?? []) as { task: TacheKey; project_id: string | null }[]) {
    const now = initial[row.task]
    if (row.project_id === null || now === 'all') initial[row.task] = 'all'
    else initial[row.task] = [...(Array.isArray(now) ? now : []), row.project_id]
  }
  const people = new Map<string, string>()
  for (const p of (peopleData ?? []) as { id: string; full_name: string }[]) people.set(p.id, p.full_name)
  for (const r of (taskPeople ?? []) as unknown as { users: { id: string; full_name: string } | null }[]) if (r.users) people.set(r.users.id, r.users.full_name)
  const firstName = (user.full_name as string).trim().split(/\s+/)[0] ?? ''

  const roles = ((roleData ?? []) as unknown as RoleRow[]).map((r) => r.roles).filter((r): r is NonNullable<RoleRow['roles']> => r !== null)
  const fromRoles = new Set(roles.flatMap((r) => r.role_permissions.map((p) => p.permission_code)))
  const overrides = (overrideData ?? []) as { permission_code: string; granted: boolean }[]
  const held = effectivePermissions(fromRoles, overrides)
  const added = new Set(overrides.filter((o) => o.granted).map((o) => o.permission_code))
  const removed = new Set(overrides.filter((o) => !o.granted).map((o) => o.permission_code))
  const permissions = ((permissionData ?? []) as PermissionRow[]).filter((p) => p.module !== 'supplier' && !RETIRED_PERMISSIONS.includes(p.code))
  const sites = ((siteData ?? []) as unknown as SiteRow[]).filter((s) => s.projects && s.projects.status !== 'archived')

  const self = user.id === session.userId
  const general = roles.some((r) => r.code === 'super_admin')
  const editable = !self && !general
  const staffTarget = user.kind === 'staff'
  const director = staffTarget && held.has(DIRECTOR_PERMISSION)
  const teamRights = hasTeamRights({ kind: user.kind as string, permissions: held })
  const label = (p: PermissionRow) => (locale === 'fr' ? p.label_fr : p.label_ar)
  const r = t.rights
  const list = `/${locale}/admin/utilisateurs`

  const groups = RIGHTS_GROUPS.map((group) => ({
    key: group.key,
    title: r.groups[group.key],
    rows: group.codes.map((code) => permissions.find((p) => p.code === code)).filter((p): p is PermissionRow => p !== undefined),
  })).filter((g) => g.rows.length > 0)
  // صلاحية جديدة لم تدخل مجموعة بعد لا تختفي: تُعرض في آخر البطاقة
  const grouped = new Set(RIGHTS_GROUPS.flatMap((g) => g.codes as readonly string[]))
  const rest = permissions.filter((p) => !grouped.has(p.code))
  if (rest.length > 0) groups.push({ key: 'access', title: r.others, rows: rest })

  const rows = (
    <div className="grid gap-4">
      {groups.map((group, index) => (
        <Card key={`${group.key}-${index}`} title={group.title}>
          <ul className="grid gap-1">
            {group.rows.map((p) => {
              const locked = (LOCKED_PERMISSIONS as readonly string[]).includes(p.code)
              const on = held.has(p.code)
              const tag = added.has(p.code) ? (
                <Pill tone="gold">{r.added}</Pill>
              ) : removed.has(p.code) ? (
                <Pill tone="red">{r.removed}</Pill>
              ) : fromRoles.has(p.code) ? (
                <span className="text-xs text-faint">{r.fromRole}</span>
              ) : null
              return (
                <li key={p.code}>
                  <label className={`flex items-start gap-3 rounded-lg px-2 py-2.5 ${editable && !locked ? 'cursor-pointer hover:bg-canvas' : ''}`}>
                    {editable && !locked ? (
                      <input type="checkbox" name="grant" value={p.code} defaultChecked={on} className="mt-0.5 size-5 shrink-0 accent-[#12313c]" />
                    ) : (
                      <span className={`mt-0.5 grid size-5 shrink-0 place-items-center text-sm font-bold ${on ? 'text-ok' : 'text-line-strong'}`} aria-label={on ? t.common.yes : t.common.no}>
                        {on ? '✓' : '·'}
                      </span>
                    )}
                    <span className="min-w-0 flex-1 text-sm leading-6 text-ink">{label(p)}</span>
                    <span className="shrink-0">{locked ? <span className="text-xs text-faint">{t.users.locked}</span> : tag}</span>
                  </label>
                </li>
              )
            })}
          </ul>
        </Card>
      ))}
    </div>
  )

  const buttons = (where: 'top' | 'bottom') => (
    <div className={`flex flex-wrap items-center gap-2 ${where === 'top' ? 'mb-4' : 'mt-4'}`}>
      <button id={`rights-save-${where}`} type="submit" className={btnPrimary}>
        {r.save}
      </button>
      <button id={`rights-reset-${where}`} type="submit" formAction={resetUserPermissionsAction} className={btnGhost}>
        {r.reset}
      </button>
      {where === 'bottom' && (
        <Link href={list} className="ms-auto text-sm text-brand underline-offset-4 hover:underline">
          {t.users.title}
        </Link>
      )}
    </div>
  )

  // ── T0 «المهام بالكعبة»: الشخص، المهام الثمانية (بالورشة)، والمعاينة الحيّة
  const t0 = w.t0
  const tasksPanel = (
    <section id="taches" className="card mb-4 scroll-mt-24 rounded-[22px] border border-line bg-surface p-4 shadow-xs sm:p-5">
      <div className="mb-4">
        <h2 className="display text-xl font-extrabold text-ink">{t0.title}</h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-muted">{t0.lede}</p>
      </div>
      <TacheFlash ok={sp.ok === 'tasks_saved' || sp.ok === 'tasks_cleared' ? sp.ok : undefined} err={sp.err && sp.err.startsWith('tasks_') ? sp.err : undefined} w={w} t={t} />
      <div className="mb-4 grid gap-3 lg:grid-cols-[1.25fr_1fr]">
        <nav aria-label={t0.pickPerson}>
          <p className="mb-2 font-display text-xs font-medium text-muted">{t0.pickPerson}</p>
          <ul id="taches-people" className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
            {[...people.entries()].map(([pid, name]) => (
              <li key={pid}>
                <Link
                  href={`/${locale}/admin/utilisateurs/${pid}#taches`}
                  aria-current={pid === id ? 'true' : undefined}
                  className={`inline-flex min-h-9 items-center rounded-full px-3 font-display text-xs font-medium ${pid === id ? 'bg-ink text-white' : 'border-[1.5px] border-line bg-white text-ink hover:border-ink'}`}
                >
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <form method="get" action={`/${locale}/admin/utilisateurs/${id}`} className="grid content-start gap-1.5">
          <label htmlFor="taches-tel" className="font-display text-xs font-medium text-muted">
            {t0.findByPhone}
          </label>
          <div className="flex gap-2">
            <input id="taches-tel" name="tel" inputMode="tel" dir="ltr" placeholder={t0.phone} defaultValue={sp.tel ?? ''} className="ui-input" />
            <button type="submit" className={`${btnGhost} shrink-0`}>
              {t0.find}
            </button>
          </div>
          {sp.tel !== undefined && <p className="text-xs text-bad">{t0.notFound}</p>}
        </form>
      </div>
      {user.status !== 'active' && (
        <div className="mb-3">
          <Banner tone="warn">{t0.suspended}</Banner>
        </div>
      )}
      {self ? (
        <Banner tone="info">{t0.selfNote}</Banner>
      ) : director ? (
        <Banner tone="info">{t0.directorNote}</Banner>
      ) : (
        <>
          <p id="taches-kind" className="mb-3 text-xs leading-5 text-ink-soft">
            {teamRights ? t0.withAdmin : t0.tasksOnly}
          </p>
          <TaskPanel
            locale={locale}
            words={w}
            userId={user.id as string}
            firstName={firstName}
            defs={TACHE_DEFS.map((d) => ({ key: d.key, code: d.code, icon: d.icon, perSite: d.perSite }))}
            sites={((openSites ?? []) as { id: string; ref: string; name: string }[]).map((p) => ({ id: p.id, ref: p.ref, name: p.name }))}
            initial={initial}
            editable
          />
        </>
      )}
    </section>
  )

  if (!staffTarget) {
    return (
      <>
        <PageHeader title={t0.title} lede={user.full_name as string} />
        {tasksPanel}
      </>
    )
  }

  return (
    <>
      <PageHeader title={r.title} lede={`${user.full_name}${user.email ? ` · ${ltr(user.email)}` : ''}`} />
      <Flash ok={sp.ok === 'tasks_saved' || sp.ok === 'tasks_cleared' ? undefined : sp.ok} err={sp.err?.startsWith('tasks_') ? undefined : sp.err} t={t} />
      {tasksPanel}

      <Card className="mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-muted">{t.users.roles}:</span>
          {roles.map((role) => (
            <Pill key={role.code} tone="blue">
              {nameOf(locale, role)}
            </Pill>
          ))}
          {(added.size > 0 || removed.size > 0) && <Pill tone="gold">{r.changed}</Pill>}
        </div>
        <p className="mt-2 text-sm leading-6 text-muted">{r.lede}</p>
        {self && (
          <div className="mt-3">
            <Banner tone="info">{r.selfNote}</Banner>
          </div>
        )}
        {general && !self && (
          <div className="mt-3">
            <Banner tone="info">{r.generalNote}</Banner>
          </div>
        )}
      </Card>

      {/* «يظهروا له كان المشاريع اللي عطيناهم له»: الحضائر التي هو في فريقها */}
      <Card title={r.sitesTitle} hint={held.has('sites.all') ? r.sitesAll : r.sitesHint} className="mb-4">
        {sites.length === 0 ? (
          <Empty>{r.sitesEmpty}</Empty>
        ) : (
          <ul id="rights-sites" className="grid gap-2">
            {sites.map((s) => (
              <li key={s.projects?.id}>
                <Link href={`/${locale}/admin/chantiers/${s.projects?.id}#equipe`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm hover:border-brand">
                  <span className="min-w-0 font-semibold break-words">
                    <span className="num me-2 text-xs font-normal text-muted">{ltr(s.projects?.ref ?? '')}</span>
                    {s.projects?.name}
                  </span>
                  <span className="text-xs text-muted">{(t.chantier.siteRoles as Record<string, string>)[s.site_role] ?? s.site_role}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {editable ? (
        <>
          <form action={setUserPermissionsAction} id="rights-form">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="user_id" value={user.id} />
            {/* الأزرار في أوّل البطاقة وآخرها، في مجرى الصفحة: شريط لاصق يتغطّى بأبواب الهاتف السفلية */}
            {buttons('top')}
            {rows}
            {buttons('bottom')}
          </form>
        </>
      ) : (
        rows
      )}
    </>
  )
}
