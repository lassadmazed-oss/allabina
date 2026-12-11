import Link from 'next/link'
import { notFound } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import { Card, Pill, btnGhost, btnPrimary } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import { setCardRequestStatusAction } from '@/lib/actions/carte'
import { requireStaff } from '@/lib/auth'
import { CARD_PRICE_TTC, CARD_STATUSES, CARD_TONE, isCardStatus } from '@/lib/carte'
import { displayPhone } from '@/lib/citizens'
import { currencyLabel, formatDate, formatNumber } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: carteText(toLocale((await params).locale)).admin.title }
}

/**
 * طلب «بطاقة اللّبنة» واحد (القطعة الأولى، 11/12/2026): شكون، رقمو، حسابو، ووقتاش. الحالة: «كلّمناه» · «سكّر الطلب»
 * · «رجّعو جديد» — الجواب فوق. ما يتمحى. التفعيل (رقم البطاقة، الـQR، الطباعة) في القطعة الثانية.
 */
export default async function CardRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: raw, id } = await params
  const locale = toLocale(raw)
  const sp = await searchParams
  const t = getDict(locale)
  const c = carteText(locale).admin
  await requireStaff(locale, 'citizens.requests')
  if (!isUuid(id)) notFound()

  const { data: row } = await sb()
    .from('card_requests')
    .select('id, full_name, phone, citizen_id, status, handled_at, created_at, handler:users!card_requests_handled_by_fkey(full_name)')
    .eq('id', id)
    .maybeSingle()
  if (!row) notFound()
  const r = row as unknown as {
    id: string
    full_name: string
    phone: string
    citizen_id: string | null
    status: string
    handled_at: string | null
    created_at: string
    handler: { full_name: string } | null
  }
  const status = isCardStatus(r.status) ? r.status : 'new'
  const next = CARD_STATUSES.filter((s) => s !== status)
  const label = {
    new: c.reopen,
    called: c.markCalled,
    closed: c.markClosed,
  } as const

  return (
    <>
      <PageHead kicker={c.title} title={r.full_name} />
      <Notice ok={sp.ok} err={sp.err} t={t} />

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <dl id="card-request" className="grid gap-2 text-sm">
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted">{c.status}</dt>
              <dd>
                <Pill tone={CARD_TONE[status]}>{c.statuses[status]}</Pill>
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted">{c.phone}</dt>
              <dd>
                <a href={`tel:${r.phone}`} dir="ltr" className="num font-semibold text-brand underline-offset-4 hover:underline">
                  {displayPhone(r.phone)}
                </a>
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted">{c.when}</dt>
              <dd className="text-muted">{formatDate(r.created_at)}</dd>
            </div>
            {r.handled_at && (
              <div className="flex flex-wrap justify-between gap-3">
                <dt className="text-muted">{c.handled}</dt>
                <dd className="text-muted">
                  {formatDate(r.handled_at)}
                  {r.handler ? ` · ${r.handler.full_name}` : ''}
                </dd>
              </div>
            )}
            {r.citizen_id && (
              <div className="flex flex-wrap justify-between gap-3">
                <dt className="text-muted">{c.account}</dt>
                <dd>
                  <Link href={`/${locale}/admin/citoyens/${r.citizen_id}`} className="text-brand underline-offset-4 hover:underline">
                    {r.full_name}
                  </Link>
                </dd>
              </div>
            )}
          </dl>

          <div id="card-request-actions" className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
            {next.map((s) => (
              <form key={s} action={setCardRequestStatusAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="status" value={s} />
                <button type="submit" className={s === 'called' || (status === 'called' && s === 'closed') ? btnPrimary : btnGhost}>
                  {label[s]}
                </button>
              </form>
            ))}
          </div>
        </Card>

        <Card title={c.howTitle}>
          <p className="display text-lg font-extrabold text-brand-deep">
            <span className="num">
              {formatNumber(CARD_PRICE_TTC)} {currencyLabel(locale)}
            </span>{' '}
            <span className="text-sm font-semibold">{carteText(locale).pub.ttc}</span>
            <AmountWords amount={CARD_PRICE_TTC} locale={locale} className="text-xs font-normal" />
          </p>
          <ol id="card-request-how" className="mt-2 grid list-decimal gap-1 ps-5 text-sm leading-7">
            {c.how.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
          <Link href={`/${locale}/carte-labina`} className={`${btnGhost} mt-3`}>
            {carteText(locale).name}
          </Link>
        </Card>
      </div>
    </>
  )
}
