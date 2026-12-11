import Link from 'next/link'
import { notFound } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import { CardFront } from '@/components/carte/CardFace'
import { Card, Pill, btnGhost, btnPrimary } from '@/components/ui'
import { Field, FormActions, FormGrid, Input, Notice, PageHead, Submit, Textarea } from '@/components/admin/kit'
import { activateCardAction, cancelCardAction, renewCardAction, setCardRequestStatusAction } from '@/lib/actions/carte'
import { requireStaff } from '@/lib/auth'
import {
  CARD_BACKDATE_DAYS,
  CARD_NAME_MAX,
  CARD_PRICE_TTC,
  CARD_REASON_MAX,
  CARD_STATE_TONE,
  CARD_STATUSES,
  CARD_TONE,
  CARD_USE_TONE,
  cardDiscountLabel,
  cardRenewable,
  cardState,
  cardVerifyUrl,
  isCardStatus,
  renewalPeriod,
  renewOpensOn,
  savedTotal,
} from '@/lib/carte'
import { activeCardOf, cardById, cardOfRequest, paymentsOfCard, usesOfCard } from '@/lib/carte-queries'
import { displayPhone } from '@/lib/citizens'
import { currencyLabel, fillText, formatDate, formatMoney, formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: carteText(toLocale((await params).locale)).admin.title }
}

/**
 * طلب «بطاقة اللّبنة» واحد (القطعة الأولى، 11/12/2026): شكون، رقمو، حسابو، ووقتاش. الحالة: «كلّمناه» · «سكّر الطلب»
 * · «رجّعو جديد» — الجواب فوق. ما يتمحى.
 * القطعة الثانية (نفس النهار): «قبضنا 50 د كاش — فعّل البطاقة» (الاسم اللي يتطبع ونهار الخلاص)، ثمّ البطاقة نفسها:
 * الرسمة برمز QR، الرقم، الحالة، «اطبع البطاقة» و«اطبع الوصل»، و«ألغي البطاقة» بسبب. بعد التفعيل، أزرار الحالة تتخبّى.
 * التجديد (نفس النهار، «باهي ابدا بتجديد البطاقة»): طلب تجديد (card_id) يوري البطاقة اللي يجدّدها. من 30 يوم قبل ما
 * توفى (وبعد)، «قبضنا 50 د كاش — جدّد البطاقة» (#card-renew)؛ والخلاصات الكلّ بالوصل متاع كلّ واحد (#card-payments).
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
    .select('id, full_name, phone, citizen_id, status, handled_at, created_at, card_id, handler:users!card_requests_handled_by_fkey(full_name)')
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
    card_id: string | null
    handler: { full_name: string } | null
  }
  const status = isCardStatus(r.status) ? r.status : 'new'
  const next = CARD_STATUSES.filter((s) => s !== status)
  const k = carteText(locale).admin
  const today = tunisToday()
  // طلب تجديد: البطاقة اللي يجدّدها؛ وإلّا البطاقة اللي تفعّلت من الطلب هذا
  const renewalRequest = Boolean(r.card_id)
  const [card, other] = await Promise.all([r.card_id ? cardById(r.card_id) : cardOfRequest(r.id), r.citizen_id ? activeCardOf(r.citizen_id, today) : Promise.resolve(null)])
  const [{ data: receiver }, uses, payments] = await Promise.all([
    card?.received_by ? sb().from('users').select('full_name').eq('id', card.received_by).maybeSingle() : Promise.resolve({ data: null }),
    card ? usesOfCard(card.id) : Promise.resolve([]),
    card ? paymentsOfCard(card.id) : Promise.resolve([]),
  ])
  const rn = carteText(locale).renew
  const pay = carteText(locale).pay
  const u = carteText(locale).uses
  const saved = savedTotal(uses)
  const state = card ? cardState(card, today) : null
  const oldest = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)) - CARD_BACKDATE_DAYS)).toISOString().slice(0, 10)
  const base = `/${locale}/admin/cartes/${r.id}`
  // الطباعة، الوصل والإلغاء: من صفحة البطاقة (طلبها الأوّل)، حتّى من طلب التجديد
  const cardBase = card?.request_id ? `/${locale}/admin/cartes/${card.request_id}` : base
  const renewable = card ? cardRenewable(card, today) : false
  const preview = card && renewable ? renewalPeriod(card.valid_until, today) : null
  const label = {
    new: c.reopen,
    called: c.markCalled,
    closed: c.markClosed,
  } as const

  return (
    <>
      <PageHead kicker={renewalRequest ? `${c.title} · ${rn.request}` : c.title} title={r.full_name} />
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

          {(!card || renewalRequest) && (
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
          )}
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
            {(renewalRequest ? rn.how : c.how).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
          <Link href={`/${locale}/carte-labina`} className={`${btnGhost} mt-3`}>
            {carteText(locale).name}
          </Link>
        </Card>
      </div>

      {card && state ? (
        <section id="card-issued" className="mt-3 scroll-mt-24">
          <Card title={k.card.title}>
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
              <CardFront locale={locale} name={card.holder_name} number={card.number} validUntil={formatDate(card.valid_until)} qr={cardVerifyUrl(card.locale, card.token)} dim={state !== 'active'} />
              <div className="grid gap-3">
                <dl id="card-facts" className="grid gap-2 text-sm">
                  <div className="flex flex-wrap justify-between gap-3">
                    <dt className="text-muted">{k.card.number}</dt>
                    <dd className="num font-bold">{ltr(card.number)}</dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-3">
                    <dt className="text-muted">{k.card.state}</dt>
                    <dd>
                      <Pill tone={CARD_STATE_TONE[state]}>{k.card.states[state]}</Pill>
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-3">
                    <dt className="text-muted">{k.card.holder}</dt>
                    <dd className="font-semibold">{card.holder_name}</dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-3">
                    <dt className="text-muted">{k.card.paidOn}</dt>
                    <dd>{formatDate(card.paid_on)}</dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-3">
                    <dt className="text-muted">{k.card.validUntil}</dt>
                    <dd className="font-semibold">{formatDate(card.valid_until)}</dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-3">
                    <dt className="text-muted">{k.card.amount}</dt>
                    <dd className="text-end">
                      <span className="num font-semibold">{formatMoney(card.price_ttc, locale)}</span> · {k.card.cash}
                      <AmountWords amount={card.price_ttc} locale={locale} className="text-xs" />
                    </dd>
                  </div>
                  {receiver?.full_name ? (
                    <div className="flex flex-wrap justify-between gap-3">
                      <dt className="text-muted">{k.card.receivedBy}</dt>
                      <dd>{receiver.full_name as string}</dd>
                    </div>
                  ) : null}
                  {state !== 'cancelled' && !renewable ? (
                    <div id="card-renew-later" className="flex flex-wrap justify-between gap-3">
                      <dt className="text-muted">{rn.title}</dt>
                      <dd className="text-muted">{fillText(rn.notYet, { date: formatDate(renewOpensOn(card.valid_until)) })}</dd>
                    </div>
                  ) : null}
                </dl>
                {renewalRequest && cardBase !== base ? (
                  <p>
                    <Link id="card-page-link" href={`${cardBase}#card-issued`} className="text-sm text-brand underline-offset-4 hover:underline">
                      {rn.cardPage} {ltr(card.number)}
                    </Link>
                  </p>
                ) : null}
                {state === 'cancelled' ? (
                  <p id="card-cancelled" className="text-sm text-bad">
                    {fillText(k.card.cancelled, { date: formatDate(card.cancelled_at), reason: card.cancel_reason ?? '' })}
                  </p>
                ) : (
                  <p className="flex flex-wrap gap-2">
                    <Link id="card-print" href={`${cardBase}/imprimer`} className={btnPrimary}>
                      {k.card.printCard}
                    </Link>
                    <Link id="card-receipt" href={`${cardBase}/recu`} className={btnGhost}>
                      {k.card.printReceipt}
                    </Link>
                  </p>
                )}
                {state === 'cancelled' ? (
                  <p>
                    <Link href={`${cardBase}/recu`} className={btnGhost}>
                      {k.card.printReceipt}
                    </Link>
                  </p>
                ) : (
                  <details id="card-cancel" className="rounded-xl border border-line p-3">
                    <summary className="cursor-pointer text-sm font-semibold text-bad">{k.card.cancelTitle}</summary>
                    <p className="mt-2 text-xs leading-6 text-muted">{k.card.cancelHint}</p>
                    <form action={cancelCardAction} className="mt-2">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={card.request_id ?? r.id} />
                      <input type="hidden" name="card" value={card.id} />
                      <Field label={k.card.reason} htmlFor="card-reason">
                        <Textarea id="card-reason" name="reason" required minLength={3} maxLength={CARD_REASON_MAX} rows={2} />
                      </Field>
                      <FormActions>
                        <Submit kind="danger" pending={t.v4admin.kit.saving}>
                          {k.card.cancel}
                        </Submit>
                      </FormActions>
                    </form>
                  </details>
                )}
              </div>
            </div>
          </Card>
        </section>
      ) : (
        <section id="card-activate" className="mt-3">
          <Card title={k.act.title}>
            {!r.citizen_id ? (
              <p className="text-sm text-muted">{k.act.noAccount}</p>
            ) : other ? (
              <p className="text-sm">
                {fillText(k.act.hasActive, { number: ltr(other.number), date: formatDate(other.valid_until) })}{' '}
                {other.request_id ? (
                  <Link href={`/${locale}/admin/cartes/${other.request_id}#card-issued`} className="text-brand underline-offset-4 hover:underline">
                    {k.card.title}
                  </Link>
                ) : null}
              </p>
            ) : (
              <form action={activateCardAction}>
                <p className="mb-3 text-sm leading-7 text-muted">{k.act.lead}</p>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={r.id} />
                <FormGrid>
                  <Field label={k.act.name} hint={k.act.nameHint} htmlFor="card-holder">
                    <Input id="card-holder" name="holder_name" required minLength={2} maxLength={CARD_NAME_MAX} defaultValue={r.full_name.slice(0, CARD_NAME_MAX)} />
                  </Field>
                  <Field label={k.act.paidOn} hint={k.act.paidOnHint} htmlFor="card-paid-on">
                    <Input id="card-paid-on" name="paid_on" type="date" required defaultValue={today} min={oldest} max={today} dir="ltr" />
                  </Field>
                </FormGrid>
                <FormActions>
                  <Submit kind="gold" pending={t.v4admin.kit.saving}>
                    {fillText(k.act.submit, { amount: formatMoney(CARD_PRICE_TTC, locale) })}
                  </Submit>
                </FormActions>
              </form>
            )}
          </Card>
        </section>
      )}

      {card && (renewable || payments.length > 0) && (
        <div className={`mt-3 grid gap-3 ${renewable && state !== 'cancelled' && payments.length > 0 ? 'lg:grid-cols-2' : ''}`}>
          {renewable && state !== 'cancelled' ? (
            <section id="card-renew" className="scroll-mt-24">
              <Card title={rn.title}>
                <form action={renewCardAction}>
                  <p className="mb-3 text-sm leading-7 text-muted">
                    {fillText(rn.lead, { amount: formatMoney(CARD_PRICE_TTC, locale) })}
                    <AmountWords amount={CARD_PRICE_TTC} locale={locale} className="text-xs" />
                  </p>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="card" value={card.id} />
                  <Field label={rn.paidOn} hint={rn.paidOnHint} htmlFor="card-renew-paid-on">
                    <Input id="card-renew-paid-on" name="paid_on" type="date" required defaultValue={today} min={oldest} max={today} dir="ltr" />
                  </Field>
                  {preview ? (
                    <p id="card-renew-next" className="mt-2 text-sm font-semibold">
                      {fillText(rn.next, { from: formatDate(preview.from), to: formatDate(preview.until) })}
                    </p>
                  ) : null}
                  <p className="mt-1 text-xs leading-6 text-muted">{rn.rule}</p>
                  <FormActions>
                    <Submit kind="gold" pending={t.v4admin.kit.saving}>
                      {rn.submit}
                    </Submit>
                  </FormActions>
                </form>
              </Card>
            </section>
          ) : null}
          {payments.length > 0 ? (
            <section id="card-payments" className="scroll-mt-24">
              <Card title={pay.title}>
                <ul className="grid gap-2">
                  {payments.map((x) => (
                    <li key={x.id} className="grid items-center gap-2 rounded-xl border border-line p-3 text-sm sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]">
                      <span className="grid gap-0.5">
                        <span>
                          <Pill tone={x.kind === 'renewal' ? 'gold' : 'gray'}>{x.kind === 'renewal' ? pay.renewal : pay.first}</Pill>{' '}
                          <small className="text-muted">{fillText(pay.paidOn, { date: formatDate(x.paid_on) })}</small>
                        </span>
                        <span className="font-semibold whitespace-nowrap">{fillText(pay.period, { from: formatDate(x.valid_from), to: formatDate(x.valid_until) })}</span>
                      </span>
                      <span>
                        <span className="num font-semibold">{formatMoney(x.price_ttc, locale)}</span>
                        <AmountWords amount={x.price_ttc} locale={locale} className="text-xs" />
                      </span>
                      <Link href={`${cardBase}/recu?p=${x.id}`} className={btnGhost}>
                        {pay.receipt}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ) : null}
        </div>
      )}

      {card && (
        <section id="card-uses" className="mt-3 scroll-mt-24">
          <Card title={u.title}>
            {saved > 0 && (
              <p className="mb-3 text-sm" id="card-uses-total">
                {u.total}: <b className="num">{formatMoney(saved, locale)}</b>
                <AmountWords amount={saved} locale={locale} className="text-xs" />
              </p>
            )}
            {uses.length === 0 ? (
              <p className="text-sm text-muted">{u.none}</p>
            ) : (
              <ul className="grid gap-2">
                {uses.map((x) => (
                  <li key={x.id} className="grid items-center gap-3 rounded-xl border border-line p-3 text-sm sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                    <span className="grid">
                      {x.supplier_id ? (
                        <Link href={`/${locale}/admin/fournisseurs/${x.supplier_id}`} dir="auto" className="font-semibold text-brand underline-offset-4 hover:underline">
                          {x.supplier_name}
                        </Link>
                      ) : (
                        <b dir="auto">{x.supplier_name}</b>
                      )}
                      <small className="text-muted">{formatDate(x.created_at)}</small>
                    </span>
                    <span>
                      <span className="num font-semibold">{formatMoney(x.amount, locale)}</span>
                      <AmountWords amount={x.amount} locale={locale} className="text-xs" />
                    </span>
                    <span>
                      <span className="num">
                        {cardDiscountLabel(x.discount_percent)} · {formatMoney(x.saving, locale)}
                      </span>
                      <AmountWords amount={x.saving} locale={locale} className="text-xs" />
                    </span>
                    <Pill tone={CARD_USE_TONE[x.status]}>{u.statuses[x.status]}</Pill>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      )}
    </>
  )
}
