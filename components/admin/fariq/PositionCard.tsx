import { linesOf } from '@/lib/fariq'
import { ltr, yearsWord } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import type { FariqDict } from '@/lib/i18n/fariq'

type CardPosition = { duties: string | null; skills: string | null; experience_years: number | null; criteria: string | null }

/**
 * بطاقة المنصب كيما يقراها الموظّف والإدارة: المهام، المهارات، الخبرة المطلوبة، معايير التقييم، ولمن يرجع بالنظر
 * (كرّاس «فريق اللّبنة»: «بطاقة المنصب تضبط القسم والمسؤول والمهام والمهارات والخبرة المطلوبة ومعايير التقييم»).
 */
export default function PositionCard({ locale, position, reportsTo, d }: { locale: Locale; position: CardPosition | undefined; reportsTo: string | null; d: FariqDict }) {
  if (!position) return <p className="text-sm text-muted">—</p>
  const blocks = [
    { key: 'duties', label: d.duties, lines: linesOf(position.duties) },
    { key: 'skills', label: d.skills, lines: linesOf(position.skills) },
    { key: 'criteria', label: d.criteria, lines: linesOf(position.criteria) },
  ].filter((b) => b.lines.length > 0)
  const years = position.experience_years
  if (blocks.length === 0 && years === null && !reportsTo) return <p className="text-sm text-muted">{d.cardEmpty}</p>
  return (
    <div className="grid gap-3 text-sm" data-position-card="">
      {reportsTo || years !== null ? (
        <dl className="ak-facts">
          {reportsTo ? (
            <div>
              <dt>{d.reportsTo}</dt>
              <dd>
                <bdi>{reportsTo}</bdi>
              </dd>
            </div>
          ) : null}
          {years !== null ? (
            <div>
              <dt>{d.experience}</dt>
              <dd>
                <span className="num">{ltr(String(years))}</span> {yearsWord(locale, years)}
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {blocks.map((b) => (
        <div key={b.key}>
          <h3 className="font-display text-xs font-semibold text-muted">{b.label}</h3>
          <ul className="mt-1 list-disc ps-5 leading-6 text-ink">
            {b.lines.map((l, i) => (
              <li key={i}>
                <bdi>{l}</bdi>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
