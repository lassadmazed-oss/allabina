import { Field, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, type Tone } from '@/components/ui'
import AmountWords from '@/components/AmountWords'
import {
  addItemMaterialAction,
  confirmItemPricesAction,
  deleteItemAction,
  deleteItemMaterialAction,
  saveItemAction,
  saveItemMaterialAction,
} from '@/lib/actions/estimates'
import { itemTotals, laborAmount, lineAmount, orderedQuantity, supplyAmount, type VersionTotals } from '@/lib/calc'
import { LABOR_UNITS } from '@/lib/estimate-rules'
import type { ItemRow, Lot, MaterialRow } from '@/lib/estimates'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { installationOf } from '@/lib/choice-devis'
import { lineStatus } from '@/lib/price-status'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { Equipment, LaborCategory } from '@/lib/project-queries'
import type { Unit } from '@/lib/queries'

/**
 * قطع صفحة الديفي (§5.4، §5.5): بطاقة البند للتحضير، نفسها للقراءة،
 * وجدول المجاميع. كلّ مبلغ معروض محسوب بـlib/calc.ts — نفس الدالّة في
 * صفحة التحضير وفي نسخة الطباعة.
 */

/** «اختيار الحريف»: ثمن القطعة يوم بعث مشروعه */
const ORIGIN_TONE: Record<string, Tone> = { reference: 'gold', indicative: 'gray', manual: 'blue' }

const decimal = (n: number | null): string => (n === null ? '' : String(n).replace('.', ','))

/**
 * canConfirmPrices: عندو «يعتمد أسوام الديفي»؛ versionEditable: الإصدار مفتوح (حتّى لمن يقرا برك:
 * المالية تعتمد السوم بلا ما تحضّر الديفي)
 */
type Ctx = { locale: Locale; t: Dict; units: Unit[]; canConfirmPrices?: boolean; versionEditable?: boolean }

const STATUS_TONE: Record<string, Tone> = { confirmed: 'green', provisional: 'gold', missing: 'red' }

/**
 * حالة سوم السطر (26/11/2026): «كل بند عنده … مصدر السعر وتاريخه، وحالته: معتمد / مؤقت / ناقص».
 * اليد والسلعة كلّ وحدة بحالتها، ومن وين جا السوم ووقتاش؛ و«اعتمد السوم» لمن يعتمد الأسوام.
 */
function PriceStatusLine({ item, ctx }: { item: ItemRow; ctx: Ctx }) {
  const { locale, t } = ctx
  const ps = t.priceStatus
  const status = lineStatus(item)
  const parts = (
    [
      ['labor', ps.labor, item.labor_price_status],
      ['supply', ps.supply, item.supply_price_status],
    ] as const
  ).filter(([, , s]) => s !== 'none')
  const label = (s: string) => (s === 'confirmed' ? ps.confirmed : s === 'provisional' ? ps.provisional : ps.missing)
  return (
    <div id={`item-${item.id}-price`} className="mb-2 flex flex-wrap items-center gap-2 text-xs">
      {parts.map(([key, name, s]) => (
        <span key={key} id={`item-${item.id}-${key}-status`} data-status={s}>
          <span className="text-muted">{name}: </span>
          <Pill tone={STATUS_TONE[s] ?? 'gray'}>{label(s)}</Pill>
        </span>
      ))}
      {parts.length === 0 && status === 'missing' && <Pill tone="red">{ps.missing}</Pill>}
      {item.price_note && (
        <span className="text-muted">
          {item.price_note} · <span className="num">{formatDate(item.priced_at)}</span>
        </span>
      )}
      {/* «بيّن هل التركيب داخل السعر أو في سطر وحده» (26/11/2026) */}
      {installationOf(item) && (
        <span id={`item-${item.id}-install`} data-install={installationOf(item) ?? ''}>
          <Pill tone={installationOf(item) === 'included' ? 'blue' : 'gray'}>
            {installationOf(item) === 'included' ? t.choiceDevis.installIncluded : t.choiceDevis.installSeparate}
          </Pill>
        </span>
      )}
      {ctx.canConfirmPrices && ctx.versionEditable && status === 'provisional' && (
        <form action={confirmItemPricesAction} className="ms-auto">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="item_id" value={item.id} />
          <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
            {ps.confirm}
          </button>
        </form>
      )}
    </div>
  )
}

const unitNameOf = (ctx: Ctx, code: string): string => {
  const u = ctx.units.find((x) => x.code === code)
  return u ? nameOf(ctx.locale, u) : code
}

// ───────────────────────────────────────────────── المجاميع

export function TotalsTable({
  totals,
  taxMode,
  vatRate,
  indirectRate,
  reserveRate,
  marginRate = 0,
  choiceMarginRate = 0,
  sale = false,
  areaM2,
  locale,
  t,
}: {
  totals: VersionTotals
  taxMode: string
  vatRate: number
  indirectRate: number
  reserveRate: number
  /** ربح الشركة ٪، و٪ على قطع اختارها الحريف */
  marginRate?: number
  choiceMarginRate?: number
  /** للحريف (الطباعة): البنود بأسعار البيع، والربح داخلها لا سطر وحده */
  sale?: boolean
  areaM2: number
  locale: Locale
  t: Dict
}) {
  const row = (label: string, value: number, cls = '') => (
    <div className={`flex flex-wrap items-baseline justify-between gap-4 py-1 ${cls}`}>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="num text-sm font-semibold">{formatMoney(value, locale)}</dd>
      <dd className="basis-full text-end">
        <AmountWords amount={value} locale={locale} />
      </dd>
    </div>
  )
  const percent = (rate: number) => ltr(`${decimal(rate)} %`)
  // للحريف: كلّ مبلغ بأسعار البيع. للفريق: الكلفة، ثمّ الربح سطراً وحده
  const parts = sale ? totals.sale : { ...totals, total: totals.subtotal }

  return (
    <dl>
      {/*
        للحريف (sale) بلا تقسيم موادّ / يد / معدّات / نقل: سطر بسوم بيع (البوردرو، «حضّر الديفي») يتحسب كلّو في اليد،
        فالورقة كانت تقول «الموادّ 0 · اليد العاملة 106 513» (30/11/2026، ديمو دوبلكس 70/70). التقسيم الصحيح
        يقعد للإدارة؛ الحريف يشوف المجموع، ومجموع كلّ لوط في الجدول اللي قبلو.
      */}
      {!sale && (
        <>
          {row(t.estimates.totalMaterials, parts.materials)}
          {row(t.estimates.totalLabor, parts.labor)}
          {row(t.estimates.totalEquipment, parts.equipment)}
          {row(t.estimates.totalTransport, parts.transport)}
        </>
      )}
      {row(sale ? t.estimates.subtotal : t.estimates.subtotalCost, parts.total, sale ? '' : 'border-t border-line')}
      {(indirectRate > 0 || totals.indirect > 0) && row(`${t.estimates.indirect} (${percent(indirectRate)})`, totals.indirect)}
      {(reserveRate > 0 || totals.reserve > 0) && row(`${t.estimates.reserve} (${percent(reserveRate)})`, totals.reserve)}
      {!sale &&
        (marginRate > 0 || choiceMarginRate > 0 || totals.margin > 0) &&
        row(`${t.estimates.margin} (${percent(marginRate)} · ${t.estimates.marginChoices} ${percent(choiceMarginRate)})`, totals.margin)}
      {/*
        «تعمل زوز أسوام، أسوام تو تاكس وأسوام أور تاكس … والتوتال يخرج زادا أور تاكس ويخرج تو تاكس»
        (سيف، 28/11/2026): المجموع دون أداء، ثمّ الأداء بنسبة الإصدار، ثمّ المجموع بالأداء — كلّ واحد
        بحروفو. يعوّض قاعدة 18/11 («ديما أورتاكس … ما نزيدوش التاكس»). إصدار قديم كُتبت أسعاره
        بالأداء: versionTotals يستخرج منو ما دون الأداء.
      */}
      <div className="mt-1 border-t border-line-strong pt-2">
        <div className="flex items-baseline justify-between gap-4 py-1">
          <dt className="display text-base font-bold text-brand">{t.estimates.totalHT}</dt>
          <dd id="estimate-total" className="num display text-xl font-extrabold text-gold">
            {formatMoney(totals.ht, locale)}
          </dd>
        </div>
        {/* «اكتب تحت منه بلسان القلم» (21/11/2026): مجموع الديفي بالحروف، على الشاشة وفي ورقة الطباعة */}
        <p id="estimate-words" className="text-end">
          <AmountWords amount={totals.ht} locale={locale} label className="text-ink-soft" />
        </p>
        {areaM2 > 0 && totals.ht > 0 && (
          <p className="num text-end text-xs text-muted">
            {formatMoney(Math.round((totals.ht / areaM2) * 1000) / 1000, locale)} {t.estimates.perSquareMeter}
            <AmountWords amount={Math.round((totals.ht / areaM2) * 1000) / 1000} locale={locale} />
          </p>
        )}
      </div>
      {row(`${t.estimates.vat} (${percent(vatRate)})`, totals.vat)}
      <div className="mt-1 border-t border-line-strong pt-2">
        <div className="flex items-baseline justify-between gap-4 py-1">
          <dt className="display text-base font-bold text-brand">{t.estimates.totalTTC}</dt>
          <dd id="estimate-total-ttc" className="num display text-xl font-extrabold text-gold">
            {formatMoney(totals.ttc, locale)}
          </dd>
        </div>
        <p id="estimate-words-ttc" className="text-end">
          <AmountWords amount={totals.ttc} locale={locale} label className="text-ink-soft" />
        </p>
      </div>
      <p className="mt-2 text-xs text-faint">
        {t.estimates.htNote} {percent(vatRate)}
        {/* إصدار قديم بالأداء: نقول من أين جاء الرقم */}
        {taxMode === 'TTC' && (
          <>
            {' '}
            {t.estimates.htFromTtc} {percent(vatRate)}
          </>
        )}
      </p>
    </dl>
  )
}

// ───────────────────────────────────────────────── سطر مادّة (للقراءة)

function MaterialLineView({ m, ctx }: { m: MaterialRow; ctx: Ctx }) {
  const { locale, t } = ctx
  return (
    <tr>
      <td className="border-b border-line px-2 py-1.5 text-sm">
        {m.materials ? nameOf(locale, m.materials) : (m.label ?? '')}
        <span className="ms-2 text-xs text-faint">{m.materials ? ltr(m.materials.ref) : ''}</span>
      </td>
      <td className="num border-b border-line px-2 py-1.5 text-sm">
        {formatQuantity(m.quantity)} {unitNameOf(ctx, m.unit_code)}
        {m.waste_rate > 0 && (
          <span className="block text-xs text-muted">
            {ltr(`+ ${decimal(m.waste_rate)} % = ${formatQuantity(orderedQuantity(m.quantity, m.waste_rate))}`)}
          </span>
        )}
      </td>
      <td className="num border-b border-line px-2 py-1.5 text-sm">
        {formatMoney(m.unit_price, locale)}
        <AmountWords amount={m.unit_price} locale={locale} />
        <span className="ms-1.5">
          <Pill tone={ORIGIN_TONE[m.price_origin] ?? 'gray'}>{(t.estimates.origin as Record<string, string>)[m.price_origin] ?? m.price_origin}</Pill>
        </span>
      </td>
      <td className="num border-b border-line px-2 py-1.5 text-end text-sm font-semibold">{formatMoney(lineAmount(m), locale)}
      <AmountWords amount={lineAmount(m)} locale={locale} /></td>
    </tr>
  )
}

/** يد عاملة، معدّات، نقل — سطورٌ تُقرأ */
function CostLines({ item, ctx }: { item: ItemRow; ctx: Ctx }) {
  const { locale, t } = ctx
  const parts = itemTotals(item)
  const unit = (u: string | null) => (u ? ((t.rates.units as Record<string, string>)[u] ?? u) : '')
  const line = (label: string, detail: React.ReactNode, amount: number) => (
    <div className="flex flex-wrap items-baseline justify-between gap-3 py-1 text-sm">
      <span>
        <span className="font-semibold text-ink-soft">{label}</span>
        <span className="ms-2 text-muted">{detail}</span>
      </span>
      <span className="num font-semibold">{formatMoney(amount, locale)}
      <AmountWords amount={amount} locale={locale} /></span>
    </div>
  )
  return (
    <>
      {item.labor_quantity !== null &&
        line(
          t.estimates.labor,
          <>
            {item.labor_categories ? `${nameOf(locale, item.labor_categories)} · ` : ''}
            <span className="num">
              {formatQuantity(item.labor_quantity)} {unit(item.labor_unit)} × {formatMoney(item.labor_rate ?? 0, locale)}
              <AmountWords amount={item.labor_rate ?? 0} locale={locale} />
            </span>
          </>,
          parts.labor
        )}
      {item.labor_quantity !== null &&
        item.supply_rate !== null &&
        line(
          t.estimates.supply,
          <span className="num">
            {formatQuantity(item.labor_quantity)} {unit(item.labor_unit)} × {formatMoney(item.supply_rate, locale)}
            <AmountWords amount={item.supply_rate} locale={locale} />
          </span>,
          supplyAmount(item.labor_quantity, item.supply_rate)
        )}
      {item.equipment_quantity !== null &&
        line(
          t.estimates.equipment,
          <>
            {item.equipment_label ? `${item.equipment_label} · ` : ''}
            <span className="num">
              {formatQuantity(item.equipment_quantity)} × {formatMoney(item.equipment_rate ?? 0, locale)}
              <AmountWords amount={item.equipment_rate ?? 0} locale={locale} />
            </span>
          </>,
          parts.equipment
        )}
      {item.transport_cost > 0 && line(t.estimates.transport, '', parts.transport)}
    </>
  )
}

export function ItemView({ item, ctx }: { item: ItemRow; ctx: Ctx }) {
  const { locale, t } = ctx
  const parts = itemTotals(item)
  return (
    <li id={`item-${item.id}`} className="min-w-0 scroll-mt-4 rounded-lg border border-line p-3 sm:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h4 className="font-bold text-brand">{item.designation}</h4>
        <span className="num font-bold">{formatMoney(parts.total, locale)}
        <AmountWords amount={parts.total} locale={locale} /></span>
      </div>
      <div className="mt-1">
        <PriceStatusLine item={item} ctx={ctx} />
      </div>
      {item.materials.length > 0 && (
        <div className="table-wrap mt-2">
          <table>
            <tbody>
              {item.materials.map((m) => (
                <MaterialLineView key={m.id} m={m} ctx={ctx} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-2">
        <CostLines item={item} ctx={ctx} />
      </div>
      {item.note && (
        <p className="mt-2 text-xs leading-6 text-muted">
          {t.estimates.note}: {item.note}
        </p>
      )}
    </li>
  )
}

// ───────────────────────────────────────────────── بطاقة البند (للتحضير)

export function ItemEditor({
  item,
  ctx,
  lots,
  laborCategories,
  equipment,
}: {
  item: ItemRow
  ctx: Ctx
  lots: Lot[]
  laborCategories: LaborCategory[]
  equipment: Equipment[]
}) {
  const { locale, t, units } = ctx
  const parts = itemTotals(item)
  const p = `it-${item.id}`
  const unitLabel = (u: string) => (t.rates.units as Record<string, string>)[u] ?? u

  return (
    <li id={`item-${item.id}`} className="min-w-0 scroll-mt-4 rounded-lg border border-line-strong bg-surface p-3 sm:p-4">
      {/* ── موادّ البند ── */}
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h4 className="font-bold text-brand">{item.designation}</h4>
        <span className="num text-sm">
          <span className="text-muted">{t.estimates.itemTotal}: </span>
          <span className="font-bold">{formatMoney(parts.total, locale)}
          <AmountWords amount={parts.total} locale={locale} /></span>
        </span>
      </div>
      <PriceStatusLine item={item} ctx={ctx} />

      <p className="mb-1 text-xs font-semibold text-ink-soft">{t.estimates.materials}</p>
      {item.materials.length === 0 ? (
        <p className="mb-2 text-sm text-faint">{t.estimates.noMaterials}</p>
      ) : (
        <ul className="mb-2 grid gap-1.5">
          {item.materials.map((m) => (
            <li key={m.id}>
              <form className="grid items-center gap-2 rounded-md bg-canvas p-2 sm:grid-cols-[minmax(0,1fr)_6rem_5rem_7rem] xl:grid-cols-[minmax(0,1fr)_6rem_5rem_7rem_8rem_auto]">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="row_id" value={m.id} />
                <span className="min-w-0 text-sm">
                  <span className="font-semibold">{m.materials ? nameOf(locale, m.materials) : (m.label ?? '')}</span>
                  <span className="block text-xs text-muted">
                    {unitNameOf(ctx, m.unit_code)}
                    <span className="ms-2">
                      <Pill tone={ORIGIN_TONE[m.price_origin] ?? 'gray'}>{(t.estimates.origin as Record<string, string>)[m.price_origin] ?? m.price_origin}</Pill>
                    </span>
                  </span>
                </span>
                <input
                  id={`${p}-m-${m.id}-q`}
                  name="quantity"
                  inputMode="decimal"
                  dir="ltr"
                  required
                  defaultValue={decimal(m.quantity)}
                  aria-label={t.estimates.quantity}
                  title={t.estimates.quantity}
                  className="ui-input"
                />
                <input
                  id={`${p}-m-${m.id}-w`}
                  name="waste_rate"
                  inputMode="decimal"
                  dir="ltr"
                  defaultValue={decimal(m.waste_rate)}
                  aria-label={t.estimates.waste}
                  title={t.estimates.waste}
                  className="ui-input"
                />
                <input
                  id={`${p}-m-${m.id}-p`}
                  name="unit_price"
                  inputMode="decimal"
                  dir="ltr"
                  required
                  defaultValue={decimal(m.unit_price)}
                  aria-label={t.estimates.unitPrice}
                  title={t.estimates.unitPrice}
                  className="ui-input"
                />
                <span className="num text-sm font-semibold sm:col-span-2 xl:col-span-1 xl:text-end">{formatMoney(lineAmount(m), locale)}
                <AmountWords amount={lineAmount(m)} locale={locale} /></span>
                <span className="flex justify-end gap-1.5 sm:col-span-2 xl:col-span-1">
                  <button type="submit" formAction={saveItemMaterialAction} className={`${btnGhost} ${btnSmall}`}>
                    {t.common.save}
                  </button>
                  <button type="submit" formAction={deleteItemMaterialAction} formNoValidate className={`${btnDanger} ${btnSmall}`}>
                    {t.common.remove}
                  </button>
                </span>
              </form>
            </li>
          ))}
        </ul>
      )}

      <form action={addItemMaterialAction} className="grid items-end gap-2 border-b border-line pb-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_5.5rem_8rem_5rem_6.5rem]">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="item_id" value={item.id} />
        <Field label={t.estimates.material}>
          <input id={`${p}-am-pick`} name="material_pick" list="catalogue" required autoComplete="off" placeholder={t.estimates.materialPick} className="ui-input" />
        </Field>
        <Field label={t.estimates.quantity}>
          <input id={`${p}-am-q`} name="quantity" inputMode="decimal" dir="ltr" required className="ui-input" />
        </Field>
        <Field label={t.estimates.unit}>
          <select id={`${p}-am-u`} name="unit" defaultValue="" className="ui-input">
            <option value="">{t.estimates.materialUnit}</option>
            {units.map((u) => (
              <option key={u.code} value={u.code}>
                {nameOf(locale, u)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t.estimates.waste}>
          <input id={`${p}-am-w`} name="waste_rate" inputMode="decimal" dir="ltr" placeholder="0" className="ui-input" />
        </Field>
        <Field label={t.estimates.unitPrice}>
          <input id={`${p}-am-p`} name="unit_price" inputMode="decimal" dir="ltr" title={t.estimates.unitPriceHint} placeholder="—" className="ui-input" />
        </Field>
        <div className="sm:col-span-2 lg:col-span-5">
          <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
            {t.estimates.addMaterial}
          </button>
        </div>
      </form>
      <p className="mt-1 mb-3 text-xs text-faint">{t.estimates.unitPriceHint}</p>

      {/* ── البند نفسه: تسميته، يده العاملة، معدّاته، نقله ── */}
      <form className="grid gap-3">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="item_id" value={item.id} />
        <div className="grid gap-3 @md:grid-cols-[1fr_16rem]">
          <Field label={t.estimates.designation}>
            <input id={`${p}-designation`} name="designation" required minLength={2} maxLength={200} defaultValue={item.designation} className="ui-input" />
          </Field>
          <Field label={t.estimates.lot}>
            <select id={`${p}-lot`} name="work_category_id" defaultValue={item.work_category_id} className="ui-input">
              {lots
                .filter((l) => l.is_active || l.id === item.work_category_id)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {nameOf(locale, l)}
                  </option>
                ))}
            </select>
          </Field>
        </div>

        <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_7rem_9rem_8rem_8rem] xl:items-end">
          <legend className="mb-1 text-xs font-semibold text-ink-soft">{t.estimates.labor}</legend>
          <Field label={t.rates.specialty}>
            <select id={`${p}-labor`} name="labor_category_id" defaultValue={item.labor_category_id ?? ''} className="ui-input">
              <option value="">{t.estimates.noSpecialty}</option>
              {laborCategories
                .filter((c) => c.is_active || c.id === item.labor_category_id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {nameOf(locale, c)}
                  </option>
                ))}
            </select>
          </Field>
          <Field label={t.estimates.laborQuantity}>
            <input id={`${p}-lq`} name="labor_quantity" inputMode="decimal" dir="ltr" defaultValue={decimal(item.labor_quantity)} className="ui-input" />
          </Field>
          <Field label={t.rates.unit}>
            <select id={`${p}-lu`} name="labor_unit" defaultValue={item.labor_unit ?? 'jour'} className="ui-input">
              {LABOR_UNITS.map((u) => (
                <option key={u} value={u}>
                  {unitLabel(u)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.estimates.laborRate}>
            <input
              id={`${p}-lr`}
              name="labor_rate"
              inputMode="decimal"
              dir="ltr"
              title={t.estimates.laborRateHint}
              placeholder="—"
              defaultValue={decimal(item.labor_rate)}
              className="ui-input"
            />
          </Field>
          <span className="num pb-2 text-end text-sm font-semibold">{formatMoney(laborAmount(item.labor_quantity, item.labor_rate), locale)}
          <AmountWords amount={laborAmount(item.labor_quantity, item.labor_rate)} locale={locale} /></span>
        </fieldset>

        {/* «كل فصل فيه سلعة ويد عاملة» (20/11/2026): سوم السلعة للوحدة × نفس كمّية الشغل */}
        <fieldset className="grid min-w-0 gap-3 @md:grid-cols-[12rem_1fr] sm:items-end">
          <legend className="mb-1 text-xs font-semibold text-ink-soft">
            {t.estimates.supply}
            {/* حالة سوم السلعة (26/11/2026): مؤقّت ولّا ناقص — المعتمد ما يتكتبش هنا */}
            {item.supply_price_status !== 'confirmed' && item.supply_price_status !== 'none' && (
              <span id={`${p}-provisional`} className="ms-2">
                <Pill tone={STATUS_TONE[item.supply_price_status] ?? 'gray'}>
                  {item.supply_price_status === 'provisional' ? t.priceStatus.provisional : t.priceStatus.missing}
                </Pill>
              </span>
            )}
          </legend>
          <Field label={t.estimates.supplyRate}>
            <input
              id={`${p}-sr`}
              name="supply_rate"
              inputMode="decimal"
              dir="ltr"
              title={t.estimates.supplyRateHint}
              placeholder="—"
              defaultValue={decimal(item.supply_rate)}
              className="ui-input"
            />
          </Field>
          <span className="num pb-2 text-end text-sm font-semibold">{formatMoney(supplyAmount(item.labor_quantity, item.supply_rate), locale)}
          <AmountWords amount={supplyAmount(item.labor_quantity, item.supply_rate)} locale={locale} /></span>
        </fieldset>

        <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem_8rem_8rem] xl:items-end">
          <legend className="mb-1 text-xs font-semibold text-ink-soft">{t.estimates.equipment}</legend>
          <Field label={t.estimates.equipmentPick}>
            <select id={`${p}-eq`} name="equipment_rate_id" defaultValue={item.equipment_rate_id ?? ''} className="ui-input">
              <option value="">—</option>
              {equipment.map((e) => (
                <option key={e.id} value={e.id}>
                  {nameOf(locale, e)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.estimates.equipmentFree} optional={t.common.optional}>
            <input
              id={`${p}-el`}
              name="equipment_label"
              maxLength={120}
              defaultValue={item.equipment_rate_id ? '' : (item.equipment_label ?? '')}
              className="ui-input"
            />
          </Field>
          <Field label={t.estimates.equipmentQuantity}>
            <input id={`${p}-eqq`} name="equipment_quantity" inputMode="decimal" dir="ltr" defaultValue={decimal(item.equipment_quantity)} className="ui-input" />
          </Field>
          <Field label={t.estimates.equipmentRate}>
            <input id={`${p}-eqr`} name="equipment_rate" inputMode="decimal" dir="ltr" placeholder="—" defaultValue={decimal(item.equipment_rate)} className="ui-input" />
          </Field>
          <span className="num pb-2 text-end text-sm font-semibold">{formatMoney(parts.equipment, locale)}
          <AmountWords amount={parts.equipment} locale={locale} /></span>
        </fieldset>

        <div className="grid gap-3 @md:grid-cols-[10rem_1fr]">
          <Field label={t.estimates.transport}>
            <input id={`${p}-tr`} name="transport_cost" inputMode="decimal" dir="ltr" defaultValue={item.transport_cost ? decimal(item.transport_cost) : ''} className="ui-input" />
          </Field>
          <Field label={t.estimates.note} optional={t.common.optional}>
            <input id={`${p}-note`} name="note" maxLength={500} defaultValue={item.note ?? ''} className="ui-input" />
          </Field>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="submit" formAction={saveItemAction} className={btnPrimary}>
            {t.estimates.saveItem}
          </button>
          <button type="submit" formAction={deleteItemAction} formNoValidate className={`${btnDanger} ${btnSmall}`}>
            {t.estimates.removeItem}
          </button>
        </div>
      </form>
    </li>
  )
}
