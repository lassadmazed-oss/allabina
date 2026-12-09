import Link from 'next/link'
import { notFound } from 'next/navigation'
import OfferForm, { type OfferValues } from '@/components/OfferForm'
import { HousingStatusPill, OfferStatusPill } from '@/components/status'
import { Empty, btnDanger, btnGhost, btnGold } from '@/components/ui'
import { Card, Notice, PageHead } from '@/components/admin/kit'
import '@/styles/v4/admin-fit.css'
import { setOfferStatusAction } from '@/lib/actions/offers'
import { requireStaff } from '@/lib/auth'
import { formatDate, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getFinishingLevels } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { fileImage } from '@/lib/file-image'
import KeepFold from '@/components/admin/kit/KeepFold'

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
  const canManage = session.permissions.has('citizens.models')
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
      {/* compact (owner 08/12/2026): the state and its buttons first, the photo small beside the requests, the edit form folded */}
      {/* the list this offer belongs to, named and one tap away (manager 09/12: the frame's line only names «الحرفاء»,
          the offers list has no menu entry); a kicker link, not a second back arrow */}
      <PageHead
        kicker={
          <Link id="offer-list" href={`/${locale}/admin/offres`} className="underline-offset-4 hover:underline">
            {t.offers.adminTitle}
          </Link>
        }
        title={locale === 'fr' ? offer.title_fr : offer.title_ar}
        sub={<span className="num">{ltr(offer.ref)}</span>}
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <OfferStatusPill status={offer.status} t={t} />
        {canManage && offer.status !== 'published' && <Move to="published" label={t.offers.publish} cls={btnGold} />}
        {canManage && offer.status === 'published' && <Move to="draft" label={t.offers.unpublish} cls={btnGhost} />}
        {canManage && offer.status === 'archived' && <Move to="draft" label={t.offers.restore} cls={btnGhost} />}
        {canManage && offer.status !== 'archived' && <Move to="archived" label={t.offers.archive} cls={btnDanger} />}
      </div>

      <div className={`grid gap-3 ${offer.photo_path ? 'md:grid-cols-[16rem_minmax(0,1fr)]' : ''}`}>
        {offer.photo_path && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            {...fileImage(`/api/files/offer/${offer.id}?v=${encodeURIComponent(offer.updated_at)}`, 'half')}
            alt={locale === 'fr' ? offer.title_fr : offer.title_ar}
            className="h-40 w-full rounded-xl border border-line object-cover"
          />
        )}
        <Card title={`${t.offers.requestsCount} (${requests.length})`}>
          {requests.length === 0 ? (
            <Empty>{t.requests.empty}</Empty>
          ) : (
            <ul className="grid gap-1.5">
              {requests.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-1.5 last:border-b-0 last:pb-0">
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
      </div>

      <div className="ak-folds mt-2.5">
        <details className="ak-fold">
          <summary>{t.common.edit}</summary>
          <div>
            <fieldset disabled={!canManage} className="min-w-0">
              <OfferForm locale={locale} t={t} offer={offer} governorates={governorates} levels={levels} />
            </fieldset>
          </div>
        </details>
      </div>
    </>
  )
}
