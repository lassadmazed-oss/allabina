import Link from 'next/link'
import { HousingStatusPill } from '@/components/status'
import { Chips, Empty, Notice, PageHead, Table, withParam, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import SearchChip from '@/components/admin/SearchChip'
import { searchIds, searchedIds } from '@/lib/admin-search-queries'
import { requireStaff } from '@/lib/auth'
import { REQUEST_STATUSES } from '@/lib/citizens'
import { formatDate, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { adminSearchText } from '@/lib/i18n/v4/admin-search'
import { sb } from '@/lib/supabase'
import { workLabel } from '@/lib/work-kinds'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).requests.title }
}

type Row = {
  id: string
  ref: string
  housing_type: string
  status: string
  created_at: string
  citizens: { id: string; full_name: string; ref: string } | null
  governorates: { name_ar: string; name_fr: string } | null
  assignee: { full_name: string } | null
}

/** مطالب السكن (§9) — دراستها والقرار فيها */
export default async function HousingRequestsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ status?: string; q?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'citizens.read')
  const base = `/${locale}/admin`
  const status = sp.status && (REQUEST_STATUSES as readonly string[]).includes(sp.status) ? sp.status : ''

  let query = sb()
    .from('housing_requests')
    .select('id, ref, housing_type, work_kind, linear_meters, space_kind, status, created_at, citizens(id, full_name, ref), governorates(name_ar, name_fr), assignee:users!housing_requests_assigned_to_fkey(full_name)')
    // السلّة (29/11/2026): المطلب المحذوف ما يبانش هنا
    .is('deleted_at', null)
  if (status) query = query.eq('status', status)
  // «بحث: …» (manager 10/12/2026): what the admin search box finds for requests — code, client's name or phone, city
  const found = await searchIds(session, locale, 'request', sp.q)
  if (found) query = query.in('id', searchedIds(found))

  const { data } = await query.order('created_at', { ascending: false }).limit(300)
  const rows = (data ?? []) as unknown as Row[]

  const path = `${base}/demandes`
  const cols: Col[] = [
    { key: 'ref', label: t.requests.ref, width: '8rem', num: true, phone: 'title' },
    { key: 'citizen', label: t.requests.citizen, phone: 'sub' },
    { key: 'work', label: t.requests.housingType, phone: 'meta' },
    { key: 'place', label: t.requests.governorate, phone: 'meta' },
    { key: 'who', label: t.requests.assignedTo, phone: 'hide' },
    { key: 'status', label: t.common.status, phone: 'meta' },
    { key: 'date', label: t.common.date, num: true, phone: 'hide' },
  ]

  return (
    <>
      {/* compact (owner 08/12/2026): no lede; the statuses as one row of chips; the list scrolls in its own box */}
      <PageHead
        title={t.requests.title}
        action={
          // «احجز استشارة» (05/12/2026): طلبات الاستشارة من نتيجة الحاسبة، لنفس اللي يتبعو المطالب
          session.permissions.has('citizens.requests') ? (
            <span className="flex flex-wrap gap-2">
              <Link id="requests-consultations" href={`${base}/consultations`} className="ak-btn ak-btn--line ak-btn--sm">
                {t.consultAdmin.link}
              </Link>
              {/* «بطاقة اللّبنة» (11/12/2026): الحرفاء اللي طلبو البطاقة، لنفس اللي يتبعو المطالب */}
              <Link id="requests-cards" href={`${base}/cartes`} className="ak-btn ak-btn--line ak-btn--sm">
                {carteText(locale).admin.link}
              </Link>
            </span>
          ) : undefined
        }
      >
        <div className={found ? 'ak-qline' : undefined}>
          {found && <SearchChip text={found.text} clear={withParam(path, sp, 'q', '')} w={adminSearchText(locale)} />}
          <Chips
            label={t.common.status}
            items={[
              { href: withParam(path, sp, 'status', ''), label: t.requests.anyStatus, on: !status },
              ...REQUEST_STATUSES.map((s) => ({ href: withParam(path, sp, 'status', s), label: t.requests.status[s], on: status === s })),
            ]}
          />
        </div>
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {rows.length === 0 ? (
        <Empty ai="addressbook" title={t.requests.empty} />
      ) : (
        <Fit className="ak-fit--card ak-fit--duo" label={t.requests.title}>
          <Table
            dense
            caption={t.requests.title}
            cols={cols}
            rows={rows.map((r) => ({
              key: r.id,
              href: `${base}/demandes/${r.id}`,
              cells: {
                ref: <span className="font-semibold">{ltr(r.ref)}</span>,
                citizen: r.citizens ? (
                  <Link href={`${base}/citoyens/${r.citizens.id}`} className="text-brand underline-offset-4 hover:underline">
                    {r.citizens.full_name}
                  </Link>
                ) : (
                  '—'
                ),
                work: workLabel(r, t),
                place: nameOf(locale, r.governorates),
                who: r.assignee?.full_name ?? '—',
                status: <HousingStatusPill status={r.status} t={t} />,
                date: <span className="text-xs">{formatDate(r.created_at)}</span>,
              },
            }))}
          />
        </Fit>
      )}
    </>
  )
}
