import Link from 'next/link'
import FaqList from '@/components/ds/FaqList'
import { faqItems } from '@/lib/faq'
import type { Locale } from '@/lib/i18n'
import '@/styles/ds-faq.css'

/** الصفحة الأولى: ستّة أسئلة من «الأسئلة المتكرّرة» (Saif 17/12/2026)، و«كلّ الأسئلة» ← /questions. */
export default function HomeFaq({ locale }: { locale: Locale }) {
  const fr = locale === 'fr'
  const items = faqItems().filter((it) => it.home)
  return (
    <section className="hfq" id="faq" aria-labelledby="hfq-t">
      <div className="container">
        <div className="hfq-head">
          <h2 id="hfq-t">{fr ? 'Vos questions, nos réponses' : 'أسئلتكم، وأجوبتنا'}</h2>
          <p>{fr ? 'Ce que l’on nous demande le plus avant de commencer.' : 'اللي يسألو عليه الناس أكثر قبل ما يبداو.'}</p>
        </div>
        <FaqList locale={locale} items={items} />
        <p className="hfq-all">
          <Link href={`/${locale}/questions`}>{fr ? 'Toutes les questions' : 'كلّ الأسئلة'}</Link>
        </p>
      </div>
    </section>
  )
}
