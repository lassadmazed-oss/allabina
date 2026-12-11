'use client'
import { useMemo, useState } from 'react'
import { AI_ICONS, Ai, type AiName } from '@/components/espaces/Ai'

/**
 * «شوف الشركاء والتخفيضات» في نافذة «بطاقتي» (Saif 11/12/2026: «both buttons open popups inside the same workspace»):
 * الشركاء الكلّ بتخفيضاتهم، الأكبر الأوّل، وخانة بحث بالاسم، الصنف ولّا الولاية. الحريف ما يخرجش من فضاءو: السطر
 * موش رابط لصفحة أخرى، والتليفون رابط «كلّمو» برك.
 */
export type CardPartnerRow = {
  slug: string
  name: string
  trade: string
  icon: string
  place: string
  /** «−10 %» محسوبة في السيرفر */
  off: string
  terms: string | null
  example: boolean
  /** رقم الشريك للعرض، ورابطو tel: */
  phone: { label: string; href: string } | null
}

const fold = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[ً-ْـ̀-ͯ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')

const iconOf = (name: string): AiName => ((AI_ICONS as readonly string[]).includes(name) ? (name as AiName) : 'handshake')

export default function CardPartnersList({
  partners,
  labels,
}: {
  partners: CardPartnerRow[]
  labels: { search: string; noMatch: string; discount: string; example: string; call: string; empty: string }
}) {
  const [query, setQuery] = useState('')
  const shown = useMemo(() => {
    const q = fold(query.trim())
    if (!q) return partners
    return partners.filter((p) => fold(`${p.name} ${p.trade} ${p.place} ${p.terms ?? ''}`).includes(q))
  }, [partners, query])

  if (partners.length === 0) {
    return (
      <div className="bqs-empty">
        <Ai name="handshake" size={64} />
        <p>{labels.empty}</p>
      </div>
    )
  }
  return (
    <div className="bqs-partners">
      <label className="bqs-search">
        <span className="sr-only">{labels.search}</span>
        <input type="search" className="es-input" placeholder={labels.search} value={query} onChange={(e) => setQuery(e.target.value)} dir="auto" id="bq-partners-search" />
      </label>
      {shown.length === 0 ? (
        <p className="bqs-none">{labels.noMatch}</p>
      ) : (
        <ul className="bqs-list" id="bq-partners-list">
          {shown.map((p) => (
            <li key={p.slug} className="bqs-item">
              <Ai name={iconOf(p.icon)} size={44} />
              <span className="bqs-body">
                <b dir="auto">
                  {p.name}
                  {p.example && <span className="bqs-tag">{labels.example}</span>}
                </b>
                <small>{[p.trade, p.place].filter(Boolean).join(' · ')}</small>
                {p.terms && (
                  <span className="bqs-terms" dir="auto">
                    {p.terms}
                  </span>
                )}
                {p.phone && (
                  <a className="bqs-call" href={p.phone.href}>
                    {labels.call} <span dir="ltr">{p.phone.label}</span>
                  </a>
                )}
              </span>
              <span className="bqs-off">
                <b dir="ltr">{p.off}</b>
                <span>{labels.discount}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
