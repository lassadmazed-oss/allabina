import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { Card, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall, tdCls, thCls } from '@/components/ui'
import { togglePriceWatchAction } from '@/lib/actions/hasiba'
import { requireStaff } from '@/lib/auth'
import { formatMoney, isolateNumbers } from '@/lib/format'
import { PRICE_WATCH_CATS, getPriceWatchAll, getReferential } from '@/lib/hasiba-data'
import { getDict, toLocale } from '@/lib/i18n'
import { getUnits } from '@/lib/queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).priceWatch.title }
}

/**
 * «مرصد الأسوام» في الإدارة (05/12/2026). صاحب المشروع: «نمشيو في جدول في الإدارة. دونك موجود فيه 47 سطر هذوما 27
 * سوم وأسواق والكتالوجات. دونك الأمور مع المرجع». فوق: السطور اللي تبان للعموم في /prix (تتزاد، تتبدّل وتتخبّى —
 * ما تتمحاش). تحت: المرجع (كاتالوج الموادّ) وسومو التقريبي، يتبدّل من بطاقة المادّة.
 */
export default async function PriceWatchAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const w = t.priceWatch
  await requireStaff(locale, 'prices.manage')
  const [rows, referential, units] = await Promise.all([getPriceWatchAll(), getReferential(), getUnits()])
  const unitName = (code: string) => {
    const u = units.find((x) => x.code === code)
    return u ? (locale === 'fr' ? u.name_fr : u.name_ar) : code
  }
  const fr = locale === 'fr'
  const priced = referential.filter((r) => r.price).length

  return (
    <>
      <PageHeader
        title={w.title}
        lede={w.lede}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href={`/${locale}/admin/prix-marche/nouveau`} className={btnPrimary}>
              {w.add}
            </Link>
            <Link href={`/${locale}/prix`} className={btnGhost}>
              {t.prix.title}
            </Link>
          </div>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="grid gap-5">
        {PRICE_WATCH_CATS.map((cat) => {
          const list = rows.filter((r) => r.cat === cat)
          return (
            <Card key={cat} title={t.prix.cats[cat]}>
              <div id={`prix-${cat}`} className="table-wrap scroll-mt-24">
                <table className="w-full">
                  <thead>
                    <tr>
                      <th className="ui-th">{w.sort}</th>
                      <th className="ui-th">{t.prix.cols.name}</th>
                      <th className="ui-th">{t.prix.cols.unit}</th>
                      <th className="ui-th">{t.prix.cols.price}</th>
                      <th className="ui-th">{t.prix.cols.note}</th>
                      <th className="ui-th" />
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((r) => (
                      <tr key={r.id} className={r.is_active ? '' : 'opacity-60'}>
                        <td className={`${tdCls} num`}>{r.sort}</td>
                        <td className="ui-td">
                          <p className="font-semibold">{isolateNumbers(fr ? (r.name_fr ?? r.name_ar) : r.name_ar)}</p>
                          {!r.is_active && <Pill tone="gray">{w.hidden}</Pill>}
                        </td>
                        <td className="ui-td">{isolateNumbers((fr ? r.unit_fr : r.unit_ar) ?? '')}</td>
                        <td className={`${tdCls} font-bold`}>{isolateNumbers(fr ? (r.price_fr ?? r.price_ar) : r.price_ar)}</td>
                        <td className={`${tdCls} text-xs`}>{isolateNumbers((fr ? r.note_fr : r.note_ar) ?? '')}</td>
                        <td className={`${tdCls} whitespace-nowrap`}>
                          <div className="flex flex-wrap gap-2">
                            <Link href={`/${locale}/admin/prix-marche/${r.id}`} className={`${btnGhost} ${btnSmall}`}>
                              {w.edit}
                            </Link>
                            <form action={togglePriceWatchAction}>
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="active" value={r.is_active ? '0' : '1'} />
                              <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                                {r.is_active ? w.hide : w.show}
                              </button>
                            </form>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {list.length === 0 && (
                      <tr>
                        <td className={`${tdCls} text-muted`} colSpan={6}>
                          {t.prix.empty}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )
        })}

        <Card title={w.refTitle} hint={w.refLede}>
          <p className="mb-3 text-sm text-ink-soft">
            <span className="num font-bold">{referential.length}</span> · {w.refPrice}: <span className="num font-bold">{priced}</span>
          </p>
          <div id="prix-referentiel" className="table-wrap">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="ui-th">N°</th>
                  <th className="ui-th">{w.material}</th>
                  <th className="ui-th">{w.refPrice}</th>
                </tr>
              </thead>
              <tbody>
                {referential.map((m) => (
                  <tr key={m.material_id}>
                    <td className={`${tdCls} num`}>{m.n}</td>
                    <td className="ui-td">
                      <Link href={`/${locale}/admin/materiaux/${m.material_id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                        {fr ? m.name_fr : m.name_ar}
                      </Link>
                      <span className="ms-2 text-xs text-muted" dir="ltr">
                        {m.ref}
                      </span>
                    </td>
                    <td className="ui-td">
                      {m.price ? (
                        <>
                          <span dir="ltr" className="num inline-block font-semibold">
                            {formatMoney(m.price.min ?? m.price.amount, locale)}
                            {m.price.max !== null && m.price.max !== m.price.min && <> – {formatMoney(m.price.max, locale)}</>}
                          </span>{' '}
                          <span className="text-xs text-muted">
                            / {unitName(m.price.unit_code)} · {m.price.tax_mode}
                          </span>
                          <AmountWords amount={m.price.min ?? m.price.amount} locale={locale} />
                          {m.price.max !== null && m.price.max !== m.price.min && <AmountWords amount={m.price.max} locale={locale} />}
                        </>
                      ) : (
                        <span className="text-muted">{w.refNone}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3">
            <Link href={`/${locale}/admin/materiaux`} className={btnGhost}>
              {w.refOpen}
            </Link>
          </div>
        </Card>
      </div>
    </>
  )
}
