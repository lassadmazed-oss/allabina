import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { Pill, btnGhost, btnSmall } from '@/components/ui'
import { MoreItem, Notice, PageHead, Table, btn, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { togglePriceWatchAction } from '@/lib/actions/hasiba'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { formatMoney, formatNumber, isolateNumbers } from '@/lib/format'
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
  // speed (11/12/2026): the page's reads need no session: they start with the session check (a refused session drops them)
  const reads = started(Promise.all([getPriceWatchAll(), getReferential(), getUnits()]))
  await requireStaff(locale, 'prices.manage')
  const [rows, referential, units] = await reads
  const unitName = (code: string) => {
    const u = units.find((x) => x.code === code)
    return u ? (locale === 'fr' ? u.name_fr : u.name_ar) : code
  }
  const fr = locale === 'fr'
  const priced = referential.filter((r) => r.price).length

  // compact (owner 08/12/2026, «admin compact»): no lede; the four public sections and the reference list in ONE box that
  // scrolls, a line of links under the title to each with its count; the public page behind «⋯». The saves come back to
  // #prix-<section> (lib/actions/hasiba.ts): the box scrolls to it
  const cols: Col[] = [
    { key: 'name', label: t.prix.cols.name, phone: 'title' },
    { key: 'sort', label: w.sort, phone: 'hide', num: true, width: '5rem' },
    { key: 'unit', label: t.prix.cols.unit, phone: 'meta' },
    { key: 'price', label: t.prix.cols.price, phone: 'meta' },
    { key: 'note', label: t.prix.cols.note, phone: 'sub' },
  ]
  const refCols: Col[] = [
    { key: 'material', label: w.material, phone: 'title' },
    { key: 'n', label: 'N°', phone: 'hide', num: true, width: '4rem' },
    { key: 'price', label: w.refPrice, phone: 'meta' },
  ]
  const jumps = [
    ...PRICE_WATCH_CATS.map((cat) => ({ href: `#prix-${cat}`, label: t.prix.cats[cat], count: rows.filter((r) => r.cat === cat).length })),
    { href: '#prix-referentiel', label: w.refTitle, count: referential.length },
  ]

  return (
    <>
      <PageHead
        title={w.title}
        action={
          <Link href={`/${locale}/admin/prix-marche/nouveau`} className={btn('gold', 'sm')}>
            {w.add}
          </Link>
        }
        more={<MoreItem href={`/${locale}/prix`} ai="wallet" label={t.prix.title} />}
        moreLabel={t.v4admin.more}
        closeLabel={t.v4admin.close}
        moreId="price-watch-more"
      >
        <nav className="ak-chips" aria-label={w.title}>
          <ul>
            {jumps.map((j) => (
              <li key={j.href}>
                <a href={j.href} className="ak-chip">
                  {j.label} <span className="num">({formatNumber(j.count)})</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />

      <Fit className="ak-fit--card aa-panes" label={w.title}>
        {PRICE_WATCH_CATS.map((cat) => {
          const list = rows.filter((r) => r.cat === cat)
          return (
            <section key={cat} id={`prix-${cat}`} aria-label={t.prix.cats[cat]}>
              <h2 className="aa-pane-h">{t.prix.cats[cat]}</h2>
              <Table
                cols={cols}
                caption={t.prix.cats[cat]}
                actionsLabel={t.common.actions}
                empty={<p className="aa-pane-hint">{t.prix.empty}</p>}
                rows={list.map((r) => ({
                  key: r.id,
                  tone: r.is_active ? undefined : ('dim' as const),
                  cells: {
                    sort: r.sort,
                    name: (
                      <>
                        <span className="font-semibold">{isolateNumbers(fr ? (r.name_fr ?? r.name_ar) : r.name_ar)}</span>
                        {!r.is_active && (
                          <span className="ms-2">
                            <Pill tone="gray">{w.hidden}</Pill>
                          </span>
                        )}
                      </>
                    ),
                    unit: isolateNumbers((fr ? r.unit_fr : r.unit_ar) ?? ''),
                    price: <span className="font-bold">{isolateNumbers(fr ? (r.price_fr ?? r.price_ar) : r.price_ar)}</span>,
                    note: <span className="text-xs">{isolateNumbers((fr ? r.note_fr : r.note_ar) ?? '')}</span>,
                  },
                  actions: (
                    <span className="flex flex-wrap gap-2">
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
                    </span>
                  ),
                }))}
              />
            </section>
          )
        })}

        <section id="prix-referentiel" aria-label={w.refTitle}>
          <h2 className="aa-pane-h">{w.refTitle}</h2>
          <p className="aa-pane-hint">
            {w.refLede}{' '}
            <span className="text-ink-soft">
              <span className="num font-bold">{referential.length}</span> · {w.refPrice}: <span className="num font-bold">{priced}</span> ·{' '}
              <Link href={`/${locale}/admin/materiaux`} className="font-semibold text-brand underline-offset-4 hover:underline">
                {w.refOpen}
              </Link>
            </span>
          </p>
          <Table
            cols={refCols}
            caption={w.refTitle}
            rows={referential.map((m) => ({
              key: m.material_id,
              href: `/${locale}/admin/materiaux/${m.material_id}`,
              cells: {
                n: m.n,
                material: (
                  <>
                    {fr ? m.name_fr : m.name_ar}
                    <span className="ms-2 text-xs font-normal text-muted" dir="ltr">
                      {m.ref}
                    </span>
                  </>
                ),
                price: m.price ? (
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
                ),
              },
            }))}
          />
        </section>
      </Fit>
    </>
  )
}
