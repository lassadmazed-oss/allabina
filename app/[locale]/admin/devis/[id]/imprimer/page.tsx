import Link from 'next/link'
import { BrandLogo } from '@/components/Brand'
import { notFound } from 'next/navigation'
import { TotalsTable } from '@/components/EstimateParts'
import PrintButton from '@/components/PrintButton'
import { Banner, btnGhost, btnGold } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { itemSaleTotals, lineAmount, lineMarginRate, orderedQuantity, saleUnit, supplyAmount, versionTotals } from '@/lib/calc'
import { loadVersion } from '@/lib/estimates'
import { formatDate, formatMoney, formatNumber, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getAllUnits } from '@/lib/queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).estimates.documentTitle }
}

const cell = 'border-b border-line px-2 py-1.5 align-top text-sm'
const head = 'border-b-2 border-brand/30 px-2 py-1.5 text-start text-xs font-semibold text-muted'

/**
 * الديفي المفصَّل للطباعة (§12.4 «Devis estimatif» · السيناريو 8).
 *
 * صفحة تُطبع، لا ملفّ يُولَّد: المتصفّح يرسم العربية كما هي ويحفظها PDF من
 * نافذة الطباعة. ونفس القراءة ونفس الحساب كصفحة التحضير — ما يُطبع هو ما
 * حُضِّر. للإصدار المصادَق عليه تُعرض معطيات المشروع كما كانت يوم المصادقة.
 *
 * ربح الشركة داخل أسعار السطور (صاحب المشروع، 20/11/2026: «داخل أسوام السطور»): كلّ سعر فردي
 * يُطبع بسعر البيع (saleUnit)، والمجاميع مجاميع البيع — الحريف لا يرى النسبة، والمجموع هو نفسه.
 */
export default async function EstimatePrintPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  await requireStaff(locale, 'estimates.read')
  if (!isUuid(id)) notFound()

  const [loaded, units] = await Promise.all([loadVersion(id), getAllUnits()])
  if (!loaded) notFound()
  const { version, estimate, project, items, lots } = loaded

  const totals = versionTotals(items, version)
  const usedLots = lots.filter((l) => items.some((i) => i.work_category_id === l.id))
  const validated = version.status === 'validated'
  const snap = validated ? version.project_snapshot : null
  const pick = (ar: string, fr: string) => String((locale === 'fr' ? snap?.[fr] : snap?.[ar]) ?? '')

  // المصادَق عليه: المشروع كما كان يوم المصادقة. غيره: المشروع كما هو اليوم.
  const area = snap ? Number(snap.built_area_m2) : project.built_area_m2
  const info: [string, string][] = [
    [t.projects.name, snap ? String(snap.name) : project.name],
    [t.projects.ref, ltr(snap ? String(snap.ref) : project.ref)],
    [t.projects.type, snap ? pick('type_ar', 'type_fr') : nameOf(locale, project.project_types)],
    [t.projects.governorate, snap ? pick('governorate_ar', 'governorate_fr') : nameOf(locale, project.governorates)],
    [t.projects.area, `${formatNumber(area, Number.isInteger(area) ? 0 : 2)} ${t.projects.squareMeters}`],
    [t.projects.floors, formatNumber(snap ? Number(snap.floors) : project.floors)],
    [t.projects.dwellings, formatNumber(snap ? Number(snap.dwellings) : project.dwellings)],
    [t.projects.level, snap ? pick('level_ar', 'level_fr') : nameOf(locale, project.finishing_levels)],
    [t.projects.lead, snap ? String(snap.technical_lead ?? '—') : (project.lead?.full_name ?? '—')],
  ]
  const address = snap ? snap.address : project.address
  if (address) info.push([t.projects.address, String(address)])

  const unitName = (code: string) => {
    const u = units.find((x) => x.code === code)
    // بالفرنسية الرمز المختصر (sac, m³, t)؛ بالعربية اسم الوحدة
    return u ? (locale === 'fr' ? u.symbol : nameOf(locale, u)) : code
  }
  const laborUnit = (u: string | null) => (u ? ((t.rates.units as Record<string, string>)[u] ?? u) : '')
  const mismatch = validated && version.total !== null && Math.round(version.total * 1000) !== Math.round(totals.total * 1000)

  return (
    <>
      {/* شريط الشاشة — لا يُطبع */}
      <div className="no-print mb-4 flex flex-wrap items-center gap-3">
        <PrintButton label={t.estimates.printAction} className={btnGold} />
        <Link href={`/${locale}/admin/devis/${id}`} className={btnGhost}>
          {t.estimates.backToEdit}
        </Link>
        <span className="text-xs text-muted">{t.estimates.printHint}</span>
      </div>
      {mismatch && (
        <div className="no-print mb-4">
          <Banner tone="bad">{t.estimates.mismatch}</Banner>
        </div>
      )}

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
                <span className="num">{formatMoney(totals.saleByLot[lot.id]?.total ?? 0, locale)}</span>
              </h3>
              <div className="table-wrap">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className={head}>{t.estimates.designation}</th>
                    <th className={head}>{t.estimates.quantity}</th>
                    <th className={head}>{t.estimates.unitPrice}</th>
                    <th className={`${head} text-end`}>{t.estimates.amount}</th>
                  </tr>
                </thead>
                {lotItems.map((item, itemIndex) => {
                  const parts = itemSaleTotals(item, version)
                  const sellRate = (price: number | null) => saleUnit(price, version.margin_rate)
                  return (
                    <tbody key={item.id} className="avoid-break">
                      <tr>
                        <td className={`${cell} font-bold`} colSpan={3}>
                          {ltr(`${lotIndex + 1}.${itemIndex + 1}`)} {item.designation}
                          {item.note && <span className="block text-xs font-normal text-muted">{item.note}</span>}
                        </td>
                        <td className={`${cell} num text-end font-bold`}>{formatMoney(parts.total, locale)}</td>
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
                          <td className={`${cell} num`}>{formatMoney(saleUnit(m.unit_price, lineMarginRate(m, version)), locale)}</td>
                          <td className={`${cell} num text-end`}>{formatMoney(lineAmount({ ...m, unit_price: saleUnit(m.unit_price, lineMarginRate(m, version)) }), locale)}</td>
                        </tr>
                      ))}
                      {item.labor_quantity !== null && item.supply_rate !== null && (
                        <tr>
                          <td className={`${cell} ps-6`}>{t.estimates.supply}</td>
                          <td className={`${cell} num`}>
                            {formatQuantity(item.labor_quantity)} {laborUnit(item.labor_unit)}
                          </td>
                          <td className={`${cell} num`}>{formatMoney(sellRate(item.supply_rate), locale)}</td>
                          <td className={`${cell} num text-end`}>{formatMoney(supplyAmount(item.labor_quantity, sellRate(item.supply_rate)), locale)}</td>
                        </tr>
                      )}
                      {item.labor_quantity !== null && (
                        <tr>
                          <td className={`${cell} ps-6`}>
                            {t.estimates.labor}
                            {item.labor_categories ? ` — ${nameOf(locale, item.labor_categories)}` : ''}
                          </td>
                          <td className={`${cell} num`}>
                            {formatQuantity(item.labor_quantity)} {laborUnit(item.labor_unit)}
                          </td>
                          <td className={`${cell} num`}>{formatMoney(sellRate(item.labor_rate), locale)}</td>
                          <td className={`${cell} num text-end`}>{formatMoney(parts.labor, locale)}</td>
                        </tr>
                      )}
                      {item.equipment_quantity !== null && (
                        <tr>
                          <td className={`${cell} ps-6`}>
                            {t.estimates.equipment}
                            {item.equipment_label ? ` — ${item.equipment_label}` : ''}
                          </td>
                          <td className={`${cell} num`}>{formatQuantity(item.equipment_quantity)}</td>
                          <td className={`${cell} num`}>{formatMoney(sellRate(item.equipment_rate), locale)}</td>
                          <td className={`${cell} num text-end`}>{formatMoney(parts.equipment, locale)}</td>
                        </tr>
                      )}
                      {item.transport_cost > 0 && (
                        <tr>
                          <td className={`${cell} ps-6`} colSpan={3}>
                            {t.estimates.transport}
                          </td>
                          <td className={`${cell} num text-end`}>{formatMoney(parts.transport, locale)}</td>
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
              <tbody>
                {usedLots.map((lot, i) => (
                  <tr key={lot.id}>
                    <td className={cell}>
                      {formatNumber(i + 1)}. {nameOf(locale, lot)}
                    </td>
                    <td className={`${cell} num text-end`}>{formatMoney(totals.saleByLot[lot.id]?.total ?? 0, locale)}</td>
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
              areaM2={area}
              locale={locale}
              t={t}
            />
          </div>
        </section>

        {version.notes && <p className="mt-6 text-sm leading-7">{version.notes}</p>}
        <p className="mt-6 border-t border-line pt-3 text-xs leading-6 text-muted">{t.estimates.documentNote}</p>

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
      </article>
    </>
  )
}
