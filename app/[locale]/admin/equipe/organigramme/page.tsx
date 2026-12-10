import Link from 'next/link'
import { Btn, Empty, PageHead } from '@/components/admin/kit'
import { requireStaff } from '@/lib/auth'
import { dayText, isIsoDay, onDay, orgTree, treeSize, type OrgNode } from '@/lib/fariq'
import { getStaffBoard } from '@/lib/fariq-queries'
import { ltr } from '@/lib/format'
import { toLocale } from '@/lib/i18n'
import { fariqDict } from '@/lib/i18n/fariq'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: fariqDict(toLocale((await params).locale)).orgTitle }
}

type Item = { staffId: string; managerId: string | null; name: string; position: string; department: string | null; since: string }

/**
 * «الهيكل» نهار معيّن — من تاريخ التعيينات (كرّاس «فريق اللّبنة»: «ويعرض الهيكل حسب التاريخ»). كلّ واحد تحت مسؤولو
 * النهار هذاك؛ اللي مسؤولو موش في الخدمة النهار هذاك يطلع في الأعلى.
 */
export default async function StaffOrgPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ day?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const d = fariqDict(locale)
  await requireStaff(locale, 'staff.read')
  const today = tunisToday()
  const day = sp.day && isIsoDay(sp.day) ? sp.day : today
  const { files, assignments, positions, departments } = await getStaffBoard()

  const list = `/${locale}/admin/equipe`
  const path = `${list}/organigramme`
  const posById = new Map(positions.map((p) => [p.id, p]))
  const deptById = new Map(departments.map((x) => [x.id, x]))
  const items: Item[] = onDay(files, assignments, day).map(({ file, assignment }) => {
    const p = posById.get(assignment.position_id)
    const x = assignment.department_id ? deptById.get(assignment.department_id) : undefined
    return {
      staffId: file.id,
      managerId: assignment.manager_id,
      name: file.full_name,
      position: p ? (locale === 'fr' && p.title_fr) || p.title_ar : '—',
      department: x ? (locale === 'fr' && x.name_fr) || x.name_ar : null,
      since: assignment.starts_on,
    }
  })
  const tree = orgTree(items)

  const node = (n: OrgNode<Item>) => (
    <li key={n.item.staffId}>
      <div className="flex flex-wrap items-baseline gap-x-2 rounded-lg border border-line bg-surface px-3 py-2">
        <Link href={`${list}/${n.item.staffId}`} className="font-semibold text-brand underline-offset-4 hover:underline">
          <bdi>{n.item.name}</bdi>
        </Link>
        <span className="text-sm text-ink">{n.item.position}</span>
        {n.item.department ? <span className="text-xs text-muted">{n.item.department}</span> : null}
        <span className="ms-auto text-xs text-muted">
          {d.from} <span className="num">{dayText(n.item.since)}</span>
        </span>
      </div>
      {n.children.length > 0 ? <ul className="ms-4 mt-1.5 grid gap-1.5 border-s-2 border-line ps-3">{n.children.map(node)}</ul> : null}
    </li>
  )

  return (
    <>
      <PageHead back={{ href: list, label: d.back }} title={d.orgTitle} sub={d.orgSub.replace('{day}', dayText(day))}>
        <form method="get" action={path} className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-xs font-medium text-muted">
            {d.day}
            <input name="day" type="date" defaultValue={day} className="ui-input num" />
          </label>
          <Btn type="submit" kind="line" size="sm">
            {d.show}
          </Btn>
          {day !== today ? (
            <Btn href={path} kind="quiet" size="sm">
              {d.today}
            </Btn>
          ) : null}
        </form>
      </PageHead>

      {tree.length === 0 ? (
        <Empty ai="roadmap" title={d.orgEmpty} />
      ) : (
        <section id="org-tree" aria-label={d.orgTitle}>
          <p className="mb-2 text-sm text-muted">
            <span className="num">{ltr(String(treeSize(tree)))}</span> {d.inService}
          </p>
          <ul className="grid gap-1.5">{tree.map(node)}</ul>
        </section>
      )}
    </>
  )
}
