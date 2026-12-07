import { Sheet } from '@/components/espaces/Sheet'
import { Empty, Pill, Row } from '@/components/espaces/kit'
import LeadCard from '@/components/espaces/partner/LeadCard'
import type { PartnerLead } from '@/components/espaces/server/leads'
import { formatDate } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'

/** what a request is about: the item or the design it came from, else the first words of its message */
export function leadAbout(l: PartnerLead, locale: Locale): string | null {
  if (l.article) return locale === 'fr' ? (l.article.name_fr ?? l.article.name) : l.article.name
  if (l.model) return locale === 'fr' ? l.model.title_fr : l.model.title_ar
  return null
}

/**
 * Client requests as rows (compact, 07/12 night: four and more on a phone's first screen). A row opens the request
 * in a sheet by its address (`?lead=<id>`): the message, call / WhatsApp / e-mail, the answer inside the platform,
 * «went ahead» or «did not». Only the open one renders its forms.
 */
export default function LeadList({ leads, locale, t, page, open, empty, id, waiting = false, rowsFrom = 0 }: { leads: PartnerLead[]; locale: Locale; t: Dict; page: string; open?: string; empty: string; id: string; /** a list of the waiting ones only: «new» on each row would repeat the list's name */ waiting?: boolean; /** the first rows already show above (the «الخطوة الجاية» band): skipped here, their sheet still opens */ rowsFrom?: number }) {
  const r = t.v4espaces.requests
  const join = page.includes('?') ? '&' : '?'
  const shown = open ? (leads.find((l) => l.id === open) ?? null) : null
  if (leads.length === 0) return <Empty icon="mail" title={empty} />
  return (
    <>
      <div className="es-rows" id={id}>
        {leads.slice(rowsFrom).map((l) => (
          <Row
            key={l.id}
            id={`lead-${l.id}`}
            href={`${page}${join}lead=${l.id}`}
            keepScroll
            img={l.cover}
            icon={l.kind === 'financing' ? 'wallet' : l.kind === 'consultation' ? 'compass' : 'avatar'}
            title={l.full_name}
            sub={leadAbout(l, locale) ?? l.message ?? ''}
            end={
              <>
                {waiting ? null : l.status === 'new' ? (
                  <Pill tone="hot">{t.partners.newLead}</Pill>
                ) : l.status === 'replied' ? (
                  <Pill tone="ink">{r.repliedPill}</Pill>
                ) : l.status === 'won' ? (
                  <Pill tone="ok">{r.wonPill}</Pill>
                ) : l.status === 'lost' ? (
                  <Pill>{r.lostPill}</Pill>
                ) : null}
                <small className="es-words">{formatDate(l.created_at)}</small>
              </>
            }
          />
        ))}
      </div>
      {shown && (
        <Sheet key={shown.id} id="lead-sheet" param="lead" title={shown.full_name} kicker={leadAbout(shown, locale) ?? undefined} closeLabel={t.v4espaces.frame.close} wide>
          <LeadCard lead={shown} locale={locale} t={t} back={page} compact />
        </Sheet>
      )}
    </>
  )
}
