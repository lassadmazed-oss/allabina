import { Card, Empty, Field, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { formatNumber } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { Category, Governorate } from '@/lib/queries'

/**
 * أصناف المزوّد ومناطق تسليمه (§2.3 و§4.1) — نفس الواجهة في الإدارة وفي
 * فضاء المزوّد. العمليات تُعطى من الصفحة: كلّ فضاء بعملياته وفحصه.
 */

type Action = (form: FormData) => Promise<void>

export type ScopeZone = { governorate_code: string; delivery_days: number | null; transport_note: string | null }

export default function SupplierScope({
  locale,
  t,
  families,
  governorates,
  categoryIds,
  zones,
  editable,
  supplierId,
  actions,
  labels,
}: {
  locale: Locale
  t: Dict
  /** العائلات الرئيسية المفعَّلة */
  families: Category[]
  governorates: Governorate[]
  categoryIds: string[]
  zones: ScopeZone[]
  editable: boolean
  /** للإدارة فقط: المزوّد المعنيّ. في فضاء المزوّد يأتي من الجلسة، لا من النموذج. */
  supplierId?: string
  actions: { saveCategories: Action; saveZone: Action; removeZone: Action }
  labels: { categories: string; categoriesHint: string; zones: string; zonesHint: string }
}) {
  const picked = new Set(categoryIds)
  const governorate = (code: string) => governorates.find((g) => g.code === code)
  const free = governorates.filter((g) => !zones.some((z) => z.governorate_code === g.code))

  const Hidden = () => (
    <>
      <input type="hidden" name="locale" value={locale} />
      {supplierId && <input type="hidden" name="id" value={supplierId} />}
    </>
  )

  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-2">
      <Card title={labels.categories} hint={labels.categoriesHint}>
        {editable ? (
          <form action={actions.saveCategories} className="grid gap-3">
            <Hidden />
            <div className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
              {families.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="categories" value={c.id} defaultChecked={picked.has(c.id)} className="size-4 accent-[#0e3a5b]" />
                  {nameOf(locale, c)}
                </label>
              ))}
            </div>
            <div>
              <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                {t.common.save}
              </button>
            </div>
          </form>
        ) : picked.size === 0 ? (
          <Empty>{t.suppliers.noCategories}</Empty>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {families
              .filter((c) => picked.has(c.id))
              .map((c) => (
                <Pill key={c.id} tone="blue">
                  {nameOf(locale, c)}
                </Pill>
              ))}
          </div>
        )}
      </Card>

      <Card title={labels.zones} hint={labels.zonesHint}>
        {zones.length === 0 ? (
          <Empty>{t.suppliers.noZones}</Empty>
        ) : (
          <ul className="grid gap-2">
            {zones.map((z) => (
              <li key={z.governorate_code} className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
                <span className="min-w-0">
                  <span className="font-semibold">{nameOf(locale, governorate(z.governorate_code))}</span>
                  {z.delivery_days !== null && (
                    <span className="num ms-2 text-sm text-muted">
                      {formatNumber(z.delivery_days)} {t.prices.days}
                    </span>
                  )}
                  {z.transport_note && <span className="block text-xs text-muted">{z.transport_note}</span>}
                </span>
                {editable && (
                  <form action={actions.removeZone}>
                    <Hidden />
                    <input type="hidden" name="governorate_code" value={z.governorate_code} />
                    <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                      {t.common.remove}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}

        {editable && free.length > 0 && (
          <form action={actions.saveZone} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
            <Hidden />
            <Field label={t.suppliers.governorate}>
              <select id="zone-gov" name="governorate_code" required defaultValue="" className={inputCls}>
                <option value="" disabled>
                  —
                </option>
                {free.map((g) => (
                  <option key={g.code} value={g.code}>
                    {nameOf(locale, g)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.suppliers.deliveryDays} optional={t.common.optional}>
              <input id="zone-days" name="delivery_days" type="number" min={0} max={365} dir="ltr" className={inputCls} />
            </Field>
            <div className="sm:col-span-2">
              <Field label={t.suppliers.transportNote} optional={t.common.optional}>
                <input id="zone-note" name="transport_note" maxLength={160} className={inputCls} />
              </Field>
            </div>
            <div>
              <button type="submit" className={btnPrimary}>
                {t.suppliers.addZone}
              </button>
            </div>
          </form>
        )}
      </Card>
    </div>
  )
}
