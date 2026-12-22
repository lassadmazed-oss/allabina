import type { ReactNode } from 'react'
import { BrandLogo } from '@/components/Brand'
import FaciliteRecap from '@/components/FaciliteRecap'
import { TotalsTable } from '@/components/EstimateParts'
import { convertTax, itemSaleTotals, lineAmount, lineMarginRate, orderedQuantity, saleUnit, supplyAmount, versionTotals, type TaxMode } from '@/lib/calc'
import type { LoadedVersion } from '@/lib/estimates'
import { formatDate, formatMoney, formatNumber, formatQuantity, ltr } from '@/lib/format'
import type { FaciliteQuote } from '@/lib/facilite-quote'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { Unit } from '@/lib/queries'

type Item = LoadedVersion['items'][number]

const cell = 'border-b border-line px-2 py-1.5 align-top text-sm'
const head = 'border-b-2 border-brand/30 px-2 py-1.5 text-start text-xs font-semibold text-muted'

/**
 * الديفي المفصَّل كما يُعطى للحريف (§12.4 «Devis estimatif»): نفس الوثيقة لنسخة الطباعة
 * في الإدارة ولعرض الأشغال في حساب الحريف — ما يراه الحريف هو ما يُطبع.
 *
 * ربح الشركة داخل أسعار السطور (صاحب المشروع، 20/11/2026: «داخل أسوام السطور»): كلّ سعر فردي
 * يُكتب بسعر البيع (saleUnit)، والمجاميع مجاميع البيع — الحريف لا يرى النسبة، والمجموع هو نفسه.
 *
 * `audience: 'client'` (حساب الحريف): بلا أسماء الفريق (المسؤول التقني، من حضّر ومن صادق) —
 * أسماء أعوان الشركة لا تُنشر في حساب حريف.
 *
 * زوز أسوام (سيف، 28/11/2026: «تعمل زوز أسوام، أسوام تو تاكس وأسوام أور تاكس … والتوتال يخرج زادا
 * أور تاكس ويخرج تو تاكس»): كلّ سعر فردي وكلّ مبلغ بعمودين، دون أداء وبالأداء بنسبة الإصدار.
 * يعوّض قاعدة 18/11 («ديما أورتاكس … ما نزيدوش التاكس»). الأداء على السطر مقرَّب للملّيم وحدو،
 * والمجموع بالأداء يتحسب على المجموع (versionTotals): ينجم يفرق ملّيم على جمع السطور.
 */
export default function EstimateDocument({
  loaded,
  units,
  locale,
  t,
  audience = 'team',
  excludes = {},
  facilite = null,
}: {
  loaded: LoadedVersion
  units: Unit[]
  locale: Locale
  t: Dict
  audience?: 'team' | 'client'
  /** «ما يشملش» لكلّ بند من المكتبة (work_item_id ← النصّ)، تحت سطرو (28/11/2026) */
  excludes?: Readonly<Record<string, string>>
  /** «ديفي في زوز أسوام» (22/12/2026): السوم بالتقسيط تحت المجاميع، كي الحريف اختارو */
  facilite?: FaciliteQuote | null
}) {
  const { version, estimate, project, items, lots } = loaded
  const team = audience === 'team'
  const totals = versionTotals(items, version)
  const usedLots = lots.filter((l) => items.some((i) => i.work_category_id === l.id))
  const validated = version.status === 'validated' || (!team && version.decided_at !== null)
  const snap = validated ? version.project_snapshot : null
  const pick = (ar: string, fr: string) => String((locale === 'fr' ? snap?.[fr] : snap?.[ar]) ?? '')

  // المصادَق عليه: المشروع كما كان يوم المصادقة. غيره: المشروع كما هو اليوم.
  // تفاصيل البناء اختيارية (بطاقة المشروع، 24/11/2026): ما لم يُكتب لا يُعرض — ديفي سورٍ لا «طوابق» فيه
  const snapNumber = (key: string): number | null => (snap?.[key] === null || snap?.[key] === undefined ? null : Number(snap[key]))
  const area = snap ? snapNumber('built_area_m2') : project.built_area_m2
  const floors = snap ? snapNumber('floors') : project.floors
  const dwellings = snap ? snapNumber('dwellings') : project.dwellings
  const level = snap ? pick('level_ar', 'level_fr') : project.finishing_levels ? nameOf(locale, project.finishing_levels) : ''
  const info: [string, string][] = [
    [t.projects.name, snap ? String(snap.name) : project.name],
    [t.projects.ref, ltr(snap ? String(snap.ref) : project.ref)],
    [t.projects.type, snap ? pick('type_ar', 'type_fr') : nameOf(locale, project.project_types)],
    [t.projects.governorate, snap ? pick('governorate_ar', 'governorate_fr') : nameOf(locale, project.governorates)],
  ]
  if (area !== null) info.push([t.projects.area, `${formatNumber(area, Number.isInteger(area) ? 0 : 2)} ${t.projects.squareMeters}`])
  if (floors !== null) info.push([t.projects.floors, formatNumber(floors)])
  if (dwellings !== null) info.push([t.projects.dwellings, formatNumber(dwellings)])
  if (level) info.push([t.projects.level, level])
  if (team) info.push([t.projects.lead, snap ? String(snap.technical_lead ?? '—') : (project.lead?.full_name ?? '—')])
  const address = snap ? snap.address : project.address
  if (address) info.push([t.projects.address, String(address)])

  const unitName = (code: string) => {
    const u = units.find((x) => x.code === code)
    // بالفرنسية الرمز المختصر (sac, m³, t)؛ بالعربية اسم الوحدة
    return u ? (locale === 'fr' ? u.symbol : nameOf(locale, u)) : code
  }
  const laborUnit = (u: string | null) => (u ? ((t.rates.units as Record<string, string>)[u] ?? u) : '')
  // نفس الرقم بالصيغتين: الإصدار القديم المكتوب بالأداء يتقرا منو ما دون الأداء، والعكس
  const mode = version.tax_mode as TaxMode
  const ht = (amount: number) => convertTax(amount, mode, 'HT', version.vat_rate)
  const ttc = (amount: number) => convertTax(amount, mode, 'TTC', version.vat_rate)
  const unitCells = (price: number) => (
    <>
      <td className={`${cell} num`}>{formatMoney(ht(price), locale)}</td>
      <td className={`${cell} num`}>{formatMoney(ttc(price), locale)}</td>
    </>
  )
  const amountCells = (amount: number, bold = false) => (
    <>
      <td className={`${cell} num text-end${bold ? ' font-bold' : ''}`}>{formatMoney(ht(amount), locale)}</td>
      <td className={`${cell} num text-end${bold ? ' font-bold' : ''}`}>{formatMoney(ttc(amount), locale)}</td>
    </>
  )

  const sellRate = (price: number | null) => saleUnit(price, version.margin_rate)
  // بوردرو (سيف، 28/11/2026: «الدوفي هو اعتباره بوردرو … كلّ حاجة قدّاش من مترو»): البند البسيط
  // — كمّية شغل بسوم اليد و/ولّا سوم السلعة، بلا موادّ ولا معدّات ولا نقل — سطر واحد: الكمّية،
  // سوم الوحدة (اليد + السلعة) والمبلغ. البند اللي فيه موادّ (اختيارات الحريف) يقعد مفصّل.
  const isBordereau = (item: Item) =>
    item.labor_quantity !== null && item.materials.length === 0 && item.equipment_quantity === null && !(item.transport_cost > 0)
  // سوم بيع جا من البوردرو (28/11/2026): هو بيدو، بلا هامش فوقو
  const bordereauUnit = (item: Item) =>
    item.sale_rate !== null && item.sale_rate !== undefined
      ? item.sale_rate
      : Math.round((sellRate(item.labor_rate) + (item.supply_rate !== null && item.supply_rate !== undefined ? sellRate(item.supply_rate) : 0)) * 1000) / 1000

  /*
    التليفون (30/11/2026، ديمو دوبلكس 70/70: «تسمية البند تتكسّر كلمة في كلّ سطر، وعمود بالأداء يتقصّ»): كلّ بند
    بطاقة — التسمية فوق، والكمّية والسوم والمبلغ دون أداء وبالأداء تحتها. نفس الأرقام ونفس الحساب متاع الجدول؛
    الجدول يقعد للشاشة الكبيرة وللطباعة.
  */
  const phoneFigures = (quantity: ReactNode | null, unit: number | null, amount: number, bold = false) => (
    <dl className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 text-xs">
      {quantity !== null && (
        <>
          <dt className="text-muted">{t.estimates.quantity}</dt>
          <dd className="num text-end">{quantity}</dd>
        </>
      )}
      {unit !== null && (
        <>
          <dt className="text-muted">{t.estimates.unitPriceHT}</dt>
          <dd className="num text-end">{formatMoney(ht(unit), locale)}</dd>
          <dt className="text-muted">{t.estimates.unitPriceTTC}</dt>
          <dd className="num text-end">{formatMoney(ttc(unit), locale)}</dd>
        </>
      )}
      <dt className="text-muted">{t.estimates.amountHT}</dt>
      <dd className={`num text-end${bold ? ' font-bold' : ''}`}>{formatMoney(ht(amount), locale)}</dd>
      <dt className="text-muted">{t.estimates.amountTTC}</dt>
      <dd className={`num text-end${bold ? ' font-bold' : ''}`}>{formatMoney(ttc(amount), locale)}</dd>
    </dl>
  )
  /** سطور البند المفصّل في التليفون: نفس سطور الجدول (الموادّ، السلعة، اليد، المعدّات، النقل) */
  const phoneSubLines = (item: Item): { key: string; label: string; quantity: ReactNode | null; unit: number | null; amount: number }[] => {
    const parts = itemSaleTotals(item, version)
    const sold = item.sale_rate !== null && item.sale_rate !== undefined
    const out: { key: string; label: string; quantity: ReactNode | null; unit: number | null; amount: number }[] = item.materials.map((m) => {
      const price = saleUnit(m.unit_price, lineMarginRate(m, version))
      return {
        key: m.id,
        label: m.materials ? nameOf(locale, m.materials) : (m.label ?? ''),
        quantity: `${formatQuantity(orderedQuantity(m.quantity, m.waste_rate))} ${unitName(m.unit_code)}`,
        unit: price,
        amount: lineAmount({ ...m, unit_price: price }),
      }
    })
    if (!sold && item.labor_quantity !== null && item.supply_rate !== null) {
      out.push({ key: 'supply', label: t.estimates.supply, quantity: `${formatQuantity(item.labor_quantity)} ${laborUnit(item.labor_unit)}`, unit: sellRate(item.supply_rate), amount: supplyAmount(item.labor_quantity, sellRate(item.supply_rate)) })
    }
    if (item.labor_quantity !== null) {
      out.push({
        key: 'labor',
        label: `${sold ? t.metres.table.saleLine : t.estimates.labor}${!sold && item.labor_categories ? ` — ${nameOf(locale, item.labor_categories)}` : ''}`,
        quantity: `${formatQuantity(item.labor_quantity)} ${laborUnit(item.labor_unit)}`,
        unit: sold ? (item.sale_rate as number) : sellRate(item.labor_rate),
        amount: parts.labor,
      })
    }
    if (!sold && item.equipment_quantity !== null) {
      out.push({ key: 'equipment', label: `${t.estimates.equipment}${item.equipment_label ? ` — ${item.equipment_label}` : ''}`, quantity: formatQuantity(item.equipment_quantity), unit: sellRate(item.equipment_rate), amount: parts.equipment })
    }
    if (!sold && item.transport_cost > 0) out.push({ key: 'transport', label: t.estimates.transport, quantity: null, unit: null, amount: parts.transport })
    return out
  }

  return (
    <article className="print-doc mx-auto max-w-4xl min-w-0 rounded-xl border border-line bg-white p-4 sm:p-10">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand pb-4">
        <div>
          <BrandLogo alt={t.brand} className="h-14 w-auto" />
          <p className="mt-1 text-xs text-muted">{t.tagline}</p>
        </div>
        <div className="text-end">
          <h1 className="display text-xl font-bold text-brand">{t.estimates.documentTitle}</h1>
          <p className="num text-sm font-semibold">{ltr(`${estimate.ref} · v${version.version_no}`)}</p>
          <p className="text-xs text-muted">
            {t.estimates.date}: {formatDate(validated ? version.decided_at : version.created_at)}
          </p>
          <p className={`mt-1 text-xs font-bold ${validated ? 'text-ok' : 'text-warn'}`}>{validated ? t.estimates.validatedMark : t.estimates.draftMark}</p>
        </div>
      </header>

      <section className="avoid-break mt-5">
        <h2 className="display mb-2 text-base font-bold text-brand">{estimate.title}</h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-3">
          {info.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {usedLots.map((lot, lotIndex) => {
        const lotItems = items.filter((i) => i.work_category_id === lot.id)
        return (
          <section key={lot.id} className="mt-6">
            <h3 className="display flex items-baseline justify-between gap-3 bg-brand-soft px-2 py-1.5 text-sm font-bold text-brand">
              <span>
                {formatNumber(lotIndex + 1)}. {nameOf(locale, lot)}
              </span>
              <span className="flex flex-wrap items-baseline justify-end gap-x-3 text-end">
                <span>
                  <span className="num">{formatMoney(ht(totals.saleByLot[lot.id]?.total ?? 0), locale)}</span>{' '}
                  <span className="text-xs font-normal">{t.estimates.htShort}</span>
                </span>
                <span>
                  <span className="num">{formatMoney(ttc(totals.saleByLot[lot.id]?.total ?? 0), locale)}</span>{' '}
                  <span className="text-xs font-normal">{t.estimates.ttcShort}</span>
                </span>
              </span>
            </h3>
            {/* التليفون: بطاقة لكلّ بند (ما تتطبعش) */}
            <ol data-phone-items="" className="sm:hidden print:hidden">
              {lotItems.map((item, itemIndex) => {
                const number = ltr(`${lotIndex + 1}.${itemIndex + 1}`)
                const total = itemSaleTotals(item, version).total
                if (isBordereau(item)) {
                  return (
                    <li key={item.id} className="border-b border-line py-2">
                      <p className="text-sm font-semibold">
                        {number} {item.designation}
                      </p>
                      {item.note && <p className="text-xs text-muted">{item.note}</p>}
                      {item.work_item_id && excludes[item.work_item_id] && (
                        <p className="text-xs text-muted">
                          {t.metres.table.excludes} {excludes[item.work_item_id]}
                        </p>
                      )}
                      {phoneFigures(`${formatQuantity(item.labor_quantity ?? 0)} ${laborUnit(item.labor_unit)}`, bordereauUnit(item), total, true)}
                    </li>
                  )
                }
                return (
                  <li key={item.id} className="border-b border-line py-2">
                    <p className="text-sm font-bold">
                      {number} {item.designation}
                    </p>
                    {item.note && <p className="text-xs text-muted">{item.note}</p>}
                    {phoneFigures(null, null, total, true)}
                    <ul className="mt-1 border-s-2 border-line ps-3">
                      {phoneSubLines(item).map((s) => (
                        <li key={s.key} className="py-1">
                          <p className="text-xs font-semibold text-ink-soft">{s.label}</p>
                          {phoneFigures(s.quantity, s.unit, s.amount)}
                        </li>
                      ))}
                    </ul>
                  </li>
                )
              })}
            </ol>
            <div className="table-wrap hidden sm:block print:block">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className={head}>{t.estimates.designation}</th>
                    <th className={head}>{t.estimates.quantity}</th>
                    <th className={head}>{t.estimates.unitPriceHT}</th>
                    <th className={head}>{t.estimates.unitPriceTTC}</th>
                    <th className={`${head} text-end`}>{t.estimates.amountHT}</th>
                    <th className={`${head} text-end`}>{t.estimates.amountTTC}</th>
                  </tr>
                </thead>
                {lotItems.map((item, itemIndex) => {
                  const parts = itemSaleTotals(item, version)
                  if (isBordereau(item)) {
                    const unitPrice = bordereauUnit(item)
                    return (
                      <tbody key={item.id} className="avoid-break">
                        <tr data-bordereau="">
                          <td className={`${cell} font-semibold`}>
                            {ltr(`${lotIndex + 1}.${itemIndex + 1}`)} {item.designation}
                            {item.note && <span className="block text-xs font-normal text-muted">{item.note}</span>}
                            {item.work_item_id && excludes[item.work_item_id] && (
                              <span data-excludes="" className="block text-xs font-normal text-muted">
                                {t.metres.table.excludes} {excludes[item.work_item_id]}
                              </span>
                            )}
                          </td>
                          <td className={`${cell} num`}>
                            {formatQuantity(item.labor_quantity ?? 0)} {laborUnit(item.labor_unit)}
                          </td>
                          {unitCells(unitPrice)}
                          {amountCells(parts.total, true)}
                        </tr>
                      </tbody>
                    )
                  }
                  // سطر بسوم بيع فيه موادّ: الشغل سطر واحد بسوم البيع، بلا تفصيل الكلفة (تقعد للإدارة)
                  const sold = item.sale_rate !== null && item.sale_rate !== undefined
                  return (
                    <tbody key={item.id} className="avoid-break">
                      <tr>
                        <td className={`${cell} font-bold`} colSpan={4}>
                          {ltr(`${lotIndex + 1}.${itemIndex + 1}`)} {item.designation}
                          {item.note && <span className="block text-xs font-normal text-muted">{item.note}</span>}
                        </td>
                        {amountCells(parts.total, true)}
                      </tr>
                      {item.materials.map((m) => (
                        <tr key={m.id}>
                          <td className={`${cell} ps-6`}>{m.materials ? nameOf(locale, m.materials) : (m.label ?? '')}</td>
                          <td className={`${cell} num`}>
                            {formatQuantity(orderedQuantity(m.quantity, m.waste_rate))} {unitName(m.unit_code)}
                            {m.waste_rate > 0 && (
                              <span className="block text-xs text-muted">
                                {/* «650 + 2 %» مقطع واحد يُقرأ من اليسار */}
                                {ltr(`${formatQuantity(m.quantity)} + ${String(m.waste_rate).replace('.', ',')} %`)}
                              </span>
                            )}
                          </td>
                          {unitCells(saleUnit(m.unit_price, lineMarginRate(m, version)))}
                          {amountCells(lineAmount({ ...m, unit_price: saleUnit(m.unit_price, lineMarginRate(m, version)) }))}
                        </tr>
                      ))}
                      {!sold && item.labor_quantity !== null && item.supply_rate !== null && (
                        <tr>
                          <td className={`${cell} ps-6`}>{t.estimates.supply}</td>
                          <td className={`${cell} num`}>
                            {formatQuantity(item.labor_quantity)} {laborUnit(item.labor_unit)}
                          </td>
                          {unitCells(sellRate(item.supply_rate))}
                          {amountCells(supplyAmount(item.labor_quantity, sellRate(item.supply_rate)))}
                        </tr>
                      )}
                      {item.labor_quantity !== null && (
                        <tr>
                          <td className={`${cell} ps-6`}>
                            {sold ? t.metres.table.saleLine : t.estimates.labor}
                            {!sold && item.labor_categories ? ` — ${nameOf(locale, item.labor_categories)}` : ''}
                          </td>
                          <td className={`${cell} num`}>
                            {formatQuantity(item.labor_quantity)} {laborUnit(item.labor_unit)}
                          </td>
                          {unitCells(sold ? (item.sale_rate as number) : sellRate(item.labor_rate))}
                          {amountCells(parts.labor)}
                        </tr>
                      )}
                      {!sold && item.equipment_quantity !== null && (
                        <tr>
                          <td className={`${cell} ps-6`}>
                            {t.estimates.equipment}
                            {item.equipment_label ? ` — ${item.equipment_label}` : ''}
                          </td>
                          <td className={`${cell} num`}>{formatQuantity(item.equipment_quantity)}</td>
                          {unitCells(sellRate(item.equipment_rate))}
                          {amountCells(parts.equipment)}
                        </tr>
                      )}
                      {!sold && item.transport_cost > 0 && (
                        <tr>
                          <td className={`${cell} ps-6`} colSpan={4}>
                            {t.estimates.transport}
                          </td>
                          {amountCells(parts.transport)}
                        </tr>
                      )}
                    </tbody>
                  )
                })}
              </table>
            </div>
          </section>
        )
      })}

      <section className="avoid-break mt-8 grid gap-6 sm:grid-cols-2">
        <div className="min-w-0">
          <h3 className="display mb-2 text-sm font-bold text-brand">{t.estimates.recap}</h3>
          <table className="w-full">
            <thead>
              <tr>
                <th className={head}>{t.estimates.lot}</th>
                <th className={`${head} text-end`}>{t.estimates.amountHT}</th>
                <th className={`${head} text-end`}>{t.estimates.amountTTC}</th>
              </tr>
            </thead>
            <tbody>
              {usedLots.map((lot, i) => (
                <tr key={lot.id}>
                  <td className={cell}>
                    {formatNumber(i + 1)}. {nameOf(locale, lot)}
                  </td>
                  {amountCells(totals.saleByLot[lot.id]?.total ?? 0)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h3 className="display mb-2 text-sm font-bold text-brand">{t.estimates.totals}</h3>
          <TotalsTable
            totals={totals}
            taxMode={version.tax_mode}
            vatRate={version.vat_rate}
            indirectRate={version.indirect_rate}
            reserveRate={version.reserve_rate}
            sale
            areaM2={area ?? 0}
            locale={locale}
            t={t}
          />
        </div>
      </section>

      {facilite && <FaciliteRecap id="devis-facilite" plan={facilite.plan} rest={facilite.rest} locale={locale} />}

      {version.notes && <p className="mt-6 text-sm leading-7">{version.notes}</p>}
      <p className="mt-6 border-t border-line pt-3 text-xs leading-6 text-muted">{t.estimates.documentNote}</p>

      {team && (
        <section className="avoid-break mt-8 grid grid-cols-2 gap-8 text-sm">
          <div>
            <p className="text-xs text-muted">{t.estimates.preparedBy}</p>
            <p className="font-semibold">{version.creator?.full_name ?? '—'}</p>
          </div>
          <div>
            <p className="text-xs text-muted">{validated ? t.estimates.decidedBy : t.estimates.signature}</p>
            <p className="font-semibold">{validated ? (version.decider?.full_name ?? '—') : ''}</p>
            <div className="mt-10 border-t border-line-strong pt-1 text-xs text-faint">{t.estimates.signature}</div>
          </div>
        </section>
      )}
    </article>
  )
}
