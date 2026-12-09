import Link from 'next/link'
import { PriceStatusPill, PriceTag } from '@/components/price'
import { Empty, btnDanger, btnPrimary, btnSmall } from '@/components/ui'
import { Notice, PageHead, Table, type Col, type Row } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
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
    sb().from('material_prices').select(FIELDS).eq('price_type', 'fournisseur').eq('status', 'pending').order('proposed_at').limit(200),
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
    code
      ? nameOf(
          locale,
          governorates.find((g) => g.code === code),
        )
      : t.common.national

  // one screen (manager 09/12, «admin compact»): no lede; the offers waiting and the last decisions in ONE box that
  // scrolls, a link to each under the title; on a phone each row is a card (no sideways scrolling)
  const queueCols: Col[] = [
    { key: 'material', label: t.prices.material, phone: 'title' },
    { key: 'supplier', label: t.prices.supplier, phone: 'sub' },
    { key: 'amount', label: t.prices.amount, phone: 'meta' },
    { key: 'reference', label: t.prices.currentReference, phone: 'meta' },
    { key: 'zone', label: t.prices.zone, phone: 'meta' },
    { key: 'transport', label: t.prices.transport, phone: 'meta' },
    { key: 'date', label: t.common.date, phone: 'meta' },
  ]
  const queueRows: Row[] = pending.map((o) => {
    const ref = refFor(o)
    const gap = gapToReference(o, ref)
    return {
      key: o.id,
      cells: {
        material: (
          <>
            <Link
              href={`/${locale}/admin/materiaux/${o.material_id}`}
              className="font-semibold text-brand underline-offset-4 hover:underline"
            >
              {nameOf(locale, o.materials)}
            </Link>
            <span className="block text-xs text-faint">{o.materials ? ltr(o.materials.ref) : ''}</span>
          </>
        ),
        supplier: (
          <>
            {o.supplier_id ? (
              <Link href={`/${locale}/admin/fournisseurs/${o.supplier_id}`} className="underline-offset-4 hover:underline">
                {o.suppliers?.company_name ?? '—'}
              </Link>
            ) : (
              '—'
            )}
            {o.note && <span className="block text-xs text-muted">{o.note}</span>}
          </>
        ),
        amount: (
          <>
            <PriceTag amount={o.amount} unit={o.unit_code} tax={o.tax_mode} locale={locale} units={units} strong />
            {o.valid_to && (
              <span className="block text-xs text-muted">
                {t.prices.validTo} {formatDate(o.valid_to)}
              </span>
            )}
          </>
        ),
        reference: ref ? (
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
        ),
        zone: <span className="text-muted">{govName(o.governorate_code)}</span>,
        transport: (
          <span className="text-muted">
            {o.transport_included
              ? t.prices.transportIncluded
              : o.transport_cost !== null
                ? `${t.prices.transportCost}: ${formatNumber(o.transport_cost, 3)}`
                : t.prices.transportExtra}
          </span>
        ),
        date: <span className="text-xs text-muted">{formatDate(o.proposed_at)}</span>,
      },
      actions: canDecide ? (
        <form action={decidePriceAction} className="flex min-w-64 flex-wrap items-center gap-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="price_id" value={o.id} />
          <input type="hidden" name="back" value={here} />
          <input name="note" aria-label={t.prices.decisionNote} placeholder={t.prices.decisionNote} className="ui-input min-w-36 flex-1" />
          <button type="submit" name="decision" value="validate" className={`${btnPrimary} ${btnSmall}`}>
            {t.prices.validate}
          </button>
          <button type="submit" name="decision" value="refuse" className={`${btnDanger} ${btnSmall}`}>
            {t.prices.refuse}
          </button>
        </form>
      ) : undefined,
    }
  })

  const recentCols: Col[] = [
    { key: 'material', label: t.prices.material, phone: 'title' },
    { key: 'supplier', label: t.prices.supplier, phone: 'sub' },
    { key: 'amount', label: t.prices.amount, phone: 'meta' },
    { key: 'status', label: t.common.status, phone: 'meta' },
    { key: 'note', label: t.prices.decisionNote, phone: 'meta' },
    { key: 'date', label: t.common.date, phone: 'meta' },
  ]
  const recentRows: Row[] = recent.map((o) => ({
    key: o.id,
    cells: {
      material: (
        <Link href={`/${locale}/admin/materiaux/${o.material_id}`} className="text-brand underline-offset-4 hover:underline">
          {nameOf(locale, o.materials)}
        </Link>
      ),
      supplier: o.suppliers?.company_name ?? '—',
      amount: <PriceTag amount={o.amount} unit={o.unit_code} tax={o.tax_mode} locale={locale} units={units} />,
      status: (
        <>
          <PriceStatusPill status={o.status} t={t} />
          {o.decider && (
            <span className="mt-0.5 block text-xs text-faint">
              {t.common.by} {o.decider.full_name}
            </span>
          )}
        </>
      ),
      note: <span className="text-xs text-muted">{o.decision_note ?? ''}</span>,
      date: <span className="text-xs text-muted">{formatDate(o.decided_at)}</span>,
    },
  }))

  const jumps = [
    { href: '#prix-queue', label: t.prices.queueTitle, count: pending.length },
    { href: '#prix-recent', label: t.prices.recentTitle, count: recent.length },
  ]

  return (
    <>
      <PageHead title={t.prices.title}>
        <nav className="ak-chips" aria-label={t.prices.title}>
          <ul>
            {jumps.map((j) => (
              <li key={j.href}>
                <a href={j.href} className="ak-chip">
                  {j.label}
                  <span className="num"> ({formatNumber(j.count)})</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />

      <Fit className="ak-fit--card aa-panes" label={t.prices.title}>
        <section id="prix-queue" aria-label={t.prices.queueTitle}>
          <h2 className="aa-pane-h">{t.prices.queueTitle}</h2>
          <p className="aa-pane-hint aa-pane-hint--first">
            {t.prices.offersNote}
            {canDecide && pending.length > 0 && <> {t.prices.decisionNoteHint}</>}
          </p>
          <Table
            cols={queueCols}
            rows={queueRows}
            caption={t.prices.queueTitle}
            actionsLabel={canDecide ? t.common.actions : undefined}
            empty={<Empty>{t.prices.queueEmpty}</Empty>}
          />
        </section>

        <section id="prix-recent" aria-label={t.prices.recentTitle}>
          <h2 className="aa-pane-h">{t.prices.recentTitle}</h2>
          <Table cols={recentCols} rows={recentRows} caption={t.prices.recentTitle} empty={<Empty>{t.prices.recentEmpty}</Empty>} />
        </section>
      </Fit>
    </>
  )
}
