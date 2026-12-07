'use client'

import { useEffect, useState } from 'react'
import { Ico } from '@/components/ds/parts'
import type { Locale } from '@/lib/i18n'

/**
 * «ارجع لمشروعك» (partenaires.js، pp-back): كي الزائر يجي لـ«شركاء اللَّبنة» من التقدير (?from=construction · cloture ·
 * amenagement) ولّا من طلب مشروع (?from=devis-immeuble · usine · extension · existant)، كبسولة تحت ترجّعو وين كان.
 * الصفحة مخبّية: العنوان يتقرا في المتصفّح. `from` ما يبدّل شيء في الفرز (lib/filter-key.ts يتعدّاه).
 */

const KIND: Record<string, [string, string]> = { construction: ['بناء دار', 'Construction d’une maison'], cloture: ['سور', 'Clôture'], amenagement: ['تهيئة محلّ', 'Aménagement d’un local'] }
const TYPE: Record<string, [string, string]> = { immeuble: ['عمارة', 'Immeuble'], usine: ['مصنع', 'Usine'], extension: ['توسعة', 'Extension'], existant: ['بناء موجود', 'Bâtiment existant'] }

export default function PartnersBack({ locale }: { locale: Locale }) {
  const [back, setBack] = useState<{ href: string; text: string } | null>(null)
  useEffect(() => {
    const fr = locale === 'fr'
    const colon = fr ? ' : ' : ': '
    const from = new URLSearchParams(window.location.search).get('from') ?? ''
    const type = from.startsWith('devis-') ? from.slice(6) : ''
    if (Object.hasOwn(KIND, from)) setBack({ href: `/${locale}/simulateur?kind=${from}`, text: `${fr ? 'Retour à votre estimation' : 'ارجع لتقديرك'}${colon}${KIND[from][fr ? 1 : 0]}` })
    else if (Object.hasOwn(TYPE, type)) setBack({ href: `/${locale}/commencer?type=${type}`, text: `${fr ? 'Retour à votre projet' : 'ارجع لمشروعك'}${colon}${TYPE[type][fr ? 1 : 0]}` })
  }, [locale])
  if (!back) return null
  return (
    <a className="pp-back" href={back.href}>
      <Ico id="arrow" className="i" />
      <span>{back.text}</span>
    </a>
  )
}
