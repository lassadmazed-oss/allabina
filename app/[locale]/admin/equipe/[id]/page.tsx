import Link from 'next/link'
import { notFound } from 'next/navigation'
import KeepAnswers from '@/components/KeepAnswers'
import { Btn, Card, Facts, Field, FormGrid, Grid, MoreItem, PageHead, Pill, Section, Sheet, Submit, Table } from '@/components/admin/kit'
import FariqNotice from '@/components/admin/fariq/FariqNotice'
import PositionCard from '@/components/admin/fariq/PositionCard'
import { assignStaffAction, leaveStaffAction, saveStaffFileAction } from '@/lib/actions/fariq'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { displayPhone } from '@/lib/citizens'
import { FARIQ_LIMITS, dayText } from '@/lib/fariq'
import { getAccountsWithoutFile, getDepartments, getPositions, getStaffBoard, getStaffFile } from '@/lib/fariq-queries'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { fariqDict } from '@/lib/i18n/fariq'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: fariqDict(toLocale((await params).locale)).title }
}

/**
 * ملفّ موظّف واحد — «فريق اللّبنة» المرحلة الأولى (10/12/2026): المنصب والقسم والمسؤول توّا، بطاقة المنصب، اللي تحت
 * مسؤوليتو، وتاريخ التعيينات. «بدّل التعيين» (منصب ولّا مسؤول جديد) هو الفعل الرئيسي؛ البيانات والخروج في «أكثر».
 */
export default async function StaffFilePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string; open?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const d = fariqDict(locale)
  // speed (11/12/2026): the file, the positions and the departments need no session: they start with the session check
  // (a refused session drops them); the manager's lists (by right) start right after it, together with them
  const fileRead = isUuid(id) ? started(getStaffFile(id)) : null
  const positionsRead = started(getPositions())
  const departmentsRead = started(getDepartments())
  const session = await requireStaff(locale, 'staff.read')
  if (!isUuid(id) || !fileRead) notFound()
  const canManage = session.permissions.has('staff.manage')
  const managerRead = canManage ? Promise.all([getStaffBoard(), getAccountsWithoutFile()]) : null
  managerRead?.catch(() => {})
  const [data, positions, departments] = await Promise.all([fileRead, positionsRead, departmentsRead])
  if (!data) notFound()
  const { file, assignments, reports, names, account } = data
  const [board, accounts] = managerRead ? await managerRead : [null, []]

  const list = `/${locale}/admin/equipe`
  const here = `${list}/${id}`
  const posById = new Map(positions.map((p) => [p.id, p]))
  const deptById = new Map(departments.map((x) => [x.id, x]))
  const title = (p: { title_ar: string; title_fr: string | null } | undefined) => (p ? (locale === 'fr' && p.title_fr) || p.title_ar : '—')
  const deptName = (deptId: string | null) => {
    const x = deptId ? deptById.get(deptId) : undefined
    return x ? (locale === 'fr' && x.name_fr) || x.name_ar : d.noDepartment
  }
  const current = assignments.find((a) => a.ends_on === null) ?? assignments[0]
  const position = current ? posById.get(current.position_id) : undefined
  const firstDay = assignments.length ? assignments[assignments.length - 1].starts_on : null
  const active = file.status === 'active'
  const usable = positions.filter((p) => p.active)
  const managers = (board?.files ?? []).filter((f) => f.status === 'active' && f.id !== id)
  const linkable = account ? [{ id: account.id, full_name: account.full_name, phone: null }, ...accounts] : accounts
  const refused = (sheet: string) => sp.open === sheet && !!sp.err
  const anyRefused = ['assign', 'edit', 'leave'].some(refused)
  const today = tunisToday()
  const canRights = session.permissions.has('users.manage')

  const managerLink = (managerId: string | null) =>
    managerId ? (
      <Link href={`${list}/${managerId}`} className="text-brand underline-offset-4 hover:underline">
        <bdi>{names.get(managerId) ?? '—'}</bdi>
      </Link>
    ) : (
      d.noManager
    )

  const facts = [
    { label: d.ref, value: <span className="num">{ltr(file.ref)}</span> },
    { label: d.status, value: <Pill tone={active ? 'ok' : 'dim'}>{d.statuses[file.status]}</Pill> },
    { label: d.position, value: title(position) },
    { label: d.department, value: current ? deptName(current.department_id) : '—' },
    { label: d.manager, value: current ? managerLink(current.manager_id) : '—' },
    { label: d.firstDay, value: <span className="num">{dayText(firstDay)}</span> },
    ...(active && current ? [{ label: d.since, value: <span className="num">{dayText(current.starts_on)}</span> }] : []),
    ...(!active ? [{ label: d.leftOn, value: <span className="num">{dayText(file.left_on)}</span> }] : []),
    ...(!active && file.left_reason ? [{ label: d.leftReason, value: <bdi>{file.left_reason}</bdi> }] : []),
    ...(file.phone ? [{ label: d.phone, value: <a href={`tel:${file.phone}`} className="num font-semibold text-brand">{ltr(displayPhone(file.phone))}</a> }] : []),
    {
      label: d.accountLabel,
      value: account ? (
        canRights ? (
          <Link href={`/${locale}/admin/utilisateurs/${account.id}`} className="text-brand underline-offset-4 hover:underline">
            <bdi>{account.full_name}</bdi> · {d.rights}
          </Link>
        ) : (
          <bdi>{account.full_name}</bdi>
        )
      ) : (
        d.noAccount
      ),
    },
    ...(file.note ? [{ label: d.note, value: <bdi>{file.note}</bdi> }] : []),
  ]

  return (
    <>
      <PageHead
        back={{ href: list, label: d.back }}
        title={file.full_name}
        sub={[title(position), current ? deptName(current.department_id) : null].filter(Boolean).join(' · ')}
        action={
          canManage && usable.length > 0 ? (
            <Btn sheet="assign" kind="gold" ai="roadmap">
              {active ? d.assign : d.comeback}
            </Btn>
          ) : undefined
        }
        more={
          canManage ? (
            <>
              <MoreItem href={`${here}?open=edit`} ai="addressbook" label={d.edit} />
              {active ? <MoreItem href={`${here}?open=leave`} ai="door" label={d.leave} hint={d.leaveHint} /> : null}
              <MoreItem href={`${list}/organigramme`} ai="roadmap" label={d.orgLink} hint={d.orgHint} />
            </>
          ) : undefined
        }
        moreLabel={d.more}
        closeLabel={d.close}
      />
      {!anyRefused && <FariqNotice ok={sp.ok} err={sp.err} d={d} />}
      {!active && reports.length > 0 && (
        <p className="ak-notice ak-notice--bad" role="alert">
          {d.orphans.replace('{n}', ltr(String(reports.length)))}
        </p>
      )}

      <Grid kind="wide">
        <Card title={file.full_name}>
          <div id="staff-facts">
            <Facts items={facts} />
          </div>
        </Card>
        <Card title={`${d.card}${position ? ` · ${title(position)}` : ''}`}>
          <PositionCard locale={locale} position={position} reportsTo={position?.reports_to ? title(posById.get(position.reports_to)) : null} d={d} />
        </Card>
      </Grid>

      <Section title={d.team} id="staff-team">
        {reports.length === 0 ? (
          <p className="text-sm text-muted">{d.teamEmpty}</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {reports.map((r) => (
              <li key={r.file.id}>
                <Link href={`${list}/${r.file.id}`} className="ak-chip">
                  <bdi>{r.file.full_name}</bdi> · {title(posById.get(r.assignment.position_id))}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={d.history} id="staff-history">
        <Table
          cols={[
            { key: 'kind', label: d.change, phone: 'meta' },
            { key: 'position', label: d.position, phone: 'title' },
            { key: 'from', label: d.from, phone: 'sub' },
            { key: 'to', label: d.to, phone: 'sub' },
            { key: 'department', label: d.department, phone: 'meta' },
            { key: 'manager', label: d.manager, phone: 'meta' },
          ]}
          rows={assignments.map((a) => ({
            key: a.id,
            cells: {
              kind: (
                <>
                  <Pill tone={a.kind === 'start' ? 'gold' : 'info'}>{d.kinds[a.kind]}</Pill>
                  {a.reason ? <small className="ms-1 text-xs text-ink-soft"><bdi>{a.reason}</bdi></small> : null}
                </>
              ),
              position: title(posById.get(a.position_id)),
              from: <span className="num">{dayText(a.starts_on)}</span>,
              to: a.ends_on ? <span className="num">{dayText(a.ends_on)}</span> : d.now,
              department: deptName(a.department_id),
              manager: managerLink(a.manager_id),
            },
          }))}
        />
      </Section>

      {canManage && usable.length > 0 && (
        <Sheet
          id="assign"
          title={active ? d.assignTitle : d.comeback}
          kicker={file.full_name}
          closeLabel={d.close}
          defaultOpen={refused('assign')}
          closeHref={here}
          notice={refused('assign') ? <FariqNotice err={sp.err} d={d} /> : undefined}
          footer={
            <Submit form="assign-form" kind="gold" pending={d.saving}>
              {d.save}
            </Submit>
          }
        >
          <p className="mb-3 text-sm leading-6 text-ink-soft">{active ? `${d.assignHint} ${d.assignSameDay}` : d.comebackHint}</p>
          <form id="assign-form" action={assignStaffAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={id} />
            <KeepAnswers formId="assign-form" screen={`${here}#assign`} />
            <FormGrid>
              <Field label={d.position} required={d.required}>
                <select name="position_id" required defaultValue={current && posById.get(current.position_id)?.active ? current.position_id : ''} className="ui-input">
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
                <select name="manager_id" defaultValue={current?.manager_id && managers.some((m) => m.id === current.manager_id) ? current.manager_id : ''} className="ui-input">
                  <option value="">{d.managerNone}</option>
                  {managers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={d.assignFrom} required={d.required}>
                <input name="starts_on" type="date" required defaultValue={today} className="ui-input num" />
              </Field>
              <Field label={d.reason} optional={d.optional}>
                <input name="reason" maxLength={FARIQ_LIMITS.reason} dir="auto" className="ui-input" />
              </Field>
            </FormGrid>
          </form>
        </Sheet>
      )}

      {canManage && (
        <Sheet
          id="edit"
          title={d.editTitle}
          kicker={file.full_name}
          closeLabel={d.close}
          defaultOpen={sp.open === 'edit'}
          closeHref={here}
          notice={refused('edit') ? <FariqNotice err={sp.err} d={d} /> : undefined}
          footer={
            <Submit form="edit-form" kind="gold" pending={d.saving}>
              {d.save}
            </Submit>
          }
        >
          <form id="edit-form" action={saveStaffFileAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={id} />
            <KeepAnswers formId="edit-form" screen={`${here}#edit`} />
            <FormGrid>
              <Field label={d.fullName} required={d.required}>
                <input name="full_name" required minLength={2} maxLength={FARIQ_LIMITS.name} dir="auto" defaultValue={file.full_name} className="ui-input" />
              </Field>
              <Field label={d.phone} optional={d.optional}>
                <input name="phone" inputMode="tel" dir="ltr" defaultValue={file.phone ? displayPhone(file.phone) : ''} className="ui-input num" />
              </Field>
              <Field label={d.account} optional={d.optional} hint={d.accountHint}>
                <select name="user_id" defaultValue={file.user_id ?? ''} className="ui-input">
                  <option value="">{d.accountNone}</option>
                  {linkable.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.full_name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={d.note} optional={d.optional} wide>
                <textarea name="note" rows={2} maxLength={FARIQ_LIMITS.note} dir="auto" defaultValue={file.note ?? ''} className="ui-input" />
              </Field>
            </FormGrid>
          </form>
        </Sheet>
      )}

      {canManage && active && (
        <Sheet
          id="leave"
          title={d.leaveTitle}
          kicker={file.full_name}
          closeLabel={d.close}
          defaultOpen={sp.open === 'leave'}
          closeHref={here}
          notice={refused('leave') ? <FariqNotice err={sp.err} d={d} /> : undefined}
          footer={
            <Submit form="leave-form" kind="danger" pending={d.saving}>
              {d.leaveConfirm}
            </Submit>
          }
        >
          <p className="mb-3 text-sm leading-6 text-ink-soft">{d.leaveHint}</p>
          <form id="leave-form" action={leaveStaffAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={id} />
            <FormGrid>
              <Field label={d.leaveOn} required={d.required}>
                <input name="left_on" type="date" required defaultValue={today} className="ui-input num" />
              </Field>
              <Field label={d.leftReason} optional={d.optional}>
                <input name="reason" maxLength={FARIQ_LIMITS.reason} dir="auto" className="ui-input" />
              </Field>
            </FormGrid>
          </form>
        </Sheet>
      )}
    </>
  )
}
