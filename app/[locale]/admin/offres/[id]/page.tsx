import Link from 'next/link'
import { notFound } from 'next/navigation'
import OfferForm, { type OfferValues } from '@/components/OfferForm'
import { HousingStatusPill, OfferStatusPill } from '@/components/status'
import { Card, Empty, Flash, PageHeader, btnDanger, btnGhost, btnGold } from '@/components/ui'
import { setOfferStatusAction } from '@/lib/actions/offers'
import { requireStaff } from '@/lib/auth'
import { formatDate, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getFinishingLevels } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).offers.adminTitle }
}

type Offer = OfferValues & { ref: string; status: string; photo_path: string | null; updated_at: string }

/** عرض سكني: تعديله، صورته، نشره — والمطالب التي جاءت منه */
export default async function OfferAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'citizens.read')
  const canManage = session.permissions.has('citizens.manage')
  if (!isUuid(id)) notFound()

  const [{ data }, governorates, levels, { data: requestData }] = await Promise.all([
    sb().from('housing_offers').select('*').eq('id', id).maybeSingle(),
    getGovernorates(),
    getFinishingLevels(),
    sb().from('housing_requests').select('id, ref, status, created_at, citizens(full_name)').eq('offer_id', id).order('created_at', { ascending: false }),
  ])
  if (!data) notFound()
  const offer = data as Offer
  const requests = (requestData ?? []) as unknown as { id: string; ref: string; status: string; created_at: string; citizens: { full_name: string } | null }[]

  const Move = ({ to, label, cls }: { to: string; label: string; cls: string }) => (
    <form action={setOfferStatusAction}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value={to} />
      <button type="submit" className={cls}>
        {label}
      </button>
    </form>
  )

  return (
    <>
      <PageHeader
        title={locale === 'fr' ? offer.title_fr : offer.title_ar}
        lede={ltr(offer.ref)}
        action={
          <Link href={`/${locale}/admin/offres`} className={btnGhost}>
            {t.common.back}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <OfferStatusPill status={offer.status} t={t} />
        {canManage && offer.status !== 'published' && <Move to="published" label={t.offers.publish} cls={btnGold} />}
        {canManage && offer.status === 'published' && <Move to="draft" label={t.offers.unpublish} cls={btnGhost} />}
        {canManage && offer.status === 'archived' && <Move to="draft" label={t.offers.restore} cls={btnGhost} />}
        {canManage && offer.status !== 'archived' && <Move to="archived" label={t.offers.archive} cls={btnDanger} />}
      </div>

      {offer.photo_path && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/files/offer/${offer.id}?v=${encodeURIComponent(offer.updated_at)}`}
          alt={locale === 'fr' ? offer.title_fr : offer.title_ar}
          className="mb-5 max-h-72 w-full rounded-xl border border-line object-cover"
        />
      )}

      <Card title={t.common.edit}>
        <fieldset disabled={!canManage} className="min-w-0">
          <OfferForm locale={locale} t={t} offer={offer} governorates={governorates} levels={levels} />
        </fieldset>
      </Card>

      <Card title={t.offers.requestsCount} className="mt-5">
        {requests.length === 0 ? (
          <Empty>{t.requests.empty}</Empty>
        ) : (
          <ul className="grid gap-2">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
                <span>
                  <Link href={`/${locale}/admin/demandes/${r.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                    {ltr(r.ref)}
                  </Link>
                  <span className="ms-2 text-sm text-muted">{r.citizens?.full_name}</span>
                </span>
                <span className="flex items-center gap-2">
                  <HousingStatusPill status={r.status} t={t} />
                  <span className="text-xs text-faint">{formatDate(r.created_at)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
