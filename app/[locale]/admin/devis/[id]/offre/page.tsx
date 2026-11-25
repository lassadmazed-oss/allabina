import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ClientOfferPill } from '@/components/status'
import { Banner, Card, Field, Flash, PageHeader, btnGhost, btnGold } from '@/components/ui'
import { sendClientOfferAction } from '@/lib/actions/client-offers'
import { requireStaff } from '@/lib/auth'
import { versionTotals } from '@/lib/calc'
import { getOffersByRequest } from '@/lib/client-offer-queries'
import { OFFER_TEXT_MAX } from '@/lib/client-offers'
import { displayPhone } from '@/lib/citizens'
import { loadVersion } from '@/lib/estimates'
import { formatMoney, formatNumber, ltr } from '@/lib/format'
import { isUuid, todayIso } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).clientOffer.sendTitle }
}

/**
 * «ابعث العرض للحريف» — شاشة الملخّص قبل الإرسال («قبل ما تبعث حاجة، ملخّص بكلّ التفاصيل»):
 * من هو الحريف، أيّ مطلب، أيّ ديفي، المجموع، وماذا سيرى. لا شيء يُبعث قبل الزرّ.
 */
export default async function SendOfferPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ demande?: string; err?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const o = t.clientOffer
  await requireStaff(locale, 'citizens.offer')
  if (!isUuid(id) || !sp.demande || !isUuid(sp.demande)) notFound()

  const loaded = await loadVersion(id)
  if (!loaded) notFound()
  const { version, estimate, project, items } = loaded
  const devis = `/${locale}/admin/devis/${id}`

  const { data: request } = await sb()
    .from('housing_requests')
    .select('id, ref, status, project_id, citizens(full_name, phone, user_id)')
    .eq('id', sp.demande)
    .maybeSingle()
  if (!request || request.project_id !== project.id) notFound()
  const citizen = request.citizens as unknown as { full_name: string; phone: string; user_id: string | null }
  const open = (await getOffersByRequest(request.id)).find((x) => x.status === 'sent')
  const totals = versionTotals(items, version)
  const validated = version.status === 'validated'

  return (
    <>
      <PageHeader
        title={o.sendTitle}
        lede={o.sendLede}
        action={
          <Link href={devis} className={btnGhost}>
            {o.back}
          </Link>
        }
      />
      <Flash err={sp.err} t={t} />

      {!validated && (
        <div className="mb-4">
          <Banner tone="bad">{t.err.offer_not_validated}</Banner>
        </div>
      )}
      {/* قبل ما يتبعث للحريف: أسوام سلعة «مؤقّتة» من الإنترنت مازالت في الديفي (26/11/2026) */}
      {items.some((i) => i.supply_provisional) && (
        <div id="offer-provisional" className="mb-4">
          <Banner tone="warn">
            <span className="num font-bold">{items.filter((i) => i.supply_provisional).length}</span> {t.estimates.provisionalBanner}
          </Banner>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <Card title={o.title} className="border-gold-light/60">
          {/* النتيجة فوق: المبلغ الذي سيراه الحريف */}
          <div className="mb-4 rounded-lg bg-gold-soft px-4 py-3">
            <p className="text-xs font-semibold text-muted">{o.amount}</p>
            <p id="offer-amount" className="num display text-2xl font-extrabold text-gold">
              {formatMoney(totals.ht, locale)}
              <AmountWords amount={totals.ht} locale={locale} />
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <div>
              <dt className="text-xs text-muted">{o.client}</dt>
              <dd className="font-semibold">
                {citizen.full_name} <span className="num text-xs text-faint">{ltr(displayPhone(citizen.phone))}</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{o.request}</dt>
              <dd className="num font-semibold">{ltr(request.ref)}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-muted">{o.estimate}</dt>
              <dd className="font-semibold">
                {estimate.title} <span className="num text-xs text-faint">{ltr(`${estimate.ref} · v${version.version_no}`)}</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{o.items}</dt>
              <dd className="num font-semibold">{formatNumber(items.length)}</dd>
            </div>
          </dl>

          <p className="mt-4 text-xs leading-6 text-muted">{o.whatClientSees}</p>
          <p className="mt-1">
            <Link href={`${devis}/imprimer`} className="text-sm font-semibold text-brand underline underline-offset-4">
              {o.preview}
            </Link>
          </p>

          {open && (
            <div className="mt-4">
              <Banner tone="warn">
                {o.replaces} <span className="num font-bold">{ltr(open.ref)}</span> <ClientOfferPill status={open.status} t={t} />
              </Banner>
            </div>
          )}
          {!citizen.user_id && (
            <div className="mt-4">
              <Banner tone="warn">{o.noAccount}</Banner>
            </div>
          )}
        </Card>

        <Card title={o.send}>
          <form action={sendClientOfferAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="version_id" value={id} />
            <input type="hidden" name="request_id" value={request.id} />
            <Field label={o.validUntil} optional={t.common.optional} hint={o.validUntilHint}>
              <input id="offer-valid" name="valid_until" type="date" dir="ltr" min={todayIso()} className="ui-input" />
            </Field>
            <Field label={o.message} optional={t.common.optional} hint={o.messageHint}>
              <textarea id="offer-message" name="message" rows={3} maxLength={OFFER_TEXT_MAX} className="ui-input" />
            </Field>
            <div>
              <button id="offer-send" type="submit" disabled={!validated} className={btnGold}>
                {o.send}
              </button>
            </div>
          </form>
        </Card>
      </div>
    </>
  )
}
