import Link from 'next/link'
import { Card, Flash, PageHeader, btnGhost, btnPrimary } from '@/components/ui'
import { saveEstimateRatiosAction } from '@/lib/actions/work-items'
import { requireStaff } from '@/lib/auth'
import { getLots } from '@/lib/estimates'
import { ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).metres.estimative.ratiosTitle }
}

const decimal = (v: number | null): string => (v === null ? '' : String(Number(v)).replace('.', ','))

/**
 * «نسب الديفي التقديري» (29/11/2026، صاحب المشروع: «من دار مرجع 120 م²»، والنسب تتبدّل من الإدارة): لكلّ بند قدّاش للمتر
 * المربّع المبني، ولّا كمّية ثابتة للمشروع. منها يتعمّر الديفي التقديري («اعمل ديفي تقديري» في المطلب).
 */
export default async function EstimateRatiosPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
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
  const ratios = new Map(((ratioData ?? []) as { work_item_id: string; per_m2: number | null; fixed: number | null; basis: string | null }[]).map((r) => [r.work_item_id, r]))
  const units = b.unitsShort as Record<string, string>
  const lotOrder = new Map(lots.map((l, i) => [l.id, i]))
  const rows = ((items ?? []) as { id: string; code: string; work_category_id: string; name_ar: string; name_fr: string; unit: string }[])
    .map((w, i) => ({ w, i }))
    .sort((x, y) => (lotOrder.get(x.w.work_category_id) ?? 0) - (lotOrder.get(y.w.work_category_id) ?? 0) || x.i - y.i)
    .map(({ w }) => w)
  const th = 'px-3 py-2 text-start text-xs font-bold text-muted'
  const td = 'px-3 py-2 align-middle'

  return (
    <>
      <PageHeader
        title={e.ratiosTitle}
        lede={e.ratiosLede}
        action={
          <Link href={`/${locale}/admin/postes`} className={btnGhost}>
            {t.nav.workItems}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <Card>
        <form action={saveEstimateRatiosAction} className="overflow-x-auto">
          <input type="hidden" name="locale" value={locale} />
          <table className="w-full min-w-[44rem] border-collapse">
            <thead className="bg-canvas">
              <tr>
                <th className={th}>{b.item}</th>
                <th className={th}>{b.unit}</th>
                <th className={th}>{e.perM2}</th>
                <th className={th}>{e.fixed}</th>
                <th className={th}>{e.basis}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((w) => {
                const r = ratios.get(w.id)
                return (
                  <tr key={w.id} id={`ratio-${w.code}`} className="border-t border-line">
                    <td className={td}>
                      <input type="hidden" name="item" value={w.id} />
                      <span className="block font-semibold">{nameOf(locale, w)}</span>
                      <span className="num text-xs text-muted">{ltr(w.code)}</span>
                    </td>
                    <td className={`${td} whitespace-nowrap text-sm`}>{units[w.unit] ?? w.unit}</td>
                    <td className={td}>
                      <input name={`r_${w.id}`} inputMode="decimal" dir="ltr" defaultValue={decimal(r?.per_m2 ?? null)} placeholder="—" aria-label={`${e.perM2} — ${w.code}`} className="ui-input num w-28 text-center" />
                    </td>
                    <td className={td}>
                      <input name={`f_${w.id}`} inputMode="decimal" dir="ltr" defaultValue={decimal(r?.fixed ?? null)} placeholder="—" aria-label={`${e.fixed} — ${w.code}`} className="ui-input num w-24 text-center" />
                    </td>
                    <td className={`${td} text-xs text-muted`}>{r?.basis ?? '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="mt-4">
            <button id="ratios-save" type="submit" className={btnPrimary}>
              {e.saveRatios}
            </button>
          </div>
        </form>
      </Card>
    </>
  )
}
