import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { Card, Pill, btnGhost, type Tone } from '@/components/ui'
import { cheapestPerLine, type Nearness } from '@/lib/need-lines'
import type { NeedUnit, Sourcing } from '@/lib/need-sourcing-queries'
import { displayPhone } from '@/lib/citizens'
import { fillText, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'

/**
 * «شكون يبيع؟» في شاشة طلب السلعة (11/12/2026، صاحب المشروع: «نلقى انا مثلا شنو الشركات اللي تبيعهم هذوك الكل …
 * سوامهم الكل عندنا … تظهر لنا اقرب شركة للشانتي»): السلعة سطر بسطر بأرخص سوم، الشركات اللي عندها أسوام (الأقرب،
 * ثمّ اللي عندها أكثر سطور، ثمّ الأرخص) بمجموعها، والشركات الكلّ بالقرب مع بحث بالاسم. للمكتب برك (الأسوام).
 */

const NEAR_KEY: Record<Nearness, 'same' | 'zone' | 'far'> = { 0: 'same', 1: 'zone', 2: 'far' }
const NEAR_TONE: Record<Nearness, Tone> = { 0: 'green', 1: 'blue', 2: 'gray' }

export default function NeedSourcing({ sourcing, units, q, here, locale, t }: { sourcing: Sourcing; units: NeedUnit[]; q: string; here: string; locale: Locale; t: Dict }) {
  const n = t.chantier.needs
  const { lines, sellers, companies, governorate } = sourcing
  const unitName = (code: string | null) => {
    const u = code ? units.find((x) => x.code === code) : undefined
    return u ? (locale === 'fr' ? (u.symbol ?? u.name_fr) : u.name_ar) : ''
  }
  const cheapest = cheapestPerLine(
    lines.map((l) => ({ id: l.id, materialIds: l.materialIds, unit: l.unit_code, quantity: l.quantity })),
    sellers,
  )
  const nameById = new Map(companies.map((c) => [c.id, c.name]))
  const near = (v: Nearness) => <Pill tone={NEAR_TONE[v]}>{n.near[NEAR_KEY[v]]}</Pill>
  const needle = q.trim().toLocaleLowerCase('fr')
  const shown = (needle ? companies.filter((c) => c.name.toLocaleLowerCase('fr').includes(needle)) : companies).slice(0, 40)
  const covered = new Map(sellers.map((s) => [s.supplierId, s.covered]))

  return (
    <Card title={n.whoSells} hint={n.whoSellsHint} className="mt-4">
      <div id="qui-vend" className="grid scroll-mt-4 gap-4">
        {governorate && (
          <p className="text-sm text-muted">
            {n.siteIn} <b className="text-ink">{nameOf(locale, governorate)}</b>
          </p>
        )}

        {lines.length === 0 ? (
          <p className="rounded-md border border-line px-3 py-2 text-sm leading-7 text-muted">{n.oldNeed}</p>
        ) : (
          <>
            <section aria-labelledby="qv-lines-t" className="grid gap-2">
              <h3 id="qv-lines-t" className="font-display text-sm font-semibold text-ink">
                {n.byLine} · {fillText(n.linesCount, { n: formatQuantity(lines.length) })}
              </h3>
              <div className="overflow-x-auto">
                <table id="qv-lines" className="w-full min-w-[34rem] border-collapse text-sm">
                  <thead>
                    <tr>
                      <th className="ui-th">{n.lineItem}</th>
                      <th className="ui-th">{n.lineQty}</th>
                      <th className="ui-th">{n.cheapest}</th>
                      <th className="ui-th">{n.sellersOn}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l) => {
                      const best = cheapest[l.id]
                      return (
                        <tr key={l.id}>
                          <td className="ui-td">
                            <span className="block font-semibold text-ink">{l.label}</span>
                            {!l.material_id && <span className="block text-xs text-muted">{n.handTyped}</span>}
                          </td>
                          <td className="ui-td whitespace-nowrap">
                            <span className="num">{formatQuantity(l.quantity)}</span> {unitName(l.unit_code)}
                          </td>
                          <td className="ui-td">
                            {best ? (
                              <>
                                <span className="num block font-semibold text-ink">{formatMoney(best.total, locale)}</span>
                                <AmountWords amount={best.total} locale={locale} />
                                <span className="block text-xs text-muted">{nameById.get(best.supplierId)}</span>
                              </>
                            ) : (
                              <Pill tone="amber">{n.noPrice}</Pill>
                            )}
                          </td>
                          <td className="ui-td num">{formatQuantity(best?.count ?? 0)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section aria-labelledby="qv-sellers-t" className="grid gap-2">
              <h3 id="qv-sellers-t" className="font-display text-sm font-semibold text-ink">
                {n.sellers}
              </h3>
              {sellers.length === 0 ? (
                <p className="text-sm text-muted">{n.noSellers}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table id="qv-sellers" className="w-full min-w-[34rem] border-collapse text-sm">
                    <thead>
                      <tr>
                        <th className="ui-th">{n.company}</th>
                        <th className="ui-th">{n.covered}</th>
                        <th className="ui-th">{n.total}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sellers.map((s) => (
                        <tr key={s.supplierId}>
                          <td className="ui-td">
                            <Link href={`/${locale}/admin/fournisseurs/${s.supplierId}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                              {s.company.name}
                            </Link>
                            <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                              {s.company.governorate && nameOf(locale, s.company.governorate)} {near(s.near)}
                            </span>
                          </td>
                          <td className="ui-td num">{ltr(`${s.covered} / ${lines.length}`)}</td>
                          <td className="ui-td">
                            <span className="num block font-semibold text-ink">{formatMoney(s.total, locale)}</span>
                            <AmountWords amount={s.total} locale={locale} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-1 text-xs text-muted">{n.totalHint}</p>
                </div>
              )}
            </section>
          </>
        )}

        <details id="qv-all" open={!!needle} className="rounded-lg border border-line p-3">
          <summary className="cursor-pointer font-display text-sm font-semibold text-ink">
            {n.allCompanies} <span className="num text-muted">({formatQuantity(companies.length)})</span>
          </summary>
          <form method="get" action={`${here}#qui-vend`} role="search" className="mt-3 flex flex-wrap gap-2">
            <input name="q" defaultValue={q} maxLength={60} aria-label={n.search} placeholder={n.search} className="ui-input min-h-11 flex-1" />
            <button type="submit" className={`${btnGhost} min-h-11`}>
              {n.searchGo}
            </button>
          </form>
          {shown.length === 0 ? (
            <p className="mt-3 text-sm text-muted">{n.noCompany}</p>
          ) : (
            <ul id="qv-companies" className="mt-3 grid gap-1.5">
              {shown.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-3 py-2 text-sm">
                  <Link href={`/${locale}/admin/fournisseurs/${c.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                    {c.name}
                  </Link>
                  <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    {c.governorate && nameOf(locale, c.governorate)}
                    {near(c.near)}
                    {lines.length > 0 && <span className="num">{ltr(`${covered.get(c.id) ?? 0} / ${lines.length}`)}</span>}
                    {c.phone && (
                      <bdi dir="ltr" className="num">
                        {displayPhone(c.phone)}
                      </bdi>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </details>
      </div>
    </Card>
  )
}
