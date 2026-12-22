import AmountWords from '@/components/AmountWords'
import FaciliteRecap from '@/components/FaciliteRecap'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ClientOfferPill } from '@/components/status'
import { Banner, Card, Field, btnGold } from '@/components/ui'
import { Notice, PageHead, btn } from '@/components/admin/kit'
import { sendClientOfferAction } from '@/lib/actions/client-offers'
import { requireStaff } from '@/lib/auth'
import { versionTotals } from '@/lib/calc'
import { getOffersByRequest, getOffersByVersion } from '@/lib/client-offer-queries'
import { OFFER_DURATION_MAX, OFFER_TEXT_MAX } from '@/lib/client-offers'
import { displayPhone } from '@/lib/citizens'
import { loadVersion } from '@/lib/estimates'
import { faciliteQuote } from '@/lib/facilite-quote'
import { chosenFacilite } from '@/lib/facilite-request'
import { formatMoney, formatNumber, ltr } from '@/lib/format'
import { isUuid, todayIso } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { unconfirmedCount } from '@/lib/price-status'
import { sb } from '@/lib/supabase'
import { started } from '@/lib/early-read'

/**
 * the quote page's rule (devis/[id] «offerTargets»): the project's requests still open, with no offer of this version out.
 * Speed (11/12/2026): the project's requests are read through the version (version → its estimate → its project → the
 * project's requests), so this no longer waits for loadVersion: same rows as `housing_requests where project_id =
 * <the version's project>`, one wave instead of two.
 */
async function onlyOpenRequest(versionId: string): Promise<string | null> {
  const [{ data: version }, offers] = await Promise.all([
    sb().from('estimate_versions').select('cost_estimates(projects(housing_requests(id, status)))').eq('id', versionId).maybeSingle(),
    getOffersByVersion(versionId),
  ])
  type Embed = { cost_estimates: { projects: { housing_requests: { id: string; status: string }[] } | null } | null } | null
  const data = (version as unknown as Embed)?.cost_estimates?.projects?.housing_requests ?? []
  const live = new Set(offers.filter((o) => o.status === 'sent' || o.status === 'accepted').map((o) => o.request_id))
  const open = data.filter((r) => r.status !== 'refused' && r.status !== 'completed' && !live.has(r.id))
  return open.length === 1 ? open[0].id : null
}

/** the request and its client: read by id; the page checks it belongs to the version's project */
async function readRequest(requestId: string) {
  const { data } = await sb()
    .from('housing_requests')
    .select('id, ref, status, project_id, citizen_id, citizens(full_name, phone, email, user_id)')
    .eq('id', requestId)
    .maybeSingle()
  return data
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).clientOffer.sendTitle }
}

/**
 * «ابعث العرض للحريف» — شاشة الملخّص قبل الإرسال («قبل ما تبعث حاجة، ملخّص بكلّ التفاصيل»):
 * من هو الحريف، أيّ مطلب، أيّ ديفي، المجموع، وماذا سيرى. لا شيء يُبعث قبل الزرّ.
 * Compact (owner 08/12, admin part A): no lede, the amounts and the summary tight, the send form beside it on a wide screen.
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
  // Speed (11/12/2026): every read that needs no session starts with it, and the request + its offers start as soon as the
  // request id is known (from the link, or from the rule above) instead of after the version. Same gates in the same order
  // (session → ids → version → request id → request of this project); a read started before a gate only shows after it.
  const valid = isUuid(id) && (sp.demande === undefined || isUuid(sp.demande))
  const loadedRead = started(valid ? loadVersion(id) : Promise.resolve(null))
  const demandeRead = started(valid ? (sp.demande !== undefined ? Promise.resolve(sp.demande) : onlyOpenRequest(id)) : Promise.resolve(null))
  const requestRead = started(demandeRead.then((d) => (d ? readRequest(d) : null)))
  const offersRead = started(demandeRead.then((d) => (d ? getOffersByRequest(d) : [])))
  await requireStaff(locale, 'citizens.offer')
  if (!valid) notFound()

  const loaded = await loadedRead
  if (!loaded) notFound()
  const { version, estimate, project, items } = loaded
  const devis = `/${locale}/admin/devis/${id}`
  // the project's next-step button («ولّد العرض وابعث للحريف») knows the project, not the request: it used to land on a
  // 404 here (end-to-end walk, 09/12). The one open request without a live offer of this version is the one, as on the
  // quote page; with none or several, the quote page's «#offre» list picks
  const demande = await demandeRead
  if (!demande) redirect(`${devis}#offre`)

  const request = await requestRead
  if (!request || request.project_id !== project.id) notFound()
  const citizen = request.citizens as unknown as { full_name: string; phone: string; email: string | null; user_id: string | null }
  const open = (await offersRead).find((x) => x.status === 'sent')
  const totals = versionTotals(items, version)
  const validated = version.status === 'validated'
  // سوم مؤقّت ولّا ناقص (26/11/2026): الإرسال ممنوع — القاعدة ترفضو زادة
  const unconfirmed = unconfirmedCount(items)
  const pricesOk = unconfirmed.provisional + unconfirmed.missing === 0
  const facilite = faciliteQuote(loaded, await chosenFacilite({ request: request.id }))

  return (
    <>
      <PageHead
        title={o.sendTitle}
        action={
          <Link href={devis} className={btn('line', 'sm')}>
            {o.back}
          </Link>
        }
      />
      <Notice err={sp.err} t={t} />

      {!validated && (
        <div className="mb-3">
          <Banner tone="bad">{t.err.offer_not_validated}</Banner>
        </div>
      )}
      {/* قبل ما يتبعث للحريف: سوم مؤقّت ولّا ناقص يمنع الإرسال (26/11/2026) */}
      {!pricesOk && (
        <div id="offer-provisional" className="mb-3">
          <Banner tone="bad">
            <span className="block font-semibold">{t.priceStatus.sendBlocked}</span>
            <span className="mt-1 block">
              {unconfirmed.provisional > 0 && (
                <span className="me-3">
                  <span className="num font-bold">{unconfirmed.provisional}</span> {t.priceStatus.provisionalCount}
                </span>
              )}
              {unconfirmed.missing > 0 && (
                <span>
                  <span className="num font-bold">{unconfirmed.missing}</span> {t.priceStatus.missingCount}
                </span>
              )}
            </span>
          </Banner>
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <Card title={o.title} className="border-gold-light/60">
          {/* النتيجة فوق: المبلغ الذي سيراه الحريف */}
          <div className="mb-3 grid grid-cols-2 gap-x-4 rounded-lg bg-gold-soft px-4 py-2">
            <div>
              <p className="text-xs font-semibold text-muted">{o.amount}</p>
              <p id="offer-amount" className="num display text-xl font-extrabold text-gold">
                {formatMoney(totals.ht, locale)}
                <AmountWords amount={totals.ht} locale={locale} />
              </p>
            </div>
            {/* زوز أسوام (سيف، 28/11/2026): المجموع بالأداء جنب المجموع دون أداء (كان تحتو؛ compact 08/12) */}
            <div>
              <p className="text-xs font-semibold text-muted">{o.amountTTC}</p>
              <p id="offer-amount-ttc" className="num display text-xl font-extrabold text-brand">
                {formatMoney(totals.ttc, locale)}
                <AmountWords amount={totals.ttc} locale={locale} />
              </p>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
            <div>
              <dt className="text-xs text-muted">{o.client}</dt>
              <dd className="font-semibold">
                {citizen.full_name} <span className="num text-xs text-faint">{ltr(displayPhone(citizen.phone))}</span>
              </dd>
            </div>
            {/* المعاملة الكلّ بالإيميل (28/11/2026): قبل ما يبعث، يشوف وين يوصل العرض */}
            {citizen.email && (
              <div className="col-span-2">
                <dt className="text-xs text-muted">{o.clientEmail}</dt>
                <dd id="offer-email" dir="ltr" className="break-all text-start font-semibold">
                  {citizen.email}
                </dd>
              </div>
            )}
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

          {/* اختار التقسيط: الحريف باش يشوف السومين في الديفي (22/12/2026) */}
          {facilite && <FaciliteRecap id="offer-facilite" plan={facilite.plan} rest={facilite.rest} locale={locale} />}

          <p className="mt-3 text-xs leading-5 text-muted">
            {o.whatClientSees}{' '}
            <Link href={`${devis}/imprimer`} className="text-sm font-semibold text-brand underline underline-offset-4">
              {o.preview}
            </Link>
          </p>

          {open && (
            <div className="mt-3">
              <Banner tone="warn">
                {o.replaces} <span className="num font-bold">{ltr(open.ref)}</span> <ClientOfferPill status={open.status} t={t} />
              </Banner>
            </div>
          )}
          {!citizen.user_id && (
            <div className="mt-3">
              <Banner tone="warn">{o.noAccount}</Banner>
            </div>
          )}
          {!citizen.email && (
            <div id="offer-no-email" className="mt-3">
              <Banner tone="warn">
                {o.noEmail}{' '}
                <Link href={`/${locale}/admin/clients/${request.citizen_id}`} className="font-semibold underline underline-offset-4">
                  {o.openClient}
                </Link>
              </Banner>
            </div>
          )}
        </Card>

        <Card title={o.send}>
          <form action={sendClientOfferAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="version_id" value={id} />
            <input type="hidden" name="request_id" value={request.id} />
            {/* «مدّة الإنجاز» بالأيّام (29/11/2026): الفريق يكتبها، والعرض ما يتبعثش بلاها */}
            <Field label={o.duration} hint={o.durationHint}>
              <div className="flex items-center gap-2">
                <input
                  id="offer-duration"
                  name="duration_days"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={OFFER_DURATION_MAX}
                  step={1}
                  required
                  dir="ltr"
                  className="ui-input max-w-32"
                />
                <span className="text-sm font-semibold text-muted">{o.days}</span>
              </div>
            </Field>
            <Field label={o.validUntil} optional={t.common.optional} hint={o.validUntilHint}>
              <input id="offer-valid" name="valid_until" type="date" dir="ltr" min={todayIso()} className="ui-input" />
            </Field>
            <Field label={o.message} optional={t.common.optional} hint={o.messageHint}>
              <textarea id="offer-message" name="message" rows={2} maxLength={OFFER_TEXT_MAX} className="ui-input" />
            </Field>
            <div>
              <button id="offer-send" type="submit" disabled={!validated || !pricesOk} className={btnGold}>
                {o.send}
              </button>
            </div>
          </form>
        </Card>
      </div>
    </>
  )
}
