import Link from 'next/link'
import Garantie from '@/components/ds/Garantie'
import type { FaqItem } from '@/lib/faq'
import type { Locale } from '@/lib/i18n'
import '@/styles/ds-faq.css'

/**
 * الأسئلة كـ <details>: تتحلّ وتتسكّر بلا JavaScript. سؤال «الضمان» جوابو صندوق «شنوّة نضمنو؟» (lib/garantie.ts).
 * نفس القائمة في /questions وفي الصفحة الأولى (الستّة اللي `home`).
 */
export default function FaqList({ locale, items, open }: { locale: Locale; items: FaqItem[]; open?: string }) {
  const L = (x: { ar: string; fr: string }) => (locale === 'fr' ? x.fr : x.ar)
  return (
    <div className="fq-list">
      {items.map((it) => (
        <details key={it.id} className="fq-item" id={`q-${it.id}`} open={it.id === open || undefined}>
          <summary>
            <span>{L(it.q)}</span>
            <i className="fq-plus" aria-hidden="true"></i>
          </summary>
          <div className="fq-a">
            {it.garantie ? (
              <Garantie locale={locale} id={`q-${it.id}-box`} as="h3" compact />
            ) : (
              <p>{L(it.a)}</p>
            )}
            {it.link && (
              <Link className="fq-link" href={`/${locale}${it.link.href}`}>
                {L(it.link.label)}
              </Link>
            )}
          </div>
        </details>
      ))}
    </div>
  )
}
