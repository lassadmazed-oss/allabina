import AmountWords from '@/components/AmountWords'
import { Empty, Field, Pill, btnGhost, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { Btn, MoreItem, Notice, PageHead, Sheet, Table, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import FieldMessages from '@/components/admin/kit/FieldMessages'
import { saveLaborCategoryAction, setEquipmentRateAction, setLaborRateAction, toggleLaborCategoryAction } from '@/lib/actions/rates'
import { requireStaff } from '@/lib/auth'
import { EQUIPMENT_UNITS, LABOR_UNITS } from '@/lib/estimate-rules'
import { formatDate, formatMoney, formatNumber } from '@/lib/format'
import { NAME_FR_RULE, POSITIVE_RULE } from '@/lib/input-rules'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getCurrentEquipment, getLaborCategories } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import KeepFold from '@/components/admin/kit/KeepFold'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).rates.title }
}

type Rate = {
  id: string
  labor_category_id: string
  unit: string
  governorate_code: string | null
  amount: number
  is_current: boolean
  valid_from: string
  valid_to: string | null
  note: string | null
}

type OldEquipment = {
  id: string
  name_ar: string
  name_fr: string
  unit: string
  amount: number
  valid_from: string
  valid_to: string | null
}

/**
 * تعريفات اليد العاملة والمعدّات — «Gestion des tarifs de main-d'œuvre» (§15).
 * التعريفة الجارية واحدة لكلّ (اختصاص، وحدة شغل، منطقة)؛ السابقات تُعرض تحتها.
 */
export default async function RatesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; open?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'estimates.read')
  const canManage = session.permissions.has('rates.labor')

  const [categories, equipment, governorates, { data: rateData }, { data: oldEquipmentData }] = await Promise.all([
    getLaborCategories(),
    getCurrentEquipment(),
    getGovernorates(),
    sb()
      .from('labor_rates')
      .select('id, labor_category_id, unit, governorate_code, amount, is_current, valid_from, valid_to, note')
      .order('created_at', { ascending: false })
      .limit(500),
    sb()
      .from('equipment_rates')
      .select('id, name_ar, name_fr, unit, amount, valid_from, valid_to')
      .eq('is_current', false)
      .order('created_at', { ascending: false })
      .limit(50),
  ])
  const rates = (rateData ?? []) as Rate[]
  const current = rates.filter((r) => r.is_current)
  const past = rates.filter((r) => !r.is_current).slice(0, 50)
  const oldEquipment = (oldEquipmentData ?? []) as OldEquipment[]

  const unitName = (u: string) => (t.rates.units as Record<string, string>)[u] ?? u
  const govName = (code: string | null) =>
    code
      ? nameOf(
          locale,
          governorates.find((g) => g.code === code),
        )
      : t.common.national
  const categoryName = (id: string) =>
    nameOf(
      locale,
      categories.find((c) => c.id === id),
    )

  // compact (manager 09/12/2026, «admin compact»): no lede; labour, equipment and the old rates in ONE box that scrolls, a
  // line of links under the title to each with its count; «set a rate» (with «new specialty» folded under it) is the one
  // action, in a sheet; «new equipment» behind «more» (the kit: one main action). An equipment's new rate stays on its row
  const RATE_SHEET = 'rate-new'
  // «set a rate» (and «new specialty», folded in it) opens again on its own refusal, the message in it (manager 09/12, sweep finding 3)
  const rateRefused = !!sp.err && (sp.open === 'rate' || sp.open === 'specialty')
  const laborCols: Col[] = [
    { key: 'name', label: t.rates.specialty, phone: 'title', width: '14rem' },
    { key: 'rate', label: t.rates.rate, phone: 'sub' },
  ]
  const laborRows = categories.map((c) => {
    const mine = current.filter((r) => r.labor_category_id === c.id)
    return {
      key: c.id,
      tone: c.is_active ? undefined : ('dim' as const),
      cells: {
        name: (
          <>
            <span className="font-bold text-brand">{nameOf(locale, c)}</span>
            <span className="block text-xs font-normal text-faint">{locale === 'fr' ? c.name_ar : c.name_fr}</span>
          </>
        ),
        rate:
          mine.length === 0 ? (
            <Pill tone="amber">{t.rates.noRate}</Pill>
          ) : (
            <ul className="grid gap-1">
              {mine.map((r) => (
                <li key={r.id} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="num font-semibold">{formatMoney(Number(r.amount), locale)}</span>
                  <span className="text-muted">/ {unitName(r.unit)}</span>
                  <span className="text-xs text-muted">
                    {govName(r.governorate_code)} · {t.rates.since} {formatDate(r.valid_from)}
                  </span>
                  {/* الملاحظة تحمل المدى الذي أُخذ منه الرقم: «بين 80 و100» */}
                  <span className="basis-full">
                    <AmountWords amount={Number(r.amount)} locale={locale} />
                  </span>
                  {r.note && <span className="basis-full text-xs text-faint">{r.note}</span>}
                </li>
              ))}
            </ul>
          ),
      },
      actions: canManage ? (
        <form action={toggleLaborCategoryAction}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={c.id} />
          <button type="submit" className={`${btnGhost} ${btnSmall}`}>
            {c.is_active ? t.common.disable : t.common.enable}
          </button>
        </form>
      ) : undefined,
    }
  })
  const equipmentCols: Col[] = [
    { key: 'name', label: t.rates.equipment, phone: 'title', width: '14rem' },
    { key: 'rate', label: t.rates.rate, phone: 'sub' },
  ]
  const equipmentRows = equipment.map((e) => ({
    key: e.id,
    cells: {
      name: <span className="font-bold text-brand">{nameOf(locale, e)}</span>,
      rate: (
        <>
          <span className="num font-semibold">{formatMoney(e.amount, locale)}</span>
          <span className="text-muted"> / {unitName(e.unit)}</span>
          <AmountWords amount={e.amount} locale={locale} />
        </>
      ),
    },
    actions: canManage ? (
      <form action={setEquipmentRateAction} className="flex items-center gap-1.5">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="code" value={e.code} />
        <input type="hidden" name="name_ar" value={e.name_ar} />
        <input type="hidden" name="name_fr" value={e.name_fr} />
        <input type="hidden" name="unit" value={e.unit} />
        <FieldMessages messages={{}} fallback={t.err.amount_invalid} />
        <input
          id={`eq-${e.id}-amount`}
          name="amount"
          inputMode="decimal"
          dir="ltr"
          required
          pattern={POSITIVE_RULE}
          aria-label={t.rates.newRate}
          placeholder={t.rates.newRate}
          className={`${inputCls} w-32`}
        />
        <button type="submit" className={`${btnGhost} ${btnSmall}`}>
          {t.common.update}
        </button>
      </form>
    ) : undefined,
  }))
  const historyCols: Col[] = [
    { key: 'name', label: t.rates.specialty, phone: 'title' },
    { key: 'rate', label: t.rates.rate, phone: 'sub' },
    { key: 'zone', label: t.rates.zone, phone: 'meta', width: '9rem' },
    { key: 'since', label: t.rates.since, phone: 'meta', width: '7rem' },
    { key: 'until', label: t.rates.until, phone: 'meta', width: '7rem' },
  ]
  const historyRows = [
    ...past.map((r) => ({
      key: r.id,
      tone: 'dim' as const,
      cells: {
        name: categoryName(r.labor_category_id),
        rate: (
          <>
            <span className="num">
              {formatMoney(Number(r.amount), locale)} / {unitName(r.unit)}
            </span>
            <AmountWords amount={Number(r.amount)} locale={locale} />
          </>
        ),
        zone: govName(r.governorate_code),
        since: <span className="text-xs">{formatDate(r.valid_from)}</span>,
        until: <span className="text-xs">{formatDate(r.valid_to)}</span>,
      },
    })),
    ...oldEquipment.map((e) => ({
      key: e.id,
      tone: 'dim' as const,
      cells: {
        name: nameOf(locale, e),
        rate: (
          <>
            <span className="num">
              {formatMoney(Number(e.amount), locale)} / {unitName(e.unit)}
            </span>
            <AmountWords amount={Number(e.amount)} locale={locale} />
          </>
        ),
        zone: '—',
        since: <span className="text-xs">{formatDate(e.valid_from)}</span>,
        until: <span className="text-xs">{formatDate(e.valid_to)}</span>,
      },
    })),
  ]
  const jumps = [
    { href: '#labor', label: t.rates.laborTitle, count: categories.length },
    {
      href: '#equipment',
      label: t.rates.equipmentTitle,
      count: equipment.length,
    },
    {
      href: '#history',
      label: t.rates.historyTitle,
      count: historyRows.length,
    },
  ]

  const newEquipmentForm = (
    <form action={setEquipmentRateAction} className="grid w-full content-start gap-3">
      <input type="hidden" name="locale" value={locale} />
      <b className="font-display text-sm font-semibold text-ink">{t.rates.newEquipment}</b>
      {/* the server's rules checked on the page: a refusal never empties the form (manager 09/12, sweep finding 2) */}
      <FieldMessages
        messages={{ name_ar: t.err.name_required, name_fr: t.err.name_fr_latin, amount: t.err.amount_invalid }}
        fallback={t.err.generic}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t.categories.nameAr}>
          <input id="eq-name-ar" name="name_ar" dir="rtl" required minLength={2} className="ui-input" />
        </Field>
        <Field label={t.categories.nameFr}>
          <input id="eq-name-fr" name="name_fr" dir="ltr" required minLength={2} pattern={NAME_FR_RULE} className="ui-input" />
        </Field>
        <Field label={t.rates.rate}>
          <input
            id="eq-amount"
            name="amount"
            inputMode="decimal"
            dir="ltr"
            required
            pattern={POSITIVE_RULE}
            placeholder="0,000"
            className="ui-input"
          />
        </Field>
        <Field label={t.estimates.unit}>
          <select id="eq-unit" name="unit" defaultValue="jour" className="ui-input">
            {EQUIPMENT_UNITS.map((u) => (
              <option key={u} value={u}>
                {unitName(u)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div>
        <button type="submit" className={btnPrimary}>
          {t.common.add}
        </button>
      </div>
    </form>
  )

  return (
    <>
      <PageHead
        title={t.rates.title}
        action={
          canManage ? (
            <Btn sheet={RATE_SHEET} kind="gold" size="sm">
              {t.rates.setRate}
            </Btn>
          ) : undefined
        }
        more={canManage ? <MoreItem label={t.rates.newEquipment}>{newEquipmentForm}</MoreItem> : undefined}
        moreLabel={t.v4admin.more}
        closeLabel={t.v4admin.close}
        moreId="rates-more"
        moreOpen={
          sp.open === 'equipment' && sp.err ? { closeHref: `/${locale}/admin/tarifs`, notice: <Notice err={sp.err} t={t} /> } : undefined
        }
      >
        <nav className="ak-chips" aria-label={t.rates.title}>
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
      <KeepFold />

      <Fit className="ak-fit--card aa-panes" label={t.rates.title}>
        <section id="labor" aria-label={t.rates.laborTitle}>
          <h2 className="aa-pane-h">{t.rates.laborTitle}</h2>
          <p className="aa-pane-hint aa-pane-hint--first">{t.rates.laborHint}</p>
          <Table cols={laborCols} rows={laborRows} caption={t.rates.laborTitle} actionsLabel={t.common.actions} />
        </section>

        <section id="equipment" aria-label={t.rates.equipmentTitle}>
          <h2 className="aa-pane-h">{t.rates.equipmentTitle}</h2>
          <p className="aa-pane-hint">{t.rates.equipmentHint}</p>
          {equipment.length === 0 ? (
            <Empty>{t.rates.noEquipment}</Empty>
          ) : (
            <Table cols={equipmentCols} rows={equipmentRows} caption={t.rates.equipmentTitle} actionsLabel={t.rates.newRate} />
          )}
        </section>

        <section id="history" aria-label={t.rates.historyTitle}>
          <h2 className="aa-pane-h">{t.rates.historyTitle}</h2>
          {historyRows.length === 0 ? (
            <Empty>{t.rates.historyEmpty}</Empty>
          ) : (
            <Table cols={historyCols} rows={historyRows} caption={t.rates.historyTitle} />
          )}
        </section>
      </Fit>

      {canManage && (
        <>
          <Sheet
            id={RATE_SHEET}
            title={t.rates.setRate}
            kicker={t.rates.laborTitle}
            closeLabel={t.v4admin.close}
            defaultOpen={rateRefused}
            closeHref={rateRefused ? `/${locale}/admin/tarifs` : undefined}
            notice={rateRefused ? <Notice err={sp.err} t={t} /> : null}
          >
            <form action={setLaborRateAction} className="grid gap-3">
              <input type="hidden" name="locale" value={locale} />
              <FieldMessages
                messages={{ labor_category_id: t.err.specialty_required, amount: t.err.amount_invalid }}
                fallback={t.err.generic}
              />
              <Field label={t.rates.specialty}>
                <select id="lr-category" name="labor_category_id" required defaultValue="" className="ui-input">
                  <option value="" disabled>
                    —
                  </option>
                  {categories
                    .filter((c) => c.is_active)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {nameOf(locale, c)}
                      </option>
                    ))}
                </select>
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t.rates.rate}>
                  <input
                    id="lr-amount"
                    name="amount"
                    inputMode="decimal"
                    dir="ltr"
                    required
                    pattern={POSITIVE_RULE}
                    placeholder="0,000"
                    className="ui-input"
                  />
                </Field>
                <Field label={t.rates.unit}>
                  <select id="lr-unit" name="unit" defaultValue="jour" className="ui-input">
                    {LABOR_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {unitName(u)}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label={t.rates.zone}>
                <select id="lr-gov" name="governorate" defaultValue="" className="ui-input">
                  <option value="">{t.common.national}</option>
                  {governorates.map((g) => (
                    <option key={g.code} value={g.code}>
                      {nameOf(locale, g)}
                    </option>
                  ))}
                </select>
              </Field>
              <div>
                <button type="submit" className={btnPrimary}>
                  {t.rates.setRate}
                </button>
              </div>
            </form>

            {/* the specialty is not in the list yet: add it here, then set its rate */}
            <details className="ak-fold mt-4" open={sp.open === 'specialty' && !!sp.err}>
              <summary>{t.rates.newSpecialty}</summary>
              <form action={saveLaborCategoryAction} className="grid gap-3 p-3 sm:grid-cols-2">
                <input type="hidden" name="locale" value={locale} />
                <FieldMessages messages={{ name_fr: t.err.name_fr_latin }} fallback={t.err.name_required} />
                <Field label={t.categories.nameAr}>
                  <input id="lc-name-ar" name="name_ar" dir="rtl" required minLength={2} className="ui-input" />
                </Field>
                <Field label={t.categories.nameFr}>
                  <input id="lc-name-fr" name="name_fr" dir="ltr" required minLength={2} pattern={NAME_FR_RULE} className="ui-input" />
                </Field>
                <div>
                  <button type="submit" className={btnGhost}>
                    {t.common.add}
                  </button>
                </div>
              </form>
            </details>
          </Sheet>
        </>
      )}
    </>
  )
}
