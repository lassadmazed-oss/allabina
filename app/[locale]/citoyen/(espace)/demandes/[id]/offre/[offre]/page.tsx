import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import EstimateDocument from '@/components/EstimateDocument'
import OfferDuration from '@/components/OfferDuration'
import PrintButton from '@/components/PrintButton'
import { ClientOfferPill } from '@/components/status'
import { Banner, Card, Field, Flash, PageHeader, btnGhost, btnGold, btnPrimary } from '@/components/ui'
import { respondClientOfferAction } from '@/lib/actions/client-offers'
import { requireCitizen } from '@/lib/auth'
import { getOfferForCitizen } from '@/lib/client-offer-queries'
import { OFFER_NOTE_MIN, OFFER_TEXT_MAX, canRespond, offerExpired } from '@/lib/client-offers'
import { convertTax } from '@/lib/calc'
import { loadVersion } from '@/lib/estimates'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { isUuid, todayIso } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getItemExcludes } from '@/lib/metre-queries'
import { getAllUnits } from '@/lib/queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).clientOffer.title }
}

/**
 * عرض الأشغال في حساب الحريف (الخطوة الخامسة: «ندرسو ونعطيوك عرض واضح … قبل التعاقد»).
 *
 * النتيجة فوق (المبلغ، الحالة)، ثمّ الديفي كاملاً كما يُطبع. «نقبل العرض» و«عندي ملاحظات»
 * كلّ واحد شاشة وحده (`?etape=accepter` · `?etape=remarques`)، وفيها ملخّص ما يقبله قبل الزرّ.
 * العرض يُقرأ بمعرّفه وبمعرّف المطلب وملفّ صاحب الجلسة معاً: عرض حريف آخر «غير موجود».
 */
export default async function MyOfferPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string; offre: string }>
  searchParams: Promise<{ ok?: string; err?: string; etape?: string }>
}) {
  const { locale: rawLocale, id, offre } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const o = t.clientOffer
  const session = await requireCitizen(locale)
  if (!isUuid(id) || !isUuid(offre)) notFound()

  const offer = await getOfferForCitizen(offre, id, session.citizenId)
  if (!offer) notFound()
  const [loaded, units] = await Promise.all([loadVersion(offer.version_id), getAllUnits()])
  if (!loaded) notFound()

  const today = todayIso()
  const page = `/${locale}/citoyen/demandes/${id}/offre/${offre}`
  const answerable = canRespond(offer, loaded.version.status, today)
  const step = answerable && (sp.etape === 'accepter' || sp.etape === 'remarques') ? sp.etape : null
  const estimateRef = ltr(`${loaded.estimate.ref} · v${loaded.version.version_no}`)
  // زوز أسوام (سيف، 28/11/2026): المبلغ المحفوظ دون أداء، وبالأداء بنسبة أداء الإصدار
  const amountTtc = convertTax(offer.amount_ht, 'HT', 'TTC', loaded.version.vat_rate)

  // ما يُقال تحت المبلغ حين لا ينتظر العرض جوابه
  const note =
    offer.status === 'accepted'
      ? { tone: 'ok' as const, text: o.acceptedNote }
      : offer.status === 'declined'
        ? { tone: 'info' as const, text: o.declinedNote }
        : offer.status === 'replaced'
          ? { tone: 'info' as const, text: o.replacedNote }
          : offer.status === 'withdrawn'
            ? { tone: 'warn' as const, text: o.withdrawnNote }
            : offerExpired(offer.valid_until, today)
              ? { tone: 'warn' as const, text: o.expired }
              : !answerable
                ? { tone: 'warn' as const, text: o.stale }
                : null

  return (
    <>
      <div className="no-print">
        <PageHeader
          title={`${o.title} ${ltr(offer.ref)}`}
          lede={offer.status === 'sent' ? o.clientLede : undefined}
        />
        <Flash ok={sp.ok} err={sp.err} t={t} />

        {/* ── النتيجة فوق ── */}
        <Card className="mb-5 border-gold-light/60">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-muted">{o.amount}</p>
              <p id="offer-amount" className="num display text-3xl font-extrabold text-gold">
                {formatMoney(offer.amount_ht, locale)}
              </p>
              {/* «أيّ رقم، تحت منه … بلسان القلم» (21/11/2026) */}
              <AmountWords amount={offer.amount_ht} locale={locale} label className="text-sm text-ink-soft" />
              <p className="mt-2 text-xs font-semibold text-muted">{o.amountTTC}</p>
              <p id="offer-amount-ttc" className="num display text-xl font-extrabold text-brand">
                {formatMoney(amountTtc, locale)}
              </p>
              <AmountWords amount={amountTtc} locale={locale} label className="text-sm text-ink-soft" />
            </div>
            <ClientOfferPill status={offer.status} t={t} client />
          </div>
          <p className="mt-2 text-xs text-muted">
            {o.estimate} <span className="num">{estimateRef}</span> · {o.sentOn} {formatDate(offer.sent_at)}
            {offer.valid_until && (
              <>
                {' · '}
                {o.validUntil} {formatDate(offer.valid_until)}
              </>
            )}
            {offer.responded_at && (
              <>
                {' · '}
                {o.answeredOn} {formatDate(offer.responded_at)}
              </>
            )}
          </p>
          {/* «مدّة الإنجاز» (29/11/2026): بالأيّام، تبدا بعد إمضاء العقد ووصول التسبقة */}
          {offer.duration_days !== null && (
            <div className="mt-3">
              <OfferDuration id="offer-duration" days={offer.duration_days} advance={offer.advance_percent} t={t} />
            </div>
          )}
          {offer.message && (
            <div className="mt-3">
              <p className="mb-1 text-xs font-semibold text-muted">{o.teamMessage}</p>
              <Banner tone="info">{offer.message}</Banner>
            </div>
          )}
          {note && (
            <div id="offer-note" className="mt-3">
              <Banner tone={note.tone}>{note.text}</Banner>
            </div>
          )}
          {offer.response_note && (
            <p className="mt-3 text-sm leading-6 text-ink-soft">
              <span className="block text-xs font-semibold text-muted">{o.remarksField}</span>
              {offer.response_note}
            </p>
          )}
          {answerable && !step && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Link id="offer-accept" href={`${page}?etape=accepter`} className={btnGold}>
                {o.accept}
              </Link>
              <Link id="offer-remarks" href={`${page}?etape=remarques`} className={btnGhost}>
                {o.remarks}
              </Link>
            </div>
          )}
        </Card>

        {/* ── شاشة القبول: ملخّص ما يقبله، ثمّ الزرّ ── */}
        {step === 'accepter' && (
          <Card title={o.acceptTitle} className="mb-5">
            <p className="mb-3 text-sm text-ink-soft">{o.acceptLede}</p>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted">{o.title}</dt>
                <dd className="num font-semibold">{ltr(offer.ref)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{o.estimate}</dt>
                <dd className="num font-semibold">{estimateRef}</dd>
              </div>
              <div className="col-span-2">
                <dd className="font-semibold">{loaded.estimate.title}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{o.amount}</dt>
                <dd className="num font-bold text-gold">{formatMoney(offer.amount_ht, locale)}</dd>
                <dd>
                  <AmountWords amount={offer.amount_ht} locale={locale} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{o.amountTTC}</dt>
                <dd className="num font-bold text-brand">{formatMoney(amountTtc, locale)}</dd>
                <dd>
                  <AmountWords amount={amountTtc} locale={locale} />
                </dd>
              </div>
              {offer.valid_until && (
                <div>
                  <dt className="text-xs text-muted">{o.validUntil}</dt>
                  <dd className="font-semibold">{formatDate(offer.valid_until)}</dd>
                </div>
              )}
              {offer.duration_days !== null && (
                <div className="col-span-2">
                  <OfferDuration id="offer-accept-duration" days={offer.duration_days} advance={offer.advance_percent} t={t} />
                </div>
              )}
            </dl>
            <p className="mt-4 text-sm leading-7 text-ink">{o.acceptAfter}</p>
            <p className="mt-1 text-xs leading-6 text-muted">{t.estimates.documentNote}</p>
            <form action={respondClientOfferAction} className="mt-4 flex flex-wrap gap-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="offer_id" value={offer.id} />
              <input type="hidden" name="request_id" value={id} />
              <input type="hidden" name="decision" value="accept" />
              <button id="offer-accept-confirm" type="submit" className={btnGold}>
                {o.acceptConfirm}
              </button>
              <Link href={page} className={btnGhost}>
                {o.cancel}
              </Link>
            </form>
          </Card>
        )}

        {/* ── شاشة الملاحظات ── */}
        {step === 'remarques' && (
          <Card title={o.remarksTitle} className="mb-5">
            <p className="mb-3 text-sm leading-7 text-ink-soft">{o.remarksLede}</p>
            <form action={respondClientOfferAction} className="grid gap-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="offer_id" value={offer.id} />
              <input type="hidden" name="request_id" value={id} />
              <input type="hidden" name="decision" value="decline" />
              <Field label={o.remarksField}>
                <textarea id="offer-note-field" name="note" rows={4} required minLength={OFFER_NOTE_MIN} maxLength={OFFER_TEXT_MAX} className="ui-input" />
              </Field>
              <div className="flex flex-wrap gap-2">
                <button id="offer-remarks-send" type="submit" className={btnPrimary}>
                  {o.remarksSend}
                </button>
                <Link href={page} className={btnGhost}>
                  {o.cancel}
                </Link>
              </div>
            </form>
          </Card>
        )}
      </div>

      {/* ── العرض كاملاً، كما يُطبع ── */}
      {!step && (
        <>
          <div className="no-print mb-3">
            <PrintButton label={o.print} className={btnGhost} />
          </div>
          <EstimateDocument loaded={loaded} units={units} locale={locale} t={t} audience="client" excludes={await getItemExcludes(loaded.items.map((i) => i.work_item_id), locale)} />
        </>
      )}
    </>
  )
}
