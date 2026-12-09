import { Notice, PageHead, Table, btn, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import FieldMessages from '@/components/admin/kit/FieldMessages'
import { saveEstimateRatiosAction } from '@/lib/actions/work-items'
import { requireStaff } from '@/lib/auth'
import { getLots } from '@/lib/estimates'
import { ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { RATIO_RULE } from '@/lib/input-rules'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return {
    title: getDict(toLocale((await params).locale)).metres.estimative.ratiosTitle,
  }
}

const decimal = (v: number | null): string => (v === null ? '' : String(Number(v)).replace('.', ','))

/**
 * «نسب الديفي التقديري» (29/11/2026، صاحب المشروع: «من دار مرجع 120 م²»، والنسب تتبدّل من الإدارة): لكلّ بند قدّاش للمتر
 * المربّع المبني، ولّا كمّية ثابتة للمشروع. منها يتعمّر الديفي التقديري («اعمل ديفي تقديري» في المطلب).
 */
export default async function EstimateRatiosPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; row?: string }>
}) {
  const { locale: rawLocale } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const e = t.metres.estimative
  const b = t.metres.table
  await requireStaff(locale, 'rates.workitems')
  const [lots, { data: items }, { data: ratioData }] = await Promise.all([
    getLots(),
    sb().from('work_items').select('id, code, work_category_id, name_ar, name_fr, unit').eq('is_active', true).order('sort'),
    sb().from('estimate_ratios').select('work_item_id, per_m2, fixed, basis'),
  ])
  const ratios = new Map(
    (
      (ratioData ?? []) as {
        work_item_id: string
        per_m2: number | null
        fixed: number | null
        basis: string | null
      }[]
    ).map((r) => [r.work_item_id, r]),
  )
  const units = b.unitsShort as Record<string, string>
  const lotOrder = new Map(lots.map((l, i) => [l.id, i]))
  const rows = (
    (items ?? []) as {
      id: string
      code: string
      work_category_id: string
      name_ar: string
      name_fr: string
      unit: string
    }[]
  )
    .map((w, i) => ({ w, i }))
    .sort((x, y) => (lotOrder.get(x.w.work_category_id) ?? 0) - (lotOrder.get(y.w.work_category_id) ?? 0) || x.i - y.i)
    .map(({ w }) => w)
  // compact (manager 09/12/2026, «admin compact»): the items in one box that scrolls, what they mean at its top; «save» the
  // one action on the title row, always in sight (it submits the form below by its id). Back to the work items: the
  // shell's own crumb and arrow
  const FORM = 'ratios-form'
  const row = sp.row?.slice(0, 20)
  const rowText = t.err.ratio_invalid_row.split('{row}')
  const cols: Col[] = [
    { key: 'item', label: b.item, phone: 'title' },
    { key: 'unit', label: b.unit, phone: 'meta', width: '7rem' },
    { key: 'perM2', label: e.perM2, phone: 'meta', width: '9rem' },
    { key: 'fixed', label: e.fixed, phone: 'meta', width: '8rem' },
    { key: 'basis', label: e.basis, phone: 'meta', width: '10rem' },
  ]
  const tableRows = rows.map((w) => {
    const r = ratios.get(w.id)
    return {
      key: w.id,
      cells: {
        item: (
          <span id={`ratio-${w.code}`}>
            <input type="hidden" name="item" value={w.id} />
            <span className="block font-semibold">{nameOf(locale, w)}</span>
            <span className="num text-xs font-normal text-muted">{ltr(w.code)}</span>
          </span>
        ),
        unit: <span className="whitespace-nowrap">{units[w.unit] ?? w.unit}</span>,
        perM2: (
          <input
            name={`r_${w.id}`}
            inputMode="decimal"
            pattern={RATIO_RULE}
            dir="ltr"
            defaultValue={decimal(r?.per_m2 ?? null)}
            placeholder="—"
            aria-label={`${e.perM2} — ${w.code}`}
            className="ui-input num w-28 text-center"
          />
        ),
        fixed: (
          <input
            name={`f_${w.id}`}
            inputMode="decimal"
            pattern={RATIO_RULE}
            dir="ltr"
            defaultValue={decimal(r?.fixed ?? null)}
            placeholder="—"
            aria-label={`${e.fixed} — ${w.code}`}
            className="ui-input num w-24 text-center"
          />
        ),
        basis: <span className="text-xs text-muted">{r?.basis ?? '—'}</span>,
      },
    }
  })

  return (
    <>
      <PageHead
        title={e.ratiosTitle}
        action={
          <button id="ratios-save" type="submit" form={FORM} className={btn('gold', 'sm')}>
            {e.saveRatios}
          </button>
        }
      />
      {/* a refused ratio names its row (manager 09/12, sweep finding 5); a bad box is caught on the page first */}
      {sp.err === 'ratio_invalid' && row ? (
        <p className="ak-notice ak-notice--bad" role="alert">
          {rowText[0]}
          {ltr(row)}
          {rowText[1]}
        </p>
      ) : (
        <Notice ok={sp.ok} err={sp.err} t={t} />
      )}
      <form id={FORM} action={saveEstimateRatiosAction}>
        <input type="hidden" name="locale" value={locale} />
        <FieldMessages messages={{}} fallback={t.err.ratio_invalid} />
        <Fit className="ak-fit--card" label={e.ratiosTitle}>
          <p className="aa-box-note">{e.ratiosLede}</p>
          <Table cols={cols} rows={tableRows} caption={e.ratiosTitle} />
        </Fit>
      </form>
    </>
  )
}
