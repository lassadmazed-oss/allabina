import { Ai } from '@/components/espaces/Ai'
import { Money, Pill } from '@/components/espaces/kit'
import { closeLeadAction, replyLeadAction } from '@/app/[locale]/fournisseur/_lib/actions'
import type { PartnerLead } from '@/components/espaces/server/leads'
import { fileImage } from '@/lib/file-image'
import { formatDate, formatQuantity, ltr, yearsWord } from '@/lib/format'
import { ep } from '@/lib/i18n/esp-partenaire'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { phoneLabel } from '@/lib/partners'
import { workLabel } from '@/lib/work-kinds'

/**
 * One client request in the Requests door: who, about what (with the quantity asked, live P4), the message; call /
 * WhatsApp / e-mail at hand; the answer (price, delay, note) sent inside the platform, or «نعتذر» (live statuses:
 * new · seen · answered · declined). Once answered, the live reply screen (/contacts/[id]) sends the same words to the
 * client on WhatsApp or by e-mail.
 */
export default function LeadCard({ lead: l, locale, t, back, compact = false }: { lead: PartnerLead; locale: Locale; t: Dict; back: string; /** in its sheet: the sheet's title already names the client */ compact?: boolean }) {
  const r = t.v4espaces.requests
  // a bank answers a financing request: the monthly payment and when its final answer comes (Saif 10/12/2026)
  const fin = l.kind === 'financing'
  const priceLabel = fin ? r.priceFinancing : r.price
  const delayLabel = fin ? r.delayFinancing : r.delay
  const p = t.partners
  const about = l.article ? (locale === 'fr' ? (l.article.name_fr ?? l.article.name) : l.article.name) : l.model ? (locale === 'fr' ? l.model.title_fr : l.model.title_ar) : null
  const open = l.status === 'new' || l.status === 'seen'
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="lead_id" value={l.id} />
    </>
  )

  // the answer, inside the platform: open at once in the request's sheet, behind «reply» on a card
  const reply = (
    <form action={replyLeadAction} className="es-form" aria-label={r.replyTitle}>
      {hidden}
      <div className="es-form-row">
        <label className="es-field">
          <span>{priceLabel}</span>
          <input className="es-input" name="price" inputMode="decimal" dir="ltr" required />
        </label>
        <label className="es-field">
          <span>{delayLabel}</span>
          <input className="es-input" name="delay" type="number" min={0} max={365} inputMode="numeric" dir="ltr" />
        </label>
      </div>
      <label className="es-field">
        <span>{fin ? r.noteFinancing : r.note}</span>
        <textarea className="es-input" name="note" maxLength={600} rows={2} />
      </label>
      <button type="submit" className="es-btn es-btn-ink">
        {r.send}
      </button>
    </form>
  )

  return (
    <article id={compact ? `lead-open-${l.id}` : `lead-${l.id}`} className={compact ? 'es-lead' : 'es-card es-lead'}>
      <div className={compact ? 'es-lead-top is-compact' : 'es-lead-top'}>
        {!compact && (
        <span className="es-lead-pic">
          {l.cover ? (
            // eslint-disable-next-line @next/next/no-img-element -- the item's stored photo
            <img {...fileImage(l.cover, 'thumb')} alt="" loading="lazy" decoding="async" width={56} height={56} />
          ) : (
            <Ai name={l.kind === 'financing' ? 'wallet' : l.kind === 'consultation' ? 'compass' : 'avatar'} size={38} />
          )}
        </span>
        )}
        <span className="min-w-0">
          {!compact && <b>{l.full_name}</b>}
          {about && !compact && (
            <small>
              {r.about} {about}
            </small>
          )}
          {l.project && (
            <small id={`lead-project-${l.id}`}>
              {workLabel(l.project as Parameters<typeof workLabel>[0], t)} · {[l.project.city, nameOf(locale, l.project.governorates)].filter(Boolean).join('، ')}
              {l.project.desired_area_m2 !== null && (
                <>
                  {' · '}
                  <span className="num">{ltr(formatQuantity(Number(l.project.desired_area_m2)))}</span> {t.projects.squareMeters}
                </>
              )}
            </small>
          )}
        </span>
        <span className={compact ? 'flex flex-wrap items-center gap-2' : 'grid justify-items-end gap-1'}>
          {l.status === 'new' && <Pill tone="hot">{p.newLead}</Pill>}
          {l.status === 'answered' && <Pill tone="ink">{r.repliedPill}</Pill>}
          {l.status === 'declined' && <Pill>{r.declinedPill}</Pill>}
          {l.kind !== 'contact' && <Pill>{(p.leadKinds as Record<string, string>)[l.kind] ?? l.kind}</Pill>}
          <small className="es-words">{formatDate(l.created_at)}</small>
        </span>
      </div>

      {l.amount !== null && (
        <div className="es-reply">
          <dl>
            <div>
              <dt>{t.bank.amount}</dt>
              <dd>
                <Money amount={l.amount} locale={locale} />
              </dd>
            </div>
            {l.duration_years !== null && (
              <div>
                <dt>{t.bank.duration}</dt>
                <dd>
                  <span className="num">{ltr(String(l.duration_years))}</span> {yearsWord(locale, l.duration_years)}
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}
      {l.quantity !== null && (
        <p className="es-lead-msg" id={`lead-quantity-${l.id}`}>
          {r.quantity}: <span className="num">{ltr(`${formatQuantity(l.quantity)} ${l.article?.quantity_mode ? ep(locale).req.qtyUnit[l.article.quantity_mode] : ''}`.trim())}</span>
        </p>
      )}
      {l.message && <p className="es-lead-msg">{l.message}</p>}

      {/* the client at hand: phone, WhatsApp, e-mail */}
      <div className="es-lead-acts">
        <a href={`tel:+216${l.phone}`} className="es-btn es-btn-line es-btn-sm">
          {r.call} <span className="num" dir="ltr">{phoneLabel(l.phone)}</span>
        </a>
        <a href={`https://wa.me/216${l.phone}`} target="_blank" rel="noopener noreferrer" className="es-btn es-btn-wa es-btn-sm">
          {r.whatsapp}
        </a>
        {l.email && (
          <a id={`lead-email-${l.id}`} href={`mailto:${l.email}`} className="es-btn es-btn-ghost es-btn-sm" dir="ltr">
            {l.email}
          </a>
        )}
      </div>

      {/* the answer already sent */}
      {l.replied_at && (
        <div className="es-reply" id={`lead-reply-${l.id}`}>
          <span className="es-kicker">
            <span className="es-brick" aria-hidden="true" />
            {r.yourReply} · {formatDate(l.replied_at)}
          </span>
          <dl>
            {l.reply_price !== null && (
              <div>
                <dt>{priceLabel}</dt>
                <dd>
                  <Money amount={l.reply_price} locale={locale} />
                </dd>
              </div>
            )}
            {l.reply_days !== null && (
              <div>
                <dt>{delayLabel}</dt>
                <dd>
                  <span className="num">{ltr(String(l.reply_days))}</span> {r.days}
                </dd>
              </div>
            )}
          </dl>
          {l.reply_note && <p className="es-lead-msg">{l.reply_note}</p>}
        </div>
      )}

      {/* answer inside the platform */}
      {open && compact && reply}
      {open && !compact && (
        <details className="es-more">
          <summary className="es-btn es-btn-yellow es-btn-sm">{r.reply}</summary>
          {reply}
        </details>
      )}

      {/* «نعتذر» (live «declined»): the request closes on the partner's side */}
      {open && (
        <div className="es-lead-acts">
          <form action={closeLeadAction}>
            {hidden}
            <button type="submit" className="es-btn es-btn-line es-btn-sm" id={`lead-decline-${l.id}`}>
              {r.decline}
            </button>
          </form>
        </div>
      )}
      {/* answered: the live reply screen puts the same words in a WhatsApp message or an e-mail to the client */}
      {l.status === 'answered' && (
        <div className="es-lead-acts">
          <a href={`/${locale}/fournisseur/contacts/${l.id}#reply`} className="es-btn es-btn-line es-btn-sm" id={`lead-send-${l.id}`}>
            {r.sendToClient}
          </a>
        </div>
      )}
    </article>
  )
}
