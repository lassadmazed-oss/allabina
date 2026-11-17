import Link from 'next/link'
import { PriceStatusPill, PriceTag } from '@/components/price'
import { Card, Empty, Flash, PageHeader, btnDanger, btnPrimary, btnSmall, inputCls, tdCls, thCls } from '@/components/ui'
import { decidePriceAction } from '@/lib/actions/prices'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { gapToReference } from '@/lib/prices'
import { getGovernorates, getUnits } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).prices.title }
}

type Offer = {
  id: string
  material_id: string
  supplier_id: string | null
  governorate_code: string | null
  unit_code: string
  amount: number
  tax_mode: string
  transport_included: boolean
  transport_cost: number | null
  valid_to: string | null
  status: string
  note: string | null
  proposed_at: string
  decided_at: string | null
  decision_note: string | null
  materials: { ref: string; name_ar: string; name_fr: string } | null
  suppliers: { company_name: string; ref: string } | null
  decider?: { full_name: string } | null
}

type Reference = { material_id: string; governorate_code: string | null; amount: number; unit_code: string; tax_mode: string }

const FIELDS =
  'id, material_id, supplier_id, governorate_code, unit_code, amount, tax_mode, transport_included, transport_cost, valid_to, status, note, proposed_at, decided_at, decision_note, materials(ref, name_ar, name_fr), suppliers(company_name, ref)'

/**
 * طابور الأسعار — §3.5 و§4.2: كلّ عرض مزوّد يمرّ من هنا قبل أن يُعتمَد.
 * الأقدم أوّلاً: من انتظر أكثر يُجاب قبل غيره.
 */
export default async function PricesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'prices.read')
  const canDecide = session.permissions.has('prices.validate')
  const here = `/${locale}/admin/prix`

  const [{ data: pendingData }, { data: recentData }, units, governorates] = await Promise.all([
    sb()
      .from('material_prices')
      .select(FIELDS)
      .eq('price_type', 'fournisseur')
      .eq('status', 'pending')
      .order('proposed_at')
      .limit(200),
    sb()
      .from('material_prices')
      .select(`${FIELDS}, decider:users!material_prices_decided_by_fkey(full_name)`)
      .eq('price_type', 'fournisseur')
      .in('status', ['validated', 'refused'])
      .order('decided_at', { ascending: false })
      .limit(20),
    getUnits(),
    getGovernorates(),
  ])
  const pending = (pendingData ?? []) as unknown as Offer[]
  const recent = (recentData ?? []) as unknown as Offer[]

  const materialIds = [...new Set(pending.map((p) => p.material_id))]
  const { data: refData } = materialIds.length
    ? await sb()
        .from('material_prices')
        .select('material_id, governorate_code, amount, unit_code, tax_mode')
        .eq('is_reference', true)
        .in('material_id', materialIds)
    : { data: [] }
  const refs = (refData ?? []) as Reference[]
  // مرجعي الولاية إن وُجد، وإلّا الوطني
  const refFor = (o: Offer) =>
    refs.find((r) => r.material_id === o.material_id && r.governorate_code === o.governorate_code) ??
    refs.find((r) => r.material_id === o.material_id && r.governorate_code === null) ??
    null

  const govName = (code: string | null) =>
    code ? nameOf(locale, governorates.find((g) => g.code === code)) : t.common.national

  return (
    <>
      <PageHeader title={t.prices.title} lede={t.prices.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card title={t.prices.queueTitle} hint={t.prices.offersNote}>
        {pending.length === 0 ? (
          <Empty>{t.prices.queueEmpty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls}>{t.common.date}</th>
                  <th className={thCls}>{t.prices.material}</th>
                  <th className={thCls}>{t.prices.supplier}</th>
                  <th className={thCls}>{t.prices.amount}</th>
                  <th className={thCls}>{t.prices.currentReference}</th>
                  <th className={thCls}>{t.prices.zone}</th>
                  <th className={thCls}>{t.prices.transport}</th>
                  {canDecide && <th className={thCls}>{t.common.actions}</th>}
                </tr>
              </thead>
              <tbody>
                {pending.map((o) => {
                  const ref = refFor(o)
                  const gap = gapToReference(o, ref)
                  return (
                    <tr key={o.id}>
                      <td className={`${tdCls} text-xs text-muted`}>{formatDate(o.proposed_at)}</td>
                      <td className={tdCls}>
                        <Link href={`/${locale}/admin/materiaux/${o.material_id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                          {nameOf(locale, o.materials)}
                        </Link>
                        <span className="block text-xs text-faint">{o.materials ? ltr(o.materials.ref) : ''}</span>
                      </td>
                      <td className={tdCls}>
                        {o.supplier_id ? (
                          <Link href={`/${locale}/admin/fournisseurs/${o.supplier_id}`} className="underline-offset-4 hover:underline">
                            {o.suppliers?.company_name ?? '—'}
                          </Link>
                        ) : (
                          '—'
                        )}
                        {o.note && <span className="block text-xs text-muted">{o.note}</span>}
                      </td>
                      <td className={tdCls}>
                        <PriceTag amount={o.amount} unit={o.unit_code} tax={o.tax_mode} locale={locale} units={units} strong />
                        {o.valid_to && (
                          <span className="block text-xs text-muted">
                            {t.prices.validTo} {formatDate(o.valid_to)}
                          </span>
                        )}
                      </td>
                      <td className={tdCls}>
                        {ref ? (
                          <>
                            <PriceTag amount={ref.amount} unit={ref.unit_code} tax={ref.tax_mode} locale={locale} units={units} />
                            {gap !== null && (
                              <span className={`num block text-xs font-semibold ${gap > 0 ? 'text-warn' : 'text-ok'}`}>
                                {ltr(`${gap > 0 ? '+' : ''}${String(gap).replace('.', ',')} %`)}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-xs text-faint">{t.materials.noReference}</span>
                        )}
                      </td>
                      <td className={`${tdCls} text-muted`}>{govName(o.governorate_code)}</td>
                      <td className={`${tdCls} text-muted`}>
                        {o.transport_included
                          ? t.prices.transportIncluded
                          : o.transport_cost !== null
                            ? `${t.prices.transportCost}: ${formatNumber(o.transport_cost, 3)}`
                            : t.prices.transportExtra}
                      </td>
                      {canDecide && (
                        <td className={tdCls}>
                          <form action={decidePriceAction} className="grid min-w-52 gap-2">
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="price_id" value={o.id} />
                            <input type="hidden" name="back" value={here} />
                            <input name="note" aria-label={t.prices.decisionNote} placeholder={t.prices.decisionNote} className={inputCls} />
                            <div className="flex gap-2">
                              <button type="submit" name="decision" value="validate" className={`${btnPrimary} ${btnSmall}`}>
                                {t.prices.validate}
                              </button>
                              <button type="submit" name="decision" value="refuse" className={`${btnDanger} ${btnSmall}`}>
                                {t.prices.refuse}
                              </button>
                            </div>
                          </form>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {canDecide && pending.length > 0 && <p className="mt-3 text-xs text-faint">{t.prices.decisionNoteHint}</p>}
      </Card>

      <Card title={t.prices.recentTitle} className="mt-5">
        {recent.length === 0 ? (
          <Empty>{t.prices.recentEmpty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls}>{t.common.date}</th>
                  <th className={thCls}>{t.prices.material}</th>
                  <th className={thCls}>{t.prices.supplier}</th>
                  <th className={thCls}>{t.prices.amount}</th>
                  <th className={thCls}>{t.common.status}</th>
                  <th className={thCls}>{t.prices.decisionNote}</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((o) => (
                  <tr key={o.id}>
                    <td className={`${tdCls} text-xs text-muted`}>{formatDate(o.decided_at)}</td>
                    <td className={tdCls}>
                      <Link href={`/${locale}/admin/materiaux/${o.material_id}`} className="text-brand underline-offset-4 hover:underline">
                        {nameOf(locale, o.materials)}
                      </Link>
                    </td>
                    <td className={tdCls}>{o.suppliers?.company_name ?? '—'}</td>
                    <td className={tdCls}>
                      <PriceTag amount={o.amount} unit={o.unit_code} tax={o.tax_mode} locale={locale} units={units} />
                    </td>
                    <td className={tdCls}>
                      <PriceStatusPill status={o.status} t={t} />
                      {o.decider && (
                        <span className="mt-0.5 block text-xs text-faint">
                          {t.common.by} {o.decider.full_name}
                        </span>
                      )}
                    </td>
                    <td className={`${tdCls} text-xs text-muted`}>{o.decision_note ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
