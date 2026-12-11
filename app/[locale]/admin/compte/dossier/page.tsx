import Link from 'next/link'
import { Card, Empty, Facts, Grid, PageHead, Pill, Section, Table } from '@/components/admin/kit'
import PositionCard from '@/components/admin/fariq/PositionCard'
import { requireStaff } from '@/lib/auth'
import { dayText } from '@/lib/fariq'
import { started } from '@/lib/early-read'
import { getDepartments, getPositions, getStaffFileOfUser } from '@/lib/fariq-queries'
import { ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { fariqDict } from '@/lib/i18n/fariq'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: fariqDict(toLocale((await params).locale)).mineTitle }
}

/**
 * «ملفّي» — الموظّف يشوف ملفّو (كرّاس «فريق اللّبنة»: «ملفّي: بطاقة المنصب، المسؤول، … »). المرحلة الأولى: منصبو، قسمو،
 * مسؤولو، تاريخ مباشرتو، بطاقة منصبو وتاريخ تعييناتو. يقرا برك؛ التبديل عند الإدارة.
 */
export default async function MyStaffFilePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const d = fariqDict(locale)
  const t = getDict(locale)
  // speed (11/12/2026): the positions and departments start with the session check; the file is read by the account in
  // one wave (before: the file's id, then the file, its assignments, then the people around it)
  const positionsRead = started(getPositions())
  const departmentsRead = started(getDepartments())
  const session = await requireStaff(locale)
  const back = { href: `/${locale}/admin/compte`, label: t.account.title }
  const [data, positions, departments] = await Promise.all([getStaffFileOfUser(session.userId), positionsRead, departmentsRead])
  // no file for this account (or a file that could not be read): the same empty page as before
  if (!data) {
    return (
      <>
        <PageHead back={back} title={d.mineTitle} sub={d.mineSub} />
        <Empty ai="addressbook" title={d.mineNone} />
      </>
    )
  }
  const { file, assignments, reports, names } = data
  const posById = new Map(positions.map((p) => [p.id, p]))
  const deptById = new Map(departments.map((x) => [x.id, x]))
  const title = (p: { title_ar: string; title_fr: string | null } | undefined) => (p ? (locale === 'fr' && p.title_fr) || p.title_ar : '—')
  const deptName = (id: string | null) => {
    const x = id ? deptById.get(id) : undefined
    return x ? (locale === 'fr' && x.name_fr) || x.name_ar : d.noDepartment
  }
  const current = assignments.find((a) => a.ends_on === null) ?? assignments[0]
  const position = current ? posById.get(current.position_id) : undefined
  const firstDay = assignments.length ? assignments[assignments.length - 1].starts_on : null
  const canTeam = session.permissions.has('staff.read')
  const person = (id: string | null) =>
    id ? (
      canTeam ? (
        <Link href={`/${locale}/admin/equipe/${id}`} className="text-brand underline-offset-4 hover:underline">
          <bdi>{names.get(id) ?? '—'}</bdi>
        </Link>
      ) : (
        <bdi>{names.get(id) ?? '—'}</bdi>
      )
    ) : (
      d.noManager
    )

  return (
    <>
      <PageHead back={back} title={d.mineTitle} sub={d.mineSub} />
      <Grid kind="wide">
        <Card title={file.full_name}>
          <div id="my-file-facts">
            <Facts
              items={[
                { label: d.ref, value: <span className="num">{ltr(file.ref)}</span> },
                { label: d.status, value: <Pill tone={file.status === 'active' ? 'ok' : 'dim'}>{d.statuses[file.status]}</Pill> },
                { label: d.position, value: title(position) },
                { label: d.department, value: current ? deptName(current.department_id) : '—' },
                { label: d.manager, value: current ? person(current.manager_id) : '—' },
                { label: d.firstDay, value: <span className="num">{dayText(firstDay)}</span> },
                ...(current && file.status === 'active' ? [{ label: d.since, value: <span className="num">{dayText(current.starts_on)}</span> }] : []),
              ]}
            />
          </div>
        </Card>
        <Card title={d.card}>
          <PositionCard locale={locale} position={position} reportsTo={position?.reports_to ? title(posById.get(position.reports_to)) : null} d={d} />
        </Card>
      </Grid>
      {reports.length > 0 && (
        <Section title={d.team} id="my-team">
          <ul className="flex flex-wrap gap-1.5">
            {reports.map((r) => (
              <li key={r.file.id} className="ak-chip">
                <bdi>{r.file.full_name}</bdi> · {title(posById.get(r.assignment.position_id))}
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title={d.history} id="my-history">
        <Table
          cols={[
            { key: 'kind', label: d.change, phone: 'meta' },
            { key: 'position', label: d.position, phone: 'title' },
            { key: 'from', label: d.from, phone: 'sub' },
            { key: 'to', label: d.to, phone: 'sub' },
            { key: 'manager', label: d.manager, phone: 'meta' },
          ]}
          rows={assignments.map((a) => ({
            key: a.id,
            cells: {
              kind: <Pill tone={a.kind === 'start' ? 'gold' : 'info'}>{d.kinds[a.kind]}</Pill>,
              position: title(posById.get(a.position_id)),
              from: <span className="num">{dayText(a.starts_on)}</span>,
              to: a.ends_on ? <span className="num">{dayText(a.ends_on)}</span> : d.now,
              manager: person(a.manager_id),
            },
          }))}
        />
      </Section>
    </>
  )
}
