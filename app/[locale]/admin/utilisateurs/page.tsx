import TeamAccess from '@/components/TeamAccess'
import TeamOpen, { type FoundAccount } from '@/components/TeamOpen'
import RoleMatrix from '@/components/RoleMatrix'
import { Field, Pill, btnGhost, btnPrimary, btnSmall, thCls } from '@/components/ui'
import { Btn, Notice, PageHead, Sheet } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import FieldMessages from '@/components/admin/kit/FieldMessages'
import OneChecked from '@/components/admin/kit/OneChecked'
import BringIntoView from '@/components/admin/kit/BringIntoView'
import KeepFold from '@/components/admin/kit/KeepFold'
import KeepAnswers from '@/components/KeepAnswers'
import { setTeamProductsAction } from '@/lib/actions/house-accounts'
import { getHouseMemberIds } from '@/lib/house-queries'
import { createStaffAction, resetRolePermissionsAction, setRolePermissionsAction } from '@/lib/actions/users'
import SearchChip from '@/components/admin/SearchChip'
import { searchIds } from '@/lib/admin-search-queries'
import { requireStaff } from '@/lib/auth'
import { displayPhone, normalizePhone } from '@/lib/citizens'
import { cellOf, matrixOrder, type CellState } from '@/lib/esp-admin'
import { formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { adminSearchText } from '@/lib/i18n/v4/admin-search'
import { LOCKED_PERMISSIONS, RETIRED_PERMISSIONS, effectivePermissions, isEditableRole } from '@/lib/rbac'
import { TEAM_SECTIONS, presetOf } from '@/lib/rights'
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
  searchParams: Promise<{ ok?: string; err?: string; tel?: string; open?: string; q?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'users.manage')

  const [{ data: roleData }, { data: permData }, { data: userData }, { data: overrideData }, houseIds] = await Promise.all([
    sb().from('roles').select('id, code, name_ar, name_fr, kind, role_permissions(permission_code)').order('sort'),
    sb().from('permissions').select('code, label_ar, label_fr, module').order('module').order('code'),
    sb()
      .from('users')
      .select('id, full_name, email, status, user_roles!user_roles_user_id_fkey(role_id), citizens!citizens_user_id_fkey(id, phone)')
      .eq('kind', 'staff')
      .order('created_at'),
    sb().from('user_permissions').select('user_id, permission_code, granted'),
    getHouseMemberIds(),
  ])
  // من زِيد له شيء على دوره أو نُزع منه: يُعلَّم في القائمة، وبطاقتو تتحلّ على «على القياس»
  const overrides = (overrideData ?? []) as { user_id: string; permission_code: string; granted: boolean }[]
  const adjusted = new Set(overrides.map((o) => o.user_id))
  const roles = (roleData ?? []) as unknown as Role[]
  const staffRoles = roles.filter((r) => r.kind === 'staff')
  const permissions = (permData ?? []) as Permission[]
  // «بحث: …» (manager 10/12/2026): what the admin search box finds for the team — name, e-mail, phone; the rest of the page as it is
  const searched = await searchIds(session, locale, 'staff', sp.q)
  const team = (userData ?? []) as unknown as StaffUser[]
  const users = searched ? team.filter((u) => searched.ids.has(u.id)) : team
  const label = (p: Permission) => (locale === 'fr' ? p.label_fr : p.label_ar)
  const fileOf = (u: StaffUser) => (Array.isArray(u.citizens) ? (u.citizens[0] ?? null) : u.citizens)
  const ta = t.teamAccess
  const roleOptions = staffRoles.map((r) => ({
    code: r.code,
    name: nameOf(locale, r),
    codes: r.role_permissions.map((x) => x.permission_code),
  }))
  const sectionOptions = TEAM_SECTIONS.map((s) => ({ key: s.key, label: ta.sections[s.key], codes: [...s.codes] as string[] }))
  // A7 «استوديو التصميم» (07/12/2026): مصفوفة واضحة — كلّ دور (المدير · الكوميرسيال · الشاف · المصوّر قبل) قدّام كلّ خدمة
  const mx = espAdmin(locale).matrix
  const matrixRoles = matrixOrder(staffRoles).map((r) => {
    const held = new Set(r.role_permissions.map((x) => x.permission_code))
    return { id: r.id, code: r.code, name: nameOf(locale, r), cells: sectionOptions.map((sec) => cellOf(held, sec.codes)) }
  })
  const CELL: Record<CellState, { mark: string; cls: string; label: string }> = {
    full: { mark: '✓', cls: 'bg-ok-soft text-ok', label: mx.full },
    partial: { mark: '◐', cls: 'bg-gold-light/50 text-ink', label: mx.partial },
    none: { mark: '—', cls: 'text-faint', label: mx.none },
  }
  const houseCard = locale === 'fr' ? { title: 'Ajoute des produits', on: 'Oui', off: 'Non', open: 'Lui ouvrir', close: 'Lui fermer' } : { title: 'يهبّط المنتوجات', on: 'إيه', off: 'لا', open: 'حلّهالو', close: 'سكّرهالو' }
  const accessLabels = {
    custom: ta.custom,
    customHint: ta.customHint,
    partial: ta.partial,
    nothing: ta.nothing,
    gives: ta.gives,
    save: ta.save,
    details: ta.details,
    generalNoCustom: ta.generalNoCustom,
    change: ta.change,
    fold: ta.fold,
    remove: t.team.close,
    removeHint: t.team.closeHint,
    suspend: t.users.suspend,
    reactivate: t.users.reactivate,
  }

  // «زيد عضو للفريق»: الحساب العادي بنومرو التليفون (أيّ كتيبة: +216، فراغات)
  const typed = (sp.tel ?? '').slice(0, 30)
  const tel = normalizePhone(typed)
  let found: FoundAccount | null = null
  if (tel) {
    const { data: file } = await sb().from('citizens').select('user_id, phone, email, phone_verified_at').eq('phone', tel).maybeSingle()
    if (file?.user_id) {
      const { data: account } = await sb()
        .from('users')
        .select('id, full_name, kind, status, created_at')
        .eq('id', file.user_id)
        .maybeSingle()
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

  // compact (manager 09/12/2026, «admin compact»): no lede; «add a member» is the page's one action, in a sheet (opened
  // again on its search, `?tel=`); the team, the roles × sections matrix, the new account and the role templates in ONE
  // box that scrolls, a link to each under the title
  const OPEN_SHEET = 'team-open'
  // a refused new account: its fold opens again with the message at its top, not at the top of the page
  const staffRefused = sp.open === 'staff' && !!sp.err
  const jumps = [
    { href: '#team', label: t.auth.kinds.staff, count: users.length },
    { href: '#roles-matrix', label: mx.title },
    { href: '#new-staff', label: t.users.newTitle },
    { href: '#role-templates', label: t.users.matrixTitle },
  ]

  return (
    <>
      <PageHead
        title={t.users.title}
        action={
          <Btn sheet={OPEN_SHEET} kind="gold" size="sm">
            {t.team.addTitle}
          </Btn>
        }
      >
        <div className={searched ? 'ak-qline' : undefined}>
          {searched && <SearchChip text={searched.text} clear={`/${locale}/admin/utilisateurs`} w={adminSearchText(locale)} />}
          <nav className="ak-chips" aria-label={t.users.title}>
            <ul>
              {jumps.map((j) => (
                <li key={j.href}>
                  <a href={j.href} className="ak-chip">
                    {j.label}
                    {j.count !== undefined && <span className="num"> ({formatNumber(j.count)})</span>}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </PageHead>
      <Notice ok={sp.ok} err={staffRefused ? undefined : sp.err} t={t} />
      <KeepFold />

      <Sheet
        id={OPEN_SHEET}
        title={t.team.addTitle}
        defaultOpen={!!sp.tel}
        closeHref={sp.tel ? `/${locale}/admin/utilisateurs` : undefined}
        closeLabel={t.v4admin.close}
      >
        {/* «يعمل كونت نتاعو عادي … وأنا نلوّج على النمرو هذاك … وقت نحبّ نفتحو، وقت نحبّ نحّي» (24/11/2026) */}
        <TeamOpen locale={locale} t={t} typed={typed} tel={tel} found={found} roles={staffRoles} />
      </Sheet>

      <Fit className="ak-fit--card aa-panes" label={t.users.title}>
        {/* صفحة الفريق على طريقة مزاد (02/12/2026): بطاقة لكلّ عضو — دور بنقرة ولّا «على القياس» قسم بقسم */}
        <section id="team" aria-label={t.users.title}>
          <h2 className="aa-pane-h">{t.auth.kinds.staff}</h2>
          <p className="aa-pane-hint aa-pane-hint--first">{ta.lede}</p>
          <div id="team-members" className="grid gap-3 px-3.5 pb-3.5">
            {users.map((u) => {
              const mine = new Set(u.user_roles.map((r) => r.role_id))
              const myRoles = staffRoles.filter((r) => mine.has(r.id))
              const self = u.id === session.userId
              const general = myRoles.some((r) => r.code === 'super_admin')
              const fromRoles = myRoles.flatMap((r) => r.role_permissions.map((x) => x.permission_code))
              const held = [
                ...effectivePermissions(
                  fromRoles,
                  overrides.filter((o) => o.user_id === u.id),
                ),
              ]
              const phone = fileOf(u)?.phone
              return (
                <div key={u.id} id={`m-${u.id}`} className="scroll-mt-4 rounded-[16px] border border-line bg-white p-3">
                  <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h2 className="text-base font-bold text-ink">{u.full_name}</h2>
                    {phone && <span className="num text-sm text-muted">{ltr(displayPhone(phone))}</span>}
                    {u.email && <span className="text-xs text-muted">{ltr(u.email)}</span>}
                    {self && <Pill tone="gold">{t.users.you}</Pill>}
                    {u.status !== 'active' && <Pill tone="red">{t.suppliers.status.suspended}</Pill>}
                    {adjusted.has(u.id) && <Pill tone="gold">{t.rights.changed}</Pill>}
                  </div>
                  {self ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {myRoles.map((r) => (
                        <Pill key={r.id} tone="blue">
                          {nameOf(locale, r)}
                        </Pill>
                      ))}
                      <span className="text-xs text-muted">{ta.selfHint}</span>
                    </div>
                  ) : (
                    <TeamAccess
                      locale={locale}
                      userId={u.id}
                      initialChoice={presetOf(
                        myRoles.map((r) => r.code),
                        adjusted.has(u.id),
                      )}
                      held={held}
                      roles={roleOptions}
                      sections={sectionOptions}
                      general={general}
                      leave={u.status !== 'active' ? 'reactivate' : fileOf(u) ? 'close' : 'suspend'}
                      detailsHref={`/${locale}/admin/utilisateurs/${u.id}`}
                      labels={accessLabels}
                    />
                  )}
                  {/* كونتوات المنتوجات (سيف، 22/12/2026): نفس حسابو، ودورو يقعد */}
                  {!self && (houseIds.has(u.id) || (!general && u.status === 'active')) && (
                    <form action={setTeamProductsAction} className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="user_id" value={u.id} />
                      <input type="hidden" name="to" value={houseIds.has(u.id) ? 'off' : 'on'} />
                      <span className="text-sm font-semibold text-ink">{houseCard.title}</span>
                      <Pill tone={houseIds.has(u.id) ? 'green' : 'gray'}>{houseIds.has(u.id) ? houseCard.on : houseCard.off}</Pill>
                      <button id={`m-${u.id}-products`} type="submit" className={`${btnGhost} ${btnSmall} ms-auto`}>
                        {houseIds.has(u.id) ? houseCard.close : houseCard.open}
                      </button>
                    </form>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* ── A7: مصفوفة صلاحيات الفريق للقراءة — دور × خدمة؛ التعديل في «قوالب الأدوار» تحت وفي بطاقة كلّ شخص ── */}
        <section id="roles-matrix" aria-label={mx.title}>
          <h2 className="aa-pane-h">{mx.title}</h2>
          <p className="aa-pane-hint">{mx.hint}</p>
          <ul className="mt-4 grid gap-3 @3xl:hidden">
            {matrixRoles.map((r) => (
              <li key={r.id} data-role={r.code} className="rounded-[16px] border border-line bg-white p-3">
                <strong className="font-display text-sm font-semibold text-ink">{r.name}</strong>
                <span className="mt-2 flex flex-wrap gap-1.5">
                  {sectionOptions.map((sec, i) =>
                    r.cells[i] === 'none' ? null : (
                      <span
                        key={sec.key}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-display text-xs font-medium ${CELL[r.cells[i]].cls}`}
                      >
                        {CELL[r.cells[i]].mark} {sec.label}
                      </span>
                    ),
                  )}
                </span>
              </li>
            ))}
          </ul>
          <div className="relative mt-4 hidden overflow-x-auto @3xl:block">
            <table id="roles-matrix-table" className="w-full">
              <thead>
                <tr>
                  <th className="ui-th">{mx.role}</th>
                  {sectionOptions.map((sec) => (
                    <th key={sec.key} className="ui-th min-w-18 px-2 text-center align-bottom leading-5 whitespace-normal">
                      {sec.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrixRoles.map((r) => (
                  <tr key={r.id} data-role={r.code}>
                    <th scope="row" className="ui-td text-start font-display font-semibold text-ink">
                      {r.name}
                    </th>
                    {r.cells.map((c, i) => (
                      <td key={sectionOptions[i].key} className="ui-td text-center">
                        <span
                          title={CELL[c].label}
                          className={`inline-grid size-7 place-items-center rounded-full text-sm font-bold ${CELL[c].cls}`}
                        >
                          {CELL[c].mark}
                          <span className="sr-only">{CELL[c].label}</span>
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* التليفون (02/12/2026): الحساب الجديد وقوالب الأدوار مطويّين تحت — الصفحة تبدا بالفريق */}
        <section aria-label={t.users.newTitle}>
          <details id="new-staff" className="ak-fold mb-0" open={staffRefused}>
            <summary>{t.users.newTitle}</summary>
            <div>
              {staffRefused && <Notice err={sp.err} t={t} />}
              {staffRefused && <BringIntoView id="new-staff" />}
              <form id="new-staff-form" action={createStaffAction} className="grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                {/* the server's rules on the page, our words under the fields; what was typed comes back after a refusal
                    (never the password) (manager 09/12, settings sweep B) */}
                <KeepAnswers formId="new-staff-form" screen={`/${locale}/admin/utilisateurs#new-staff`} />
                <OneChecked name="roles" message={t.err.role_required} />
                <FieldMessages
                  messages={{
                    full_name: t.err.full_name_required,
                    email: t.err.email_invalid,
                    password: t.err.password_short_staff,
                    roles: t.err.role_required,
                  }}
                  fallback={t.err.generic}
                />
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label={t.users.fullName}>
                    <input id="u-name" name="full_name" required minLength={2} className="ui-input" />
                  </Field>
                  <Field label={t.users.email}>
                    <input id="u-email" name="email" type="email" dir="ltr" required autoComplete="off" className="ui-input" />
                  </Field>
                  <Field label={t.users.password} hint={t.users.passwordHint}>
                    <input
                      id="u-password"
                      name="password"
                      type="password"
                      dir="ltr"
                      required
                      minLength={12}
                      autoComplete="new-password"
                      className="ui-input"
                    />
                  </Field>
                </div>
                <fieldset>
                  <legend className="mb-1 text-xs font-semibold text-ink-soft">{t.users.roles}</legend>
                  <div className="flex flex-wrap gap-x-5 gap-y-1.5">
                    {staffRoles.map((r) => (
                      <label key={r.id} className="flex items-center gap-1.5 text-sm">
                        <input type="checkbox" name="roles" value={r.code} className="size-4 accent-[#12313c]" />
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
            </div>
          </details>
        </section>

        {/* المصفوفة تُعدَّل هنا. المقفول (المدير العامّ، إدارة الحسابات) يُعرض ولا يُرسَل. */}
        <section aria-label={t.users.matrixTitle}>
          <details id="role-templates" className="ak-fold mb-0">
            <summary>{t.users.matrixTitle}</summary>
            <div>
              <p className="mb-3 text-xs leading-6 text-muted">{t.users.matrixHint}</p>
              <form action={setRolePermissionsAction}>
                <input type="hidden" name="locale" value={locale} />
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th className="ui-th" />
                        {staffRoles.map((r) => (
                          <th key={r.id} className={`${thCls} text-center`}>
                            {nameOf(locale, r)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    {/* الخانات يرسمها المتصفّح من القائمتين وشكون عندو شنوّا (السرعة، 25/11/2026) — components/RoleMatrix.tsx */}
                    <RoleMatrix
                      roles={staffRoles.map((r) => ({ id: r.id, code: r.code, name: nameOf(locale, r), editable: isEditableRole(r.code) }))}
                      permissions={permissions
                        .filter((p) => p.module !== 'supplier' && !RETIRED_PERMISSIONS.includes(p.code))
                        .map((p) => ({
                          code: p.code,
                          label: label(p),
                          locked: (LOCKED_PERMISSIONS as readonly string[]).includes(p.code),
                        }))}
                      granted={staffRoles.flatMap((r) => r.role_permissions.map((x) => `${r.code}:${x.permission_code}`))}
                      labels={{ yes: t.common.yes, no: t.common.no, locked: t.users.locked }}
                    />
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
            </div>
          </details>
        </section>
      </Fit>
    </>
  )
}
