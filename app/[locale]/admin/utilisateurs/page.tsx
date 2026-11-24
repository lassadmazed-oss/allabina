import Link from 'next/link'
import TeamOpen, { type FoundAccount } from '@/components/TeamOpen'
import { Card, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, inputCls, tdCls, thCls } from '@/components/ui'
import {
  createStaffAction,
  resetRolePermissionsAction,
  setRolePermissionsAction,
  setUserRolesAction,
  setUserStatusAction,
} from '@/lib/actions/users'
import { closeAdminAction } from '@/lib/actions/team'
import { requireStaff } from '@/lib/auth'
import { displayPhone, normalizePhone } from '@/lib/citizens'
import { ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { LOCKED_PERMISSIONS, RETIRED_PERMISSIONS, isEditableRole } from '@/lib/rbac'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).users.title }
}

type Role = { id: number; code: string; name_ar: string; name_fr: string; kind: string; role_permissions: { permission_code: string }[] }
type Permission = { code: string; label_ar: string; label_fr: string; module: string }
type StaffUser = {
  id: string
  full_name: string
  email: string | null
  status: string
  user_roles: { role_id: number }[]
  /** عضو جاء من حساب عادي (24/11/2026): عندو ملفّ حريف بالتليفون */
  citizens: { id: string; phone: string } | { id: string; phone: string }[] | null
}

export default async function UsersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; tel?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'users.manage')

  const [{ data: roleData }, { data: permData }, { data: userData }, { data: overrideData }] = await Promise.all([
    sb().from('roles').select('id, code, name_ar, name_fr, kind, role_permissions(permission_code)').order('sort'),
    sb().from('permissions').select('code, label_ar, label_fr, module').order('module').order('code'),
    sb()
      .from('users')
      .select('id, full_name, email, status, user_roles!user_roles_user_id_fkey(role_id), citizens!citizens_user_id_fkey(id, phone)')
      .eq('kind', 'staff')
      .order('created_at'),
    sb().from('user_permissions').select('user_id'),
  ])
  // من زِيد له شيء على دوره أو نُزع منه: يُعلَّم في القائمة
  const adjusted = new Set(((overrideData ?? []) as { user_id: string }[]).map((o) => o.user_id))
  const roles = (roleData ?? []) as unknown as Role[]
  const staffRoles = roles.filter((r) => r.kind === 'staff')
  const permissions = (permData ?? []) as Permission[]
  const users = (userData ?? []) as unknown as StaffUser[]
  const label = (p: Permission) => (locale === 'fr' ? p.label_fr : p.label_ar)
  const fileOf = (u: StaffUser) => (Array.isArray(u.citizens) ? (u.citizens[0] ?? null) : u.citizens)

  // «زيد عضو للفريق»: الحساب العادي بنومرو التليفون (أيّ كتيبة: +216، فراغات)
  const typed = (sp.tel ?? '').slice(0, 30)
  const tel = normalizePhone(typed)
  let found: FoundAccount | null = null
  if (tel) {
    const { data: file } = await sb().from('citizens').select('user_id, phone, email, phone_verified_at').eq('phone', tel).maybeSingle()
    if (file?.user_id) {
      const { data: account } = await sb().from('users').select('id, full_name, kind, status, created_at').eq('id', file.user_id).maybeSingle()
      if (account && (account.kind === 'citizen' || account.kind === 'staff')) {
        found = {
          userId: account.id as string,
          fullName: account.full_name as string,
          phone: file.phone as string,
          email: (file.email as string | null) ?? null,
          createdAt: account.created_at as string,
          phoneProven: Boolean(file.phone_verified_at),
          kind: account.kind as string,
          status: account.status as string,
        }
      }
    }
  }

  return (
    <>
      <PageHeader title={t.users.title} lede={t.users.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {/* «يعمل كونت نتاعو عادي … وأنا نلوّج على النمرو هذاك … وقت نحبّ نفتحو، وقت نحبّ نحّي» (24/11/2026) */}
      <TeamOpen locale={locale} t={t} typed={typed} tel={tel} found={found} roles={staffRoles} />

      <Card>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className={thCls}>{t.users.fullName}</th>
                <th className={thCls}>{t.users.roles}</th>
                <th className={thCls}>{t.common.status}</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const mine = new Set(u.user_roles.map((r) => r.role_id))
                const self = u.id === session.userId
                return (
                  <tr key={u.id}>
                    <td className={tdCls}>
                      <span className="font-semibold">{u.full_name}</span>
                      {self && <span className="ms-2 text-xs text-gold">({t.users.you})</span>}
                      {u.email && <span className="block text-xs text-muted">{ltr(u.email)}</span>}
                      {fileOf(u) && <span className="num block text-xs text-muted">{ltr(displayPhone(fileOf(u)?.phone ?? ''))}</span>}
                      {/* الصلاحية للشخص (24/11/2026): بطاقته تُفتح من هنا */}
                      <span className="mt-2 flex flex-wrap items-center gap-2">
                        <Link id={`rights-${u.id}`} href={`/${locale}/admin/utilisateurs/${u.id}`} className={`${btnGhost} ${btnSmall}`}>
                          {t.rights.open}
                        </Link>
                        {adjusted.has(u.id) && <Pill tone="gold">{t.rights.changed}</Pill>}
                      </span>
                    </td>
                    <td className={tdCls}>
                      {self ? (
                        <span className="flex flex-wrap gap-1.5">
                          {staffRoles
                            .filter((r) => mine.has(r.id))
                            .map((r) => (
                              <Pill key={r.id} tone="blue">
                                {nameOf(locale, r)}
                              </Pill>
                            ))}
                        </span>
                      ) : (
                        <form action={setUserRolesAction} className="grid gap-2">
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="user_id" value={u.id} />
                          <div className="flex flex-wrap gap-x-4 gap-y-1">
                            {staffRoles.map((r) => (
                              <label key={r.id} className="flex items-center gap-1.5 text-xs">
                                <input type="checkbox" name="roles" value={r.code} defaultChecked={mine.has(r.id)} className="size-3.5 accent-[#0e3a5b]" />
                                {nameOf(locale, r)}
                              </label>
                            ))}
                          </div>
                          <div>
                            <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                              {t.users.updateRoles}
                            </button>
                          </div>
                        </form>
                      )}
                    </td>
                    <td className={tdCls}>
                      <div className="flex flex-wrap items-center gap-2">
                        <Pill tone={u.status === 'active' ? 'green' : 'red'}>{u.status === 'active' ? t.common.active : t.suppliers.status.suspended}</Pill>
                        {!self && (
                          <form action={setUserStatusAction}>
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="user_id" value={u.id} />
                            <input type="hidden" name="to" value={u.status === 'active' ? 'suspended' : 'active'} />
                            <button type="submit" className={`${u.status === 'active' ? btnDanger : btnGhost} ${btnSmall}`}>
                              {u.status === 'active' ? t.users.suspend : t.users.reactivate}
                            </button>
                          </form>
                        )}
                        {/* جاء من حساب عادي: «وقت نحبّ نحّي» — يرجع حساب عادي، وملفّو يرجعلو */}
                        {!self && fileOf(u) && (
                          <form action={closeAdminAction}>
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="user_id" value={u.id} />
                            <button id={`team-close-${u.id}`} type="submit" className={`${btnGhost} ${btnSmall}`} title={t.team.closeHint}>
                              {t.team.close}
                            </button>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title={t.users.newTitle} className="mt-5">
        <form action={createStaffAction} className="grid gap-3">
          <input type="hidden" name="locale" value={locale} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t.users.fullName}>
              <input id="u-name" name="full_name" required className={inputCls} />
            </Field>
            <Field label={t.users.email}>
              <input id="u-email" name="email" type="email" dir="ltr" required autoComplete="off" className={inputCls} />
            </Field>
            <Field label={t.users.password} hint={t.users.passwordHint}>
              <input id="u-password" name="password" type="password" dir="ltr" required minLength={8} autoComplete="new-password" className={inputCls} />
            </Field>
          </div>
          <fieldset>
            <legend className="mb-1 text-xs font-semibold text-ink-soft">{t.users.roles}</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-1.5">
              {staffRoles.map((r) => (
                <label key={r.id} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" name="roles" value={r.code} className="size-4 accent-[#0e3a5b]" />
                  {nameOf(locale, r)}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <button type="submit" className={btnPrimary}>
              {t.users.create}
            </button>
          </div>
        </form>
      </Card>

      {/* المصفوفة تُعدَّل هنا. المقفول (المدير العامّ، إدارة الحسابات) يُعرض ولا يُرسَل. */}
      <Card title={t.users.matrixTitle} hint={t.users.matrixHint} className="mt-5">
        <form action={setRolePermissionsAction}>
          <input type="hidden" name="locale" value={locale} />
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls} />
                  {staffRoles.map((r) => (
                    <th key={r.id} className={`${thCls} text-center`}>
                      {nameOf(locale, r)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {permissions
                  .filter((p) => p.module !== 'supplier' && !RETIRED_PERMISSIONS.includes(p.code))
                  .map((p) => (
                    <tr key={p.code}>
                      <td className={tdCls}>{label(p)}</td>
                      {staffRoles.map((r) => {
                        const granted = r.role_permissions.some((x) => x.permission_code === p.code)
                        const locked = !isEditableRole(r.code) || (LOCKED_PERMISSIONS as readonly string[]).includes(p.code)
                        return (
                          <td key={r.id} className={`${tdCls} text-center`}>
                            {locked ? (
                              granted ? (
                                <span className="font-bold text-ok" title={t.users.locked} aria-label={`${t.common.yes} — ${t.users.locked}`}>
                                  ✓
                                </span>
                              ) : (
                                <span className="text-line-strong" title={t.users.locked} aria-label={`${t.common.no} — ${t.users.locked}`}>
                                  ·
                                </span>
                              )
                            ) : (
                              <input
                                type="checkbox"
                                name={`grant:${r.code}`}
                                value={p.code}
                                defaultChecked={granted}
                                aria-label={`${nameOf(locale, r)} — ${label(p)}`}
                                className="size-4 accent-[#0e3a5b]"
                              />
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="submit" className={btnPrimary}>
              {t.users.saveMatrix}
            </button>
            <button type="submit" formAction={resetRolePermissionsAction} className={btnGhost}>
              {t.users.resetMatrix}
            </button>
          </div>
        </form>
      </Card>
    </>
  )
}
