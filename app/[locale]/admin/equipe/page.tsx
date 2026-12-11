import KeepAnswers from '@/components/KeepAnswers'
import { Btn, Chips, Empty, Field, FormGrid, MoreItem, PageHead, Pill, Sheet, Submit, Table } from '@/components/admin/kit'
import FariqNotice from '@/components/admin/fariq/FariqNotice'
import { openStaffFileAction } from '@/lib/actions/fariq'
import { requireStaff } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { FARIQ_LIMITS, currentOf, dayText, firstDayOf, isStaffStatus } from '@/lib/fariq'
import { getAccountsWithoutFile, getStaffBoard } from '@/lib/fariq-queries'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { fariqDict } from '@/lib/i18n/fariq'
import { primeDict } from '@/lib/i18n/prime'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: fariqDict(toLocale((await params).locale)).title }
}

/**
 * «ملفّات الفريق» — «فريق اللّبنة» المرحلة الأولى (10/12/2026، Saif: «نبدا بالمرحلة الأولى، ملفّ الموظّف»).
 * شكون في الخدمة، في أنا منصب، مسؤولو شكون ومن وقتاش. الملفّ الجديد في ورقة؛ حسابات الفريق بلا ملفّ تحت القائمة.
 */
export default async function StaffFilesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; open?: string; f?: string; user?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const d = fariqDict(locale)
  const pd = primeDict(locale)
  const session = await requireStaff(locale, 'staff.read')
  const canManage = session.permissions.has('staff.manage')
  const [{ files, assignments, positions, departments }, accounts] = await Promise.all([
    getStaffBoard(),
    canManage ? getAccountsWithoutFile() : Promise.resolve([]),
  ])

  const path = `/${locale}/admin/equipe`
  const filter = sp.f === 'all' ? 'all' : sp.f && isStaffStatus(sp.f) ? sp.f : 'active'
  const current = currentOf(assignments)
  const firstDay = firstDayOf(assignments)
  const posById = new Map(positions.map((p) => [p.id, p]))
  const deptById = new Map(departments.map((x) => [x.id, x]))
  const nameById = new Map(files.map((f) => [f.id, f.full_name]))
  const title = (p: { title_ar: string; title_fr: string | null } | undefined) => (p ? (locale === 'fr' && p.title_fr) || p.title_ar : '—')
  const deptName = (id: string | null) => {
    const x = id ? deptById.get(id) : undefined
    return x ? (locale === 'fr' && x.name_fr) || x.name_ar : d.noDepartment
  }
  const counts = { active: files.filter((f) => f.status === 'active').length, left: files.filter((f) => f.status === 'left').length }
  const shown = filter === 'all' ? files : files.filter((f) => f.status === filter)
  const usable = positions.filter((p) => p.active)
  const managers = files.filter((f) => f.status === 'active')
  const pickUser = sp.user && isUuid(sp.user) && accounts.some((a) => a.id === sp.user) ? sp.user : ''
  const prefill = pickUser ? accounts.find((a) => a.id === pickUser) : undefined
  const refused = sp.open === 'new' && !!sp.err
  const today = tunisToday()

  return (
    <>
      <PageHead
        title={d.title}
        sub={d.sub}
        action={
          canManage ? (
            usable.length > 0 ? (
              <Btn sheet="new" kind="gold" ai="team">
                {d.open}
              </Btn>
            ) : (
              <Btn href={`${path}/fonctions`} kind="gold" ai="team">
                {d.positionsLink}
              </Btn>
            )
          ) : undefined
        }
        more={
          <>
            <MoreItem href={`${path}/fonctions`} ai="blueprint" label={d.positionsLink} hint={d.positionsHint} />
            <MoreItem href={`${path}/organigramme`} ai="roadmap" label={d.orgLink} hint={d.orgHint} />
            <MoreItem href={`${path}/primes`} ai="coins" label={pd.link} hint={pd.linkHint} />
          </>
        }
        moreLabel={d.more}
        closeLabel={d.close}
      >
        <Chips
          label={d.title}
          items={[
            { href: path, label: d.filterStatuses.active, count: counts.active, on: filter === 'active' },
            { href: `${path}?f=left`, label: d.filterStatuses.left, count: counts.left, on: filter === 'left' },
            { href: `${path}?f=all`, label: d.all, count: files.length, on: filter === 'all' },
          ]}
        />
      </PageHead>
      {!refused && <FariqNotice ok={sp.ok} err={sp.err} d={d} />}

      <div id="staff-files">
        <Table
          cols={[
            { key: 'name', label: d.cols.name, phone: 'title' },
            { key: 'position', label: d.cols.position, phone: 'sub' },
            { key: 'department', label: d.cols.department, phone: 'meta' },
            { key: 'manager', label: d.cols.manager, phone: 'meta' },
            { key: 'since', label: d.cols.since, phone: 'meta' },
            ...(filter === 'active' ? [] : [{ key: 'status', label: d.cols.status, phone: 'meta' as const }]),
          ]}
          rows={shown.map((f) => {
            const a = current.get(f.id)
            return {
              key: f.id,
              href: `${path}/${f.id}`,
              tone: f.status === 'left' ? ('dim' as const) : undefined,
              cells: {
                name: (
                  <>
                    <bdi>{f.full_name}</bdi> <span className="num text-xs font-normal text-muted">{ltr(f.ref)}</span>
                  </>
                ),
                position: title(a ? posById.get(a.position_id) : undefined),
                department: a ? deptName(a.department_id) : '—',
                manager: a?.manager_id ? <bdi>{nameById.get(a.manager_id) ?? '—'}</bdi> : d.noManager,
                since: <span className="num">{dayText(a?.starts_on ?? firstDay.get(f.id))}</span>,
                status: <Pill tone={f.status === 'active' ? 'ok' : 'dim'}>{d.statuses[f.status]}</Pill>,
              },
            }
          })}
          empty={
            <Empty
              ai="team"
              title={d.empty}
              text={usable.length > 0 ? d.emptyText : d.noPositions}
              action={
                canManage ? (
                  usable.length > 0 ? (
                    <Btn sheet="new" kind="gold">
                      {d.open}
                    </Btn>
                  ) : (
                    <Btn href={`${path}/fonctions`} kind="gold">
                      {d.positionsLink}
                    </Btn>
                  )
                ) : undefined
              }
            />
          }
        />
      </div>

      {canManage && accounts.length > 0 && usable.length > 0 && (
        <section id="staff-accounts" aria-label={d.accountsTitle} className="mt-4 rounded-xl border border-line bg-surface px-3 py-2.5">
          <h2 className="font-display text-sm font-semibold text-ink">
            {d.accountsTitle} <span className="num text-xs font-normal text-muted">({ltr(String(accounts.length))})</span>
          </h2>
          <p className="text-xs text-muted">{d.accountsHint}</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {accounts.map((a) => (
              <li key={a.id}>
                <a href={`${path}?user=${a.id}#new`} className="ak-chip">
                  <bdi>{a.full_name}</bdi> · {d.openFor}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {canManage && usable.length > 0 && (
        <Sheet
          id="new"
          title={d.newTitle}
          closeLabel={d.close}
          defaultOpen={refused || !!pickUser}
          closeHref={path}
          notice={refused ? <FariqNotice err={sp.err} d={d} /> : undefined}
          footer={
            <Submit form="new-file-form" kind="gold" pending={d.saving}>
              {d.save}
            </Submit>
          }
        >
          <form id="new-file-form" action={openStaffFileAction}>
            <input type="hidden" name="locale" value={locale} />
            <KeepAnswers formId="new-file-form" screen={`${path}#new`} />
            <FormGrid>
              <Field label={d.fullName} required={d.required}>
                <input name="full_name" required minLength={2} maxLength={FARIQ_LIMITS.name} dir="auto" defaultValue={prefill?.full_name ?? ''} className="ui-input" data-ak-autofocus />
              </Field>
              <Field label={d.phone} optional={d.optional}>
                <input name="phone" inputMode="tel" dir="ltr" defaultValue={prefill?.phone ? displayPhone(prefill.phone) : ''} className="ui-input num" />
              </Field>
              <Field label={d.position} required={d.required}>
                <select name="position_id" required defaultValue="" className="ui-input">
                  <option value="" disabled>
                    {d.pick}
                  </option>
                  {usable.map((p) => (
                    <option key={p.id} value={p.id}>
                      {title(p)}
                      {p.department_id ? ` · ${deptName(p.department_id)}` : ''}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={d.manager} optional={d.optional}>
                <select name="manager_id" defaultValue="" className="ui-input">
                  <option value="">{d.managerNone}</option>
                  {managers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={d.startsOn} required={d.required}>
                <input name="starts_on" type="date" required defaultValue={today} className="ui-input num" />
              </Field>
              <Field label={d.account} optional={d.optional} hint={d.accountHint}>
                <select name="user_id" defaultValue={pickUser} className="ui-input">
                  <option value="">{d.accountNone}</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.full_name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={d.note} optional={d.optional} wide>
                <textarea name="note" rows={2} maxLength={FARIQ_LIMITS.note} dir="auto" className="ui-input" />
              </Field>
            </FormGrid>
          </form>
        </Sheet>
      )}
    </>
  )
}
