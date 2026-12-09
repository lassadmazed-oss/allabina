import Link from 'next/link'
import { FoldOrCard } from '@/components/SiteDay'
import { Empty, Pill, btnPrimary, type Tone } from '@/components/ui'
import { formatDate, formatQuantity, ltr } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { SiteArrival, SiteOrder } from '@/lib/site-day-queries'

/**
 * استلام السلعة من صفحة الحضيرة (25/11/2026) — «باهي كمّل استلام السلعة من صفحة الحضيرة».
 * ما يراه الميدان من الطلبية: المزوّد، السلعة، وكم بقي يصل. **لا ثمن ولا مبلغ** هنا ولا في القراءة التي
 * تغذّي هذه البطاقة (lib/site-day-queries.ts · SITE_ORDER).
 */

export const ORDER_TONE: Record<string, Tone> = { sent: 'amber', partially_received: 'blue', received: 'green' }

/** في صفحة الحضيرة: ما ينتظر الوصول، وزرّ «سجّل الاستلام» لمن أُعطيه (يفتح شاشته)، ثمّ آخر ما وصل */
export function IncomingGoodsCard({
  orders,
  arrivals,
  canReceive,
  site,
  today,
  unitName,
  locale,
  t,
  fold = false,
}: {
  orders: SiteOrder[]
  arrivals: SiteArrival[]
  canReceive: boolean
  /** عنوان صفحة الحضيرة */
  site: string
  today: string
  unitName: (code: string) => string
  locale: Locale
  t: Dict
  /** the worksite page: one line with the count (admin compact, 09/12) */
  fold?: boolean
}) {
  const g = t.chantier.goods
  return (
    <FoldOrCard fold={fold} id="site-goods" title={g.title} hint={g.hint} count={orders.length}>
      <div id="livraisons" className="scroll-mt-4">
        {orders.length === 0 ? (
          <Empty>{g.none}</Empty>
        ) : (
          <ul className="grid gap-3">
            {orders.map((o) => (
              <li key={o.id} className="grid gap-3 rounded-lg border border-line p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block text-base font-bold break-words text-brand">{o.supplier}</span>
                    <span className="text-xs text-muted">
                      <span className="num">{ltr(o.ref)}</span>
                      {o.expected_date ? ` · ${g.expected}: ` : ''}
                      {o.expected_date ? formatDate(o.expected_date) : ''}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    {o.expected_date !== null && o.expected_date < today && <Pill tone="red">{g.late}</Pill>}
                    <Pill tone={ORDER_TONE[o.status] ?? 'gray'}>{(g.status as Record<string, string>)[o.status] ?? o.status}</Pill>
                  </span>
                </div>
                <ul className="grid gap-1.5">
                  {o.lines
                    .filter((l) => l.remaining > 0)
                    .map((l) => (
                      <li key={l.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 rounded-md bg-canvas px-3 py-2 text-sm">
                        <span className="min-w-0 font-semibold break-words text-ink">{nameOf(locale, l.material)}</span>
                        <span className="text-ink-soft">
                          {g.remaining}: <span className="num font-bold text-ink">{formatQuantity(l.remaining)}</span> {unitName(l.unit_code)}
                          {l.received > 0 && (
                            <span className="text-xs text-muted">
                              {' '}
                              · {g.ordered}: <span className="num">{formatQuantity(l.ordered)}</span>
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                </ul>
                {canReceive && (
                  <div>
                    <Link href={`${site}/reception/${o.id}`} className={`${btnPrimary} min-h-12 w-full text-base sm:w-auto sm:px-8`}>
                      {g.receive}
                    </Link>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {arrivals.length > 0 && (
          <div className="mt-4 border-t border-line pt-4">
            <h3 className="mb-2 text-sm font-bold text-brand">{g.recentTitle}</h3>
            <ul id="arrivages" className="grid gap-2">
              {arrivals.map((a) => {
                const body = (
                  <>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold break-words text-ink">{a.supplier}</span>
                      <span className="text-xs text-muted">
                        <span className="num">{ltr(a.ref)}</span> · <span className="num">{ltr(a.order_ref)}</span>
                        {a.receiver ? ` · ${g.by} ${a.receiver}` : ''}
                      </span>
                    </span>
                    <span className="text-xs text-muted">{formatDate(a.received_on)}</span>
                  </>
                )
                const row = 'flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-line px-3 py-2.5'
                return (
                  <li key={a.id}>
                    {canReceive ? (
                      <Link href={`${site}/reception/${a.order_id}`} className={`${row} transition hover:border-brand`}>
                        {body}
                      </Link>
                    ) : (
                      <div className={row}>{body}</div>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>
    </FoldOrCard>
  )
}
