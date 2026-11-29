import Link from 'next/link'
import { Banner, Card, Empty, Flash, PageHeader, btnDanger, btnGhost, btnSmall } from '@/components/ui'
import { restoreCitizenAction, restoreRequestAction } from '@/lib/actions/corbeille'
import { requireStaff } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).trash.title }
}

/**
 * «المحذوفات» (29/11/2026، صاحب المشروع: «نفسخهم نعاود نرجعهم»): الحرفاء والمطالب اللي في السلّة. «رجّع» يرجّعهم كيما
 * كانو؛ «امسح نهائيًا…» يحلّ شاشة فيها كلّ اللي باش يتمسح. النتيجة متاع المسح فوق.
 */
export default async function TrashPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; ref?: string; n?: string; del?: string; kept?: string; account?: string }>
}) {
  const { locale: rawLocale } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const x = t.trash
  await requireStaff(locale, 'citizens.delete')

  const [{ data: citizenData }, { data: requestData }] = await Promise.all([
    sb()
      .from('citizens')
      .select('id, ref, full_name, phone, deleted_at, by:users!citizens_deleted_by_fkey(full_name), housing_requests(id)')
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false }),
    sb()
      .from('housing_requests')
      .select('id, ref, deleted_at, citizen:citizens!inner(id, full_name, deleted_at), by:users!housing_requests_deleted_by_fkey(full_name)')
      .not('deleted_at', 'is', null)
      .is('citizen.deleted_at', null)
      .order('deleted_at', { ascending: false }),
  ])
  const citizens = (citizenData ?? []) as unknown as {
    id: string
    ref: string
    full_name: string
    phone: string
    deleted_at: string
    by: { full_name: string } | null
    housing_requests: { id: string }[]
  }[]
  const requests = (requestData ?? []) as unknown as {
    id: string
    ref: string
    deleted_at: string
    citizen: { id: string; full_name: string } | null
    by: { full_name: string } | null
  }[]
  const hidden = (name: string, value: string) => (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name={name} value={value} />
    </>
  )

  return (
    <>
      <PageHeader title={x.title} lede={x.lede} />
      {/* نتيجة «امسح نهائيًا» فوق */}
      {sp.ok === 'purged' ? (
        <div id="trash-purged" className="mb-4">
          <Banner tone="ok">
            <span className="block font-semibold">
              {x.purgedTitle} <span className="num">{ltr(sp.ref ?? '')}</span> · <span className="num">{formatNumber(Number(sp.n ?? 0))}</span> {x.purgedRequests}
            </span>
            {sp.del && (
              <span className="block text-sm">
                {x.purgedProjects} <span className="num">{ltr(sp.del)}</span>
              </span>
            )}
            {sp.kept && (
              <span className="block text-sm">
                {x.keptProjects} <span className="num">{ltr(sp.kept)}</span>
              </span>
            )}
            {sp.account === 'kept' && <span className="block text-sm">{x.accountKept}</span>}
          </Banner>
        </div>
      ) : (
        <Flash ok={sp.ok} err={sp.err} t={t} />
      )}

      <div className="grid gap-5">
        <Card title={x.clients}>
          {citizens.length === 0 ? (
            <Empty>{x.none}</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {citizens.map((c) => (
                <li key={c.id} id={`trash-c-${c.ref}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <Link href={`/${locale}/admin/citoyens/${c.id}`} className="font-bold text-ink hover:underline">
                      {c.full_name}
                    </Link>{' '}
                    <span className="num text-xs text-muted">{ltr(`${c.ref} · ${displayPhone(c.phone)}`)}</span>
                    <span className="block text-xs text-muted">
                      {x.since} <span className="num">{formatDate(c.deleted_at)}</span>
                      {c.by ? ` · ${x.by} ${c.by.full_name}` : ''} · {x.requestsCount} <span className="num">{formatNumber(c.housing_requests.length)}</span>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <form action={restoreCitizenAction}>
                      {hidden('citizen_id', c.id)}
                      <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                        {x.restore}
                      </button>
                    </form>
                    <Link href={`/${locale}/admin/corbeille/${c.id}`} className={`${btnDanger} ${btnSmall}`}>
                      {x.purge}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={x.requests}>
          {requests.length === 0 ? (
            <Empty>{x.none}</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {requests.map((r) => (
                <li key={r.id} id={`trash-r-${r.ref}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <Link href={`/${locale}/admin/demandes/${r.id}`} className="num font-bold text-ink hover:underline">
                      {ltr(r.ref)}
                    </Link>{' '}
                    <span className="text-sm">{r.citizen?.full_name ?? ''}</span>
                    <span className="block text-xs text-muted">
                      {x.since} <span className="num">{formatDate(r.deleted_at)}</span>
                      {r.by ? ` · ${x.by} ${r.by.full_name}` : ''}
                    </span>
                  </div>
                  <form action={restoreRequestAction}>
                    {hidden('request_id', r.id)}
                    <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                      {x.restore}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
