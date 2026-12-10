import AmountWords from '@/components/AmountWords'
import Icon from '@/components/Icon'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { StayForm, StayToast } from '@/components/PartnerPageLive'
import { DoorHead } from '@/components/espaces/kit'
import { Card, Field, Flash, Pill, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { declineLeadAction, replyLeadAction, stayEspaceAction } from '@/lib/actions/esp-partenaire'
import { requireSupplier } from '@/lib/auth'
import { LEAD_TONE, isLeadState, replyTotal, whatsappTo } from '@/lib/esp-partenaire'
import { getMyLead, getPartnerState } from '@/lib/esp-partenaire-queries'
import { formatDate, formatMoney, formatNumber, formatQuantity, ltr, yearsWord } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ep, withEspMessages } from '@/lib/i18n/esp-partenaire'
import { fill } from '@/lib/lbina-text'
import { phoneLabel } from '@/lib/partners'
import { workLabel } from '@/lib/work-kinds'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: ep(toLocale((await params).locale)).req.contactTitle }
}

/**
 * P4 — الردّ على طلب سعر (07/12/2026): تفاصيل واضحة للقطعة المطلوبة والكمّية، وخانة سريعة للسوم والأجل.
 * «أرسل السوم» يسجّل الردّ في المنصّة («بعثت السوم») والشاشة ترجع بالنتيجة فوق: المجموع التقديري للكمّية
 * (بالكلمات)، وزرّين باش يبعث نفس الكلام للحريف على واتساب ولّا بالإيميل — المنصّة ما تبعث حتّى رسالة وحدها.
 * طلب شركة أخرى = غير موجود.
 */
export default async function ReplyLeadPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { locale: raw, id } = await params
  const locale = toLocale(raw)
  const sp = await searchParams
  const t = getDict(locale)
  const d = ep(locale).req
  const session = await requireSupplier(locale)
  if (!isUuid(id)) notFound()
  const portal = `/${locale}/fournisseur`
  const [lead, st] = await Promise.all([getMyLead(session.supplierId, id), getPartnerState(session.supplierId, portal)])
  if (!lead) notFound()

  const state = isLeadState(lead.status) ? lead.status : 'new'
  const unit = lead.article?.quantity_mode ? d.qtyUnit[lead.article.quantity_mode] : ''
  const qty = lead.quantity !== null ? `${formatQuantity(lead.quantity)} ${unit}`.trim() : null
  const answered = state === 'answered' && lead.reply_price !== null
  const total = answered ? replyTotal(lead.quantity, lead.reply_price) : null
  const item = lead.article?.name ?? lead.message ?? ''
  const where = lead.project ? [lead.project.city, nameOf(locale, lead.project.governorates)].filter(Boolean).join('، ') : ''

  // نفس الكلام على واتساب وفي الإيميل — بكلام الطلب (10/12/2026): قطعة «للوحدة»، تمويل «القسط الشهري»، والباقي بلا «للوحدة»
  const words = lead.article
    ? { sent: d.sent, sentNoDays: d.sentNoDays, wa: d.waText, waDays: d.waDays, subject: d.mailSubject }
    : lead.kind === 'financing'
      ? { sent: d.sentFinancing, sentNoDays: d.sentFinancingNoDays, wa: d.waTextFinancing, waDays: d.waDaysFinancing, subject: d.mailSubjectFinancing }
      : { sent: d.sentPlain, sentNoDays: d.sentPlainNoDays, wa: d.waTextPlain, waDays: d.waDaysPlain, subject: d.mailSubjectPlain }
  const text = answered
    ? fill(words.wa, {
        name: lead.full_name,
        company: st.company,
        item,
        qty: qty ? fill(d.waQty, { qty }) : '',
        price: formatNumber(lead.reply_price as number, 3),
        days: lead.reply_days !== null ? fill(words.waDays, { days: String(lead.reply_days) }) : '',
        note: lead.reply_note ? `\n${lead.reply_note}` : '',
      })
    : ''
  const mail = lead.email && answered ? `mailto:${lead.email}?subject=${encodeURIComponent(fill(words.subject, { item, company: st.company }))}&body=${encodeURIComponent(text)}` : null

  return (
    <>
      {/* compact (manager 09/12/2026): the space's one-row head, no lede (the cards below say what to do) */}
      <DoorHead title={lead.article ? d.replyTitle : d.contactTitle} />
      <Flash ok={sp.ok} err={sp.err} t={withEspMessages(t, locale)} />

      {/* النتيجة فوق: الردّ المسجّل وزرّين للحريف */}
      {answered && (
        <section id="reply" className="mb-5 scroll-mt-28 rounded-[20px] border-[1.5px] border-[#f2d77e] bg-gold-soft p-4 sm:p-5">
          <p className="text-sm font-bold text-ink">
            {fill(lead.reply_days !== null ? words.sent : words.sentNoDays, { price: formatMoney(lead.reply_price as number, locale), days: lead.reply_days !== null ? formatNumber(lead.reply_days) : '' })}
          </p>
          <AmountWords amount={lead.reply_price as number} locale={locale} />
          {total !== null && (
            <p id="reply-total" className="mt-2 text-sm text-ink-soft">
              {d.total} ({ltr(qty ?? '')}): <span className="num font-extrabold text-ink">{formatMoney(total, locale)}</span>
              <AmountWords amount={total} locale={locale} />
            </p>
          )}
          {lead.reply_note && <p className="mt-2 text-sm leading-6 whitespace-pre-line text-ink-soft">{lead.reply_note}</p>}
          <p className="mt-3 text-xs font-semibold text-ink-soft">{d.toClient}</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <a id="reply-whatsapp" href={whatsappTo(lead.phone, text)} target="_blank" rel="noopener noreferrer nofollow" className={btnPrimary}>
              <Icon name="chat" className="size-4" />
              {d.byWhatsapp}
            </a>
            {mail && (
              <a id="reply-email" href={mail} className={btnGhost}>
                <Icon name="mail" className="size-4" />
                {d.byEmail}
              </a>
            )}
          </div>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        {/* الطلب: شكون، شنوّة، قدّاش */}
        <Card title={d.asked}>
          <dl className="grid gap-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={LEAD_TONE[state]}>{state === 'answered' && !lead.article ? d.answeredPlain : d.states[state]}</Pill>
              <span className="text-xs text-muted">{formatDate(lead.created_at)}</span>
            </div>
            {lead.article && (
              <div>
                <dt className="text-xs font-semibold text-muted">{d.colItem}</dt>
                <dd className="mt-0.5">
                  <bdi className="font-bold text-ink">{lead.article.name}</bdi> <span className="num text-xs text-muted">{ltr(lead.article.ref)}</span>
                  <span className="mt-0.5 block text-xs text-ink-soft">
                    <span className="num">{formatMoney(lead.article.price, locale)}</span> {lead.article.quantity_mode ? t.choices.unit[lead.article.quantity_mode] : ''}
                    <AmountWords amount={lead.article.price} locale={locale} />
                  </span>
                </dd>
              </div>
            )}
            {lead.kind !== 'contact' && (
              <div>
                <Pill tone="blue">{(t.partners.leadKinds as Record<string, string>)[lead.kind] ?? lead.kind}</Pill>
              </div>
            )}
            {/* طلب تمويل (البنك): المبلغ بالكلمات والمدّة */}
            {lead.amount !== null && (
              <div>
                <dt className="text-xs font-semibold text-muted">{t.bank.amount}</dt>
                <dd id="lead-amount" className="mt-0.5">
                  <span className="num text-base font-extrabold text-ink">{formatMoney(lead.amount, locale)}</span>
                  <AmountWords amount={lead.amount} locale={locale} />
                  {lead.duration_years !== null && (
                    <span className="mt-0.5 block text-sm text-ink-soft">
                      {t.bank.duration}: <span className="num font-bold">{ltr(String(lead.duration_years))}</span> {yearsWord(locale, lead.duration_years)}
                    </span>
                  )}
                </dd>
              </div>
            )}
            {(lead.article || lead.quantity !== null) && (
              <div>
                <dt className="text-xs font-semibold text-muted">{d.quantity}</dt>
                <dd id="lead-quantity" className="num mt-0.5 text-base font-extrabold text-ink">
                  {qty ? ltr(qty) : <span className="text-sm font-normal text-muted">{d.noQuantity}</span>}
                </dd>
              </div>
            )}
            {lead.project && (
              <div>
                <dt className="text-xs font-semibold text-muted">{d.colProject}</dt>
                <dd className="mt-0.5 text-ink">
                  {workLabel(lead.project, t)}
                  {where ? ` · ${where}` : ''}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-xs font-semibold text-muted">{d.client}</dt>
              <dd className="mt-0.5">
                <span className="font-semibold text-ink">{lead.full_name}</span>
                <span className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1">
                  <a href={`tel:+216${lead.phone}`} className="num font-bold text-ink underline underline-offset-4">
                    {ltr(phoneLabel(lead.phone))}
                  </a>
                  {lead.email && (
                    <a href={`mailto:${lead.email}`} dir="ltr" className="text-sm font-semibold break-all text-ink underline underline-offset-4">
                      {lead.email}
                    </a>
                  )}
                </span>
              </dd>
            </div>
            {lead.message && (
              <div>
                <dt className="text-xs font-semibold text-muted">{d.message}</dt>
                <dd className="mt-0.5 leading-6 whitespace-pre-line text-ink-soft">{lead.message}</dd>
              </div>
            )}
          </dl>
        </Card>

        {/* خانة سريعة: السوم والأجل — لطلب السعر على قطعة. الاتّصال العادي: يكلّمو مباشرة */}
        {lead.article ? (
        <Card title={answered ? d.edit : d.sendPrice}>
          <StayForm id="reply-form" name="reply" stay={stayEspaceAction} action={replyLeadAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={lead.id} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={d.unitPrice}>
                <input id="q-price" name="price" required inputMode="decimal" dir="ltr" defaultValue={lead.reply_price !== null ? String(lead.reply_price) : ''} placeholder={lead.article ? String(lead.article.price) : ''} className="ui-input min-h-12 text-[15px]" />
              </Field>
              <Field label={d.days} optional={t.common.optional}>
                <input id="r-days" name="days" type="number" min={0} max={365} dir="ltr" defaultValue={lead.reply_days ?? ''} className="ui-input min-h-12 text-[15px]" />
              </Field>
            </div>
            <Field label={d.note} optional={t.common.optional}>
              <textarea id="r-note" name="note" rows={3} maxLength={1000} defaultValue={lead.reply_note ?? ''} className="ui-input" />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="submit" id="reply-send" className={btnGold}>
                {d.send} <span aria-hidden="true">←</span>
              </button>
              {state !== 'declined' && (
                <button type="submit" id="reply-decline" data-do="decline" formAction={declineLeadAction} formNoValidate className={`${btnGhost} ${btnSmall}`}>
                  {d.decline}
                </button>
              )}
            </div>
          </StayForm>
          <p className="mt-3 text-xs leading-6 text-muted">
            <Link href={`${portal}/demandes`} className="font-semibold text-ink underline underline-offset-4">
              {d.seeAll}
            </Link>
          </p>
        </Card>
        ) : (
          <Card title={d.toClient}>
            <div className="flex flex-wrap gap-2">
              <a id="contact-whatsapp" href={whatsappTo(lead.phone, '')} target="_blank" rel="noopener noreferrer nofollow" className={btnPrimary}>
                <Icon name="chat" className="size-4" />
                {d.byWhatsapp}
              </a>
              <a href={`tel:+216${lead.phone}`} className={btnGhost}>
                <Icon name="phone" className="size-4" />
                <span className="num">{ltr(phoneLabel(lead.phone))}</span>
              </a>
              {lead.email && (
                <a href={`mailto:${lead.email}`} className={btnGhost}>
                  <Icon name="mail" className="size-4" />
                  {d.byEmail}
                </a>
              )}
            </div>
          </Card>
        )}
      </div>
      <StayToast close={t.safhati.packs.close} />
    </>
  )
}
