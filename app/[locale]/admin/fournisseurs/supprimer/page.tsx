import Link from 'next/link'
import SelectAll from '@/components/SelectAll'
import { Card, Empty, Flash, PageHeader, btnDanger, btnGhost, btnPrimary } from '@/components/ui'
import { trashPartnersAction } from '@/lib/actions/corbeille'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale, type Dict } from '@/lib/i18n'
import { getFootprints, getPartnersByIds, getPartnersToPick, idsOf, isExample, type PartnerRow } from '@/lib/partner-trash'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).trash.partners.pickTitle }
}

const tradeOf = (t: Dict, trade: string | null) => (trade ? ((t.partners.trades as Record<string, string>)[trade] ?? trade) : '')

/**
 * «احذف شركاء» (09/12/2026، Saif: «نحب accès باش نفسخ الشركاء … فما حوايج دي تيست»): كلّ الشركاء في جدول بخانات، تعلّم
 * اللي تحبّ و«كمّل» ← شاشة التأكيد (?ids=…) ← «حطّهم في السلّة». من ملفّ الشريك، «احذف الشريك» يحلّ نفس الشاشة بيه وحدو.
 * لمن عندو suppliers.delete برك.
 */
export default async function PickPartnersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ids?: string | string[]; err?: string }>
}) {
  const { locale: rawLocale } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const x = t.trash.partners
  await requireStaff(locale, 'suppliers.delete')
  const here = `/${locale}/admin/fournisseurs/supprimer`
  const ids = idsOf(sp.ids)

  const nameCell = (p: PartnerRow) => (
    <>
      <Link href={`/${locale}/admin/fournisseurs/${p.id}`} className="font-semibold text-ink hover:underline">
        {p.company_name}
      </Link>
      {isExample(p.company_name) ? <span className="ms-2 rounded bg-line px-1.5 text-[11px] text-muted">{x.example}</span> : null}
    </>
  )
  const statusOf = (s: string) => (t.suppliers.status as Record<string, string>)[s] ?? s

  // ── التأكيد: الشركاء المختارين ──
  if (ids.length > 0) {
    const chosen = (await getPartnersByIds(ids)).filter((p) => !p.deleted_at)
    const prints = await getFootprints(chosen.map((p) => p.id))
    return (
      <>
        <PageHeader title={x.confirmTitle} lede={x.confirmLede} />
        <Flash err={sp.err} t={t} />
        <Card>
          {chosen.length === 0 ? (
            <Empty>{x.none}</Empty>
          ) : (
            <div className="table-wrap">
              <table id="trash-partners-confirm">
                <thead>
                  <tr>
                    <th className="ui-th">{x.colName}</th>
                    <th className="ui-th">{x.colTrade}</th>
                    <th className="ui-th">{x.colAccount}</th>
                    <th className="ui-th">{x.counts.articles}</th>
                    <th className="ui-th">{x.counts.photos}</th>
                    <th className="ui-th">{x.counts.invoices}</th>
                  </tr>
                </thead>
                <tbody>
                  {chosen.map((p) => {
                    const c = prints.get(p.id)?.counts
                    return (
                      <tr key={p.id} id={`pick-${p.ref}`}>
                        <td className="ui-td">
                          {nameCell(p)} <span className="num text-xs text-muted">{ltr(p.ref)}</span>
                        </td>
                        <td className="ui-td text-sm">{tradeOf(t, p.trade)}</td>
                        <td className="ui-td text-sm">{x.kind[p.account]}</td>
                        <td className="ui-td num">{formatNumber(c?.articles ?? 0)}</td>
                        <td className="ui-td num">{formatNumber(c?.photos ?? 0)}</td>
                        <td className="ui-td num">{formatNumber(c?.invoices ?? 0)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <form action={trashPartnersAction} className="mt-5 flex flex-wrap gap-2">
            <input type="hidden" name="locale" value={locale} />
            {chosen.map((p) => (
              <input key={p.id} type="hidden" name="ids" value={p.id} />
            ))}
            {chosen.length > 0 ? (
              <button id="trash-partners-confirm-btn" type="submit" className={btnDanger}>
                {x.toTrash} · <span className="num">{formatNumber(chosen.length)}</span>
              </button>
            ) : null}
            <Link href={here} className={btnGhost}>
              {t.trash.cancel}
            </Link>
          </form>
        </Card>
      </>
    )
  }

  // ── الاختيار: كلّ الشركاء اللي موش في السلّة ──
  const partners = await getPartnersToPick()
  return (
    <>
      <PageHeader title={x.pickTitle} lede={x.pickLede} />
      <Flash err={sp.err} t={t} />
      <Card>
        {partners.length === 0 ? (
          <Empty>{x.none}</Empty>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <SelectAll form="pick-partners" name="ids" label={x.all} />
              <span className="text-xs text-muted">
                <span className="num">{formatNumber(partners.length)}</span>
              </span>
            </div>
            <div className="table-wrap">
              <table id="pick-partners-table">
                <thead>
                  <tr>
                    <th className="ui-th" aria-label={x.all} />
                    <th className="ui-th">{x.colName}</th>
                    <th className="ui-th">{x.colRef}</th>
                    <th className="ui-th">{x.colTrade}</th>
                    <th className="ui-th">{x.colStatus}</th>
                    <th className="ui-th">{x.colAccount}</th>
                    <th className="ui-th">{x.colDate}</th>
                  </tr>
                </thead>
                <tbody>
                  {partners.map((p) => (
                    <tr key={p.id} id={`pick-${p.ref}`}>
                      <td className="ui-td">
                        <input type="checkbox" name="ids" value={p.id} form="pick-partners" aria-label={p.company_name} className="size-4" />
                      </td>
                      <td className="ui-td">{nameCell(p)}</td>
                      <td className="ui-td num text-xs">{ltr(p.ref)}</td>
                      <td className="ui-td text-sm">{tradeOf(t, p.trade)}</td>
                      <td className="ui-td text-sm">{statusOf(p.status)}</td>
                      <td className="ui-td text-sm">{x.kind[p.account]}</td>
                      <td className="ui-td num text-xs">{formatDate(p.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <form id="pick-partners" method="get" action={here} className="mt-5 flex flex-wrap gap-2">
          {partners.length > 0 ? (
            <button id="pick-partners-next" type="submit" className={btnPrimary}>
              {x.next}
            </button>
          ) : null}
          <Link href={`/${locale}/admin/corbeille`} className={btnGhost}>
            {t.trash.title}
          </Link>
        </form>
      </Card>
    </>
  )
}
