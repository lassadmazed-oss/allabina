import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import ClientOffersList from '@/components/ClientOffersList'
import { ItemEditor, ItemView, TotalsTable } from '@/components/EstimateParts'
import { EstimateStatusPill } from '@/components/status'
import { Banner, Card, Empty, Field, btnDanger, btnGhost, btnGold, btnPrimary } from '@/components/ui'
import { Notice, PageHead, btn } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { addItemAction, decideEstimateAction, moveEstimateAction, newVersionAction, refreshItemPricesAction, saveEstimateParamsAction } from '@/lib/actions/estimates'
import { requireStaff } from '@/lib/auth'
import { versionTotals } from '@/lib/calc'
import { getOffersByVersion } from '@/lib/client-offer-queries'
import { fitsTable, isDecided, isEditable, isOpen } from '@/lib/estimate-rules'
import { loadVersion } from '@/lib/estimates'
import { openWorkingMetre, workingMetreOf } from '@/lib/metre-working'
import { formatDate, formatMoney, formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { freshLibraryPrices } from '@/lib/price-queries'
import { refreshDiff, unconfirmedCount, type PricedLine } from '@/lib/price-status'
import { getCurrentEquipment, getLaborCategories } from '@/lib/project-queries'
import { getAllUnits } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { suggestedRate } from '@/lib/work-items'
import '@/styles/v4/admin-fit.css'
import KeepFold from '@/components/admin/kit/KeepFold'
import { started } from '@/lib/early-read'

// عنوان القسم، لا مرجع الديفي: العنوان يُحسب قبل فحص الصلاحية
type LinkedRequest = { id: string; ref: string; status: string; citizens: { full_name: string } | null }

/** مطالب المشروع اللي فيه الإصدار هذا، الأحدث أوّلاً (الربط projects!inner يفلتر برك، ويتنحّى) */
async function linkedRequests(versionId: string): Promise<LinkedRequest[]> {
  const { data } = await sb()
    .from('housing_requests')
    .select('id, ref, status, citizens(full_name), projects!inner(cost_estimates!inner(estimate_versions!inner(id)))')
    .eq('projects.cost_estimates.estimate_versions.id', versionId)
    .order('created_at', { ascending: false })
  return ((data ?? []) as unknown as (LinkedRequest & { projects?: unknown })[]).map(({ projects: _join, ...r }) => r)
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).estimates.title }
}

type CatalogueItem = { ref: string; name_ar: string; name_fr: string }
type LibraryItem = {
  id: string
  code: string
  work_category_id: string
  name_ar: string
  name_fr: string
  unit: string
  labor_min: number | null
  labor_max: number | null
  labor_rate: number | null
}

/**
 * إصدار ديفي: كمّياته المكتوبة باليد (§5.1)، بنوده حسب اللوط (§5.3–5.4)،
 * ومجاميعه (§5.5). المفتوح يُحضَّر هنا؛ المجمَّد يُقرأ فقط (§5.6).
 * Compact (owner 08/12, admin part A; nothing removed): the status and its next step first, the totals as one line
 * (HT · TTC) with their detail folded, the project, the offer to the client, the versions and «add a line» folded with
 * their count, and the lines by lot in their own box that scrolls (the page is one screen, the box takes the rest).
 */
export default async function EstimatePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string; maj?: string; hors?: string; n?: string; choix?: string; vue?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // السرعة (11/12/2026، «الإدارة رزينة»): اللي ما يستحقّش الجلسة (الديفي، الوحدات، الاختصاصات، المعدّات، الميتري
  // المفتوح) يبدا معاها، موش بعدها. نفس الأبواب بنفس الترتيب (الجلسة، ثمّ المعرّف، ثمّ الديفي)؛ القراية اللي تبدات قبل
  // الباب ما تبان كان بعدو.
  const valid = isUuid(id)
  const detail = sp.vue === 'detail'
  const loadedRead = started(valid ? loadVersion(id) : Promise.resolve(null))
  const workingRead = started(valid && !detail ? workingMetreOf(id) : Promise.resolve(null))
  const sharedRead = started(Promise.all([getAllUnits(), getLaborCategories(), getCurrentEquipment()]))
  const session = await requireStaff(locale, 'estimates.read')
  const has = (p: string) => session.permissions.has(p)
  if (!valid) notFound()

  const canManage = has('estimates.prepare')
  const canValidate = has('estimates.validate')
  const here = `/${locale}/admin/devis/${id}`
  // عرض الأشغال للحريف (21/11/2026): مطالب الحرفاء المربوطة بمشروع هذا الديفي، وما بُعث لهم منه
  const seeOffers = has('citizens.read')
  const canSendOffer = has('citizens.offer')

  // السرعة (25/11/2026): اللي ما يلزموش الديفي يبدا معاه؛ الكاتالوج والمكتبة (كان الديفي يتبدّل) ومطالب مشروعو
  // يبداو كيف يوصل — كانت ثلاث رحلات متتابعة بعد الصلاحيات.
  const editableOf = (l: Awaited<typeof loadedRead>) => !!l && canManage && isEditable(l.version.status)
  // الديفي يتحضّر في «حضّر الديفي» (29/11/2026، صاحب المشروع: «ما تبدل حتى شيء في الانترفاس نتاع الدوفيات»): إصدار
  // مازال يتكتب يتحلّ في الجدول (ميتري الخدمة متاعو). الشاشة المفصّلة القديمة تقعد بـ«?vue=detail» — ما تنحّاش.
  // السرعة (V4، 07/12): الميتري يتلوّج مع الديفي (كان رحلة بعد الكلّ)، وكي الصفحة باش تتحوّل للجدول ما نقراوش
  // الكاتالوج (3000 سلعة) ولا مكتبة البنود: كانو يتقراو ويترماو.
  const canOpen = has('estimates.metre') || has('estimates.prices') || canManage
  const metreRead = Promise.all([loadedRead, workingRead]).then(async ([l, working]) => {
    if (!l || detail || !isEditable(l.version.status)) return null
    return working ?? (canOpen && fitsTable(l.items) ? await openWorkingMetre({ versionId: id, projectId: l.project.id, title: l.estimate.title, items: l.items, actor: session, locale }) : null)
  })
  const editorRead = Promise.all([loadedRead, metreRead]).then(([l, metre]) => !metre && editableOf(l))
  const [loaded, metreId, [units, laborCategories, equipment], offers, { data: catalogueData }, { data: libraryData }, linkedData] = await Promise.all([
    loadedRead,
    metreRead,
    sharedRead,
    seeOffers ? getOffersByVersion(id) : Promise.resolve([]),
    editorRead.then(async (editor) => (editor ? await sb().from('materials').select('ref, name_ar, name_fr').eq('status', 'validated').order('name_fr').limit(3000) : { data: [] })),
    // مكتبة البنود: تسمية ووحدة وسعر يد عاملة جاهزة (قائمة صاحب المشروع)
    editorRead.then(async (editor) =>
      editor ? await sb().from('work_items').select('id, code, work_category_id, name_ar, name_fr, unit, labor_min, labor_max, labor_rate').eq('is_active', true).order('sort') : { data: [] }
    ),
    // مطالب مشروع الديفي: تتقرا بالإصدار (الإصدار ← الديفي ← المشروع ← مطالبو) — نفس الصفوف ونفس الترتيب اللي كانت
    // بـ`project_id = مشروع الديفي`، أما مع الديفي موش بعدو (11/12/2026)؛ والربط يتنحّى قبل ما يمشي للصفحة
    seeOffers ? linkedRequests(id) : Promise.resolve([]),
  ])
  if (!loaded) notFound()
  if (metreId) redirect(`/${locale}/admin/metres/${metreId}${sp.ok ? `?ok=${encodeURIComponent(sp.ok)}` : ''}`)
  const { version, estimate, project, items, lots, siblings } = loaded
  const editable = editableOf(loaded)
  const catalogue = (catalogueData ?? []) as CatalogueItem[]
  const library = (libraryData ?? []) as LibraryItem[]
  const linked = linkedData
  // the next step after «صادق» is the offer to the client (manager's walk, 08/12): at the top, gold. It used to sit
  // ~1650 px down under the totals, while the loud button up here was «افتح إصداراً جديداً»
  // a request whose offer is out (sent, or accepted) gets no second one from here: «اسحب العرض» first
  const liveOffer = (requestId: string) => offers.some((o) => o.request_id === requestId && (o.status === 'sent' || o.status === 'accepted'))
  const openRequests = linked.filter((r) => r.status !== 'refused' && r.status !== 'completed' && !liveOffer(r.id))
  const offerTargets = version.status === 'validated' && seeOffers && canSendOffer ? openRequests : []
  const nextOffer = offerTargets.length === 1 ? `${here}/offre?demande=${offerTargets[0].id}` : offerTargets.length > 1 ? '#offre' : null
  const ctx = { locale, t, units, canConfirmPrices: has('estimates.prices'), versionEditable: isEditable(loaded.version.status) }

  const totals = versionTotals(items, version)
  // حالة الأسوام (26/11/2026): المؤقّت والناقص يمنعو «ابعث العرض»
  const unconfirmed = unconfirmedCount(items)
  const blocked = unconfirmed.provisional + unconfirmed.missing
  // «حدّث الأسوام»: الفروقات مع المكتبة اليوم، على الإصدار المفتوح برك
  const refreshing = sp.maj === '1' && editable
  const fresh = refreshing ? await freshLibraryPrices(id) : new Map<string, PricedLine>()
  const diffs = refreshing ? items.filter((i) => fresh.has(i.id) && refreshDiff(i, fresh.get(i.id) as PricedLine)) : []
  const canRefresh = editable && items.some((i) => i.work_item_id)
  const outside = Number.parseInt(sp.hors ?? '', 10)
  // قطع الحريف اللي دخلت للديفي (26/11/2026)
  const choicesAdded = Number.parseInt(sp.choix ?? '', 10)
  const statusName = (s: string) => (s === 'confirmed' ? t.priceStatus.confirmed : s === 'provisional' ? t.priceStatus.provisional : s === 'missing' ? t.priceStatus.missing : '—')
  const usedLots = lots.filter((l) => items.some((i) => i.work_category_id === l.id))
  const openSibling = siblings.find((s) => isOpen(s.status))
  const status = version.status

  const Move = ({ to, label, cls }: { to: string; label: string; cls: string }) => (
    <form action={moveEstimateAction}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="version_id" value={id} />
      <input type="hidden" name="to" value={to} />
      <button type="submit" className={cls}>
        {label}
      </button>
    </form>
  )

  return (
    <>
      <PageHead
        title={estimate.title}
        // المرجع والإصدار مقطع واحد يُقرأ من اليسار، فلا ينقلب ترتيبهما وسط العربية
        sub={`${ltr(`${estimate.ref} · v${version.version_no}`)} · ${project.name}`}
        action={
          <>
            <Link href={`/${locale}/admin/projets/${project.id}?tab=etude`} className={btn('line', 'sm')}>
              {t.estimates.project}
            </Link>
            <Link href={`${here}/imprimer`} className={btn('gold', 'sm')}>
              {t.estimates.print}
            </Link>
          </>
        }
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      {/* ── الحالة وما يُفعل بها ── */}
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <EstimateStatusPill status={status} t={t} />
        <span className="text-xs text-muted">
          {t.estimates.preparedBy}: {version.creator?.full_name ?? '—'} · {formatDate(version.created_at)}
        </span>
        {version.decider && (
          <span className="text-xs text-muted">
            {t.estimates.decidedBy}: {version.decider.full_name} · {formatDate(version.decided_at)}
          </span>
        )}
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {nextOffer && (
            <Link id="devis-next-offer" href={nextOffer} className={btnGold}>
              {t.clientOffer.prepare}
            </Link>
          )}
          {canManage && isEditable(status) && items.length > 0 && <Move to="pending_validation" label={t.estimates.submit} cls={btnPrimary} />}
          {canManage && status === 'pending_validation' && <Move to="in_preparation" label={t.estimates.withdraw} cls={btnGhost} />}
          {canManage && (isEditable(status) || status === 'validated' || status === 'refused') && (
            <Move to="archived" label={t.estimates.archive} cls={btnGhost} />
          )}
          {canManage && isDecided(status) && !openSibling && (
            <form action={newVersionAction} title={t.estimates.newVersionHint}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="version_id" value={id} />
              {/* loud only after a refusal (then it IS the next step); after an approval it's a side door */}
              <button type="submit" className={status === 'refused' ? btnPrimary : btnGhost}>
                {t.estimates.newVersion}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* الاختيارات في نفس الديفي (26/11/2026): كم قطعة من «مشروعي» دخلت */}
      {choicesAdded > 0 && (
        <div id="devis-choices-added" className="mb-3">
          <Banner tone="ok">
            <span className="num font-bold">{choicesAdded}</span> {t.choiceDevis.added}
          </Banner>
        </div>
      )}

      {/* بنود الميتري برّا الأشغال المطلوبة (26/11/2026): ما دخلوش، ويتقال عددهم */}
      {outside > 0 && (
        <div id="devis-outside-scope" className="mb-3">
          <Banner tone="info">
            <span className="num font-bold">{outside}</span> {t.priceStatus.outsideScope}
          </Banner>
        </div>
      )}

      {/* حالة الأسوام (26/11/2026): «إذا بند داخل في العرض مازال ناقص أو مؤقت، يتمنع الإرسال» */}
      {blocked > 0 && (
        <div id="devis-provisional" className="mb-3">
          <Banner tone="warn">
            <span className="block font-semibold">{t.priceStatus.bannerTitle}</span>
            <span className="mt-1 block">
              {unconfirmed.provisional > 0 && (
                <span className="me-3">
                  <span className="num font-bold">{unconfirmed.provisional}</span> {t.priceStatus.provisionalCount}
                </span>
              )}
              {unconfirmed.missing > 0 && (
                <span>
                  <span className="num font-bold">{unconfirmed.missing}</span> {t.priceStatus.missingCount}
                </span>
              )}
            </span>
            <span className="mt-1 block text-xs">{t.priceStatus.bannerHint}</span>
          </Banner>
        </div>
      )}
      {blocked === 0 && items.length > 0 && (
        <p id="devis-prices-ok" className="mb-2 text-xs text-muted">
          {t.priceStatus.allConfirmed}
        </p>
      )}

      {/* «حدّث الأسوام» (26/11/2026): الفروقات قبل الحفظ، على المسوّدة برك */}
      {canRefresh && !refreshing && (
        <div className="mb-4">
          <Link href={`${here}?maj=1#maj`} className={btnGhost}>
            {t.priceStatus.refresh}
          </Link>
        </div>
      )}
      {refreshing && (
        <div id="maj" className="mb-4 scroll-mt-4">
          <Card title={t.priceStatus.refreshTitle} hint={t.priceStatus.refreshHint} className="border-gold-light/60">
            {diffs.length === 0 ? (
              <p className="text-sm text-muted">{t.priceStatus.refreshEmpty}</p>
            ) : (
              <form action={refreshItemPricesAction} className="grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="version_id" value={id} />
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th className="ui-th" />
                        <th className="ui-th">{t.estimates.designation}</th>
                        <th className="ui-th">{t.priceStatus.labor}</th>
                        <th className="ui-th">{t.priceStatus.supply}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {diffs.map((i) => {
                        const next = fresh.get(i.id) as PricedLine
                        const cell = (before: number | null, beforeStatus: string, after: number | null, afterStatus: string) => (
                          <>
                            <span className="text-muted">{t.priceStatus.inDevis}: </span>
                            <span className="num">{before === null ? '—' : formatMoney(before, locale)}</span> ({statusName(beforeStatus)})
                            {before !== null && <AmountWords amount={before} locale={locale} />}
                            <br />
                            <span className="text-muted">{t.priceStatus.inLibrary}: </span>
                            <span className="num font-semibold">{after === null ? '—' : formatMoney(after, locale)}</span> ({statusName(afterStatus)})
                            {after !== null && <AmountWords amount={after} locale={locale} />}
                          </>
                        )
                        return (
                          <tr key={i.id}>
                            <td className="ui-td">
                              <input type="checkbox" name="item" value={i.id} defaultChecked aria-label={i.designation} />
                            </td>
                            <td className="ui-td">{i.designation}</td>
                            <td className="ui-td text-sm">{cell(i.labor_rate, i.labor_price_status, next.labor_rate, next.labor_price_status)}</td>
                            <td className="ui-td text-sm">{cell(i.supply_rate, i.supply_price_status, next.supply_rate, next.supply_price_status)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <div>
                  <button type="submit" className={btnPrimary}>
                    {t.priceStatus.refreshApply}
                  </button>
                </div>
              </form>
            )}
          </Card>
        </div>
      )}

      {status === 'pending_validation' && (
        <div className="mb-4 grid gap-3">
          <Banner tone="warn">{t.estimates.pendingBanner}</Banner>
          {canValidate && (
            <Card className="border-gold-light/60">
              <form action={decideEstimateAction} className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="version_id" value={id} />
                <Field label={t.estimates.decisionNote} hint={t.prices.decisionNoteHint}>
                  <input id="decide-note" name="note" maxLength={500} className="ui-input" />
                </Field>
                <button type="submit" name="decision" value="validate" className={`${btnPrimary} sm:mb-6`}>
                  {t.estimates.validate}
                </button>
                <button type="submit" name="decision" value="refuse" className={`${btnDanger} sm:mb-6`}>
                  {t.estimates.refuse}
                </button>
              </form>
            </Card>
          )}
        </div>
      )}
      {isDecided(status) && (
        <div className="mb-4">
          <Banner tone={status === 'refused' ? 'bad' : 'info'}>
            {t.estimates.frozenBanner}
            {version.decision_note ? ` — ${t.estimates.decisionNote}: ${version.decision_note}` : ''}
          </Banner>
        </div>
      )}

      {status === 'validated' && version.total !== null && Math.round(version.total * 1000) !== Math.round(totals.total * 1000) && (
        <div className="mb-3">
          <Banner tone="bad">{t.estimates.mismatch}</Banner>
        </div>
      )}

      <div className="ak-folds mb-3">
        {/* ── المجاميع: HT · TTC on the fold's line, the whole table inside ── */}
        <details id="devis-totals" className="ak-fold">
          <summary>
            {t.estimates.totals} · {t.estimates.totalHT} <b className="num">{formatMoney(totals.ht, locale)}</b> · {t.estimates.totalTTC}{' '}
            <b className="num">{formatMoney(totals.ttc, locale)}</b>
          </summary>
          <div>
            <TotalsTable
              totals={totals}
              taxMode={version.tax_mode}
              vatRate={version.vat_rate}
              indirectRate={version.indirect_rate}
              reserveRate={version.reserve_rate}
              marginRate={version.margin_rate}
              choiceMarginRate={version.choice_margin_rate}
              areaM2={project.built_area_m2 ?? 0}
              locale={locale}
              t={t}
            />
          </div>
        </details>

        {/* ── المشروع والإعدادات ── */}
        <details id="devis-project" className="ak-fold">
          <summary>
            {t.estimates.project} · {project.name}
          </summary>
          <div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              {(
                [
                  [t.projects.type, nameOf(locale, project.project_types)],
                  [t.projects.governorate, nameOf(locale, project.governorates)],
                  // تفاصيل البناء تُكتب متى وُجدت: ديفي سورٍ لا «طوابق» فيه
                  ...(project.finishing_levels ? [[t.projects.level, nameOf(locale, project.finishing_levels)]] : []),
                  ...(project.built_area_m2 !== null ? [[t.projects.area, `${formatNumber(project.built_area_m2, Number.isInteger(project.built_area_m2) ? 0 : 2)} ${t.projects.squareMeters}`]] : []),
                  ...(project.floors !== null ? [[t.projects.floors, formatNumber(project.floors)]] : []),
                  ...(project.dwellings !== null ? [[t.projects.dwellings, formatNumber(project.dwellings)]] : []),
                ] as string[][]
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            {editable && (
              <details className="mt-3 border-t border-line pt-3">
                <summary className="cursor-pointer text-sm font-semibold text-brand">{t.estimates.params}</summary>
                <p className="mt-1 mb-3 text-xs leading-6 text-muted">{t.estimates.paramsHint}</p>
                <form action={saveEstimateParamsAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="version_id" value={id} />
                  {/* «ديما أورتاكس في الدوفيات» (18/11/2026): لا اختيار — أسعار الديفي دون أداءات */}
                  <input type="hidden" name="tax_mode" value="HT" />
                  <Field label={t.estimates.vatRate} hint={t.estimates.vatRateHint}>
                    <input id="p-vat" name="vat_rate" inputMode="decimal" dir="ltr" required defaultValue={String(version.vat_rate).replace('.', ',')} className="ui-input" />
                  </Field>
                  <Field label={t.estimates.indirectRate}>
                    <input id="p-indirect" name="indirect_rate" inputMode="decimal" dir="ltr" defaultValue={String(version.indirect_rate).replace('.', ',')} className="ui-input" />
                  </Field>
                  <Field label={t.estimates.reserveRate}>
                    <input id="p-reserve" name="reserve_rate" inputMode="decimal" dir="ltr" defaultValue={String(version.reserve_rate).replace('.', ',')} className="ui-input" />
                  </Field>
                  {/* ربح الشركة: نسبة الديفي كلّه، ونسبة على ما اختاره الحريف بنفسه */}
                  <Field label={t.estimates.marginRate}>
                    <input id="p-margin" name="margin_rate" inputMode="decimal" dir="ltr" defaultValue={String(version.margin_rate).replace('.', ',')} className="ui-input" />
                  </Field>
                  <Field label={t.estimates.choiceMarginRate}>
                    <input id="p-choice-margin" name="choice_margin_rate" inputMode="decimal" dir="ltr" defaultValue={String(version.choice_margin_rate).replace('.', ',')} className="ui-input" />
                  </Field>
                  <div className="sm:col-span-2 lg:col-span-4">
                    <Field label={t.projects.notes} optional={t.common.optional}>
                      <input id="p-notes" name="notes" maxLength={500} defaultValue={version.notes ?? ''} className="ui-input" />
                    </Field>
                  </div>
                  <div>
                    <button type="submit" className={btnGhost}>
                      {t.common.save}
                    </button>
                  </div>
                </form>
              </details>
            )}
          </div>
        </details>

        {/* ── عرض الأشغال للحريف: من إصدار مصادَق عليه، بعد شاشة ملخّص ── */}
        {seeOffers && (version.status === 'validated' || offers.length > 0) && (
          <details id="offre" className="ak-fold scroll-mt-4" open={offerTargets.length > 1}>
            <summary>
              {t.clientOffer.title} (<span className="num">{offers.length}</span>)
            </summary>
            <div>
              {offers.length > 0 && (
                <div className="mb-4">
                  <ClientOffersList offers={offers} locale={locale} t={t} canWithdraw={canSendOffer} show="request" />
                </div>
              )}
              {version.status === 'validated' &&
                (linked.length === 0 ? (
                  <p className="text-sm text-muted">{t.clientOffer.noRequest}</p>
                ) : (
                  <ul className="grid gap-2">
                    {openRequests.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span>
                          <span className="num font-semibold">{ltr(r.ref)}</span>
                          {r.citizens ? <span className="ms-2 text-ink-soft">{r.citizens.full_name}</span> : null}
                        </span>
                        {canSendOffer && (
                          <Link href={`${here}/offre?demande=${r.id}`} className={btnGold}>
                            {t.clientOffer.prepare}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                ))}
            </div>
          </details>
        )}
        {/* ── الإصدارات ── */}
        {siblings.length > 1 && (
          <details id="devis-versions" className="ak-fold">
            <summary>
              {t.estimates.versions} (<span className="num">{siblings.length}</span>)
            </summary>
            <div>
              <ul className="grid gap-1.5">
                {siblings.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 text-sm">
                    {s.id === id ? (
                      <span className="num font-bold">{ltr(`v${s.version_no}`)}</span>
                    ) : (
                      <Link href={`/${locale}/admin/devis/${s.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                        {ltr(`v${s.version_no}`)}
                      </Link>
                    )}
                    <EstimateStatusPill status={s.status} t={t} />
                    <span className="text-xs text-muted">{formatDate(s.created_at)}</span>
                    {s.total !== null && <span className="num text-xs text-muted">{formatMoney(s.total, locale)}
                    <AmountWords amount={s.total} locale={locale} /></span>}
                  </li>
                ))}
              </ul>
            </div>
          </details>
        )}
        {editable && (
          <details id="devis-add" className="ak-fold">
            <summary>{t.estimates.addItem}</summary>
            <div>
              <p className="mb-3 text-xs leading-6 text-muted">{t.estimates.addItemHint}</p>
              {library.length > 0 && (
                <form action={addItemAction} className="mb-4 grid gap-3 border-b border-line pb-4 sm:grid-cols-[1fr_auto] sm:items-end">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="version_id" value={id} />
                  <Field label={t.estimates.fromLibrary} hint={t.estimates.libraryHint}>
                    <select id="ai-library" name="work_item_id" required defaultValue="" className="ui-input">
                      <option value="" disabled>
                        {t.estimates.pickItem}
                      </option>
                      {lots
                        .filter((l) => l.is_active && library.some((w) => w.work_category_id === l.id))
                        .map((l) => (
                          <optgroup key={l.id} label={nameOf(locale, l)}>
                            {library
                              .filter((w) => w.work_category_id === l.id)
                              .map((w) => {
                                const price = suggestedRate(w)
                                const unit = (t.rates.units as Record<string, string>)[w.unit] ?? w.unit
                                return (
                                  <option key={w.id} value={w.id}>
                                    {`${nameOf(locale, w)} — ${unit}${price ? ` · ${String(price.rate).replace('.', ',')}` : ''}`}
                                  </option>
                                )
                              })}
                          </optgroup>
                        ))}
                    </select>
                  </Field>
                  <button type="submit" className={btnGold}>
                    {t.estimates.addFromLibrary}
                  </button>
                </form>
              )}
              <form action={addItemAction} className="grid gap-3 @lg:grid-cols-[16rem_1fr_auto] sm:items-end">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="version_id" value={id} />
                <Field label={t.estimates.lot}>
                  <select id="ai-lot" name="work_category_id" required defaultValue="" className="ui-input">
                    <option value="" disabled>
                      —
                    </option>
                    {lots
                      .filter((l) => l.is_active)
                      .map((l) => (
                        <option key={l.id} value={l.id}>
                          {nameOf(locale, l)}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field label={t.estimates.designation}>
                  <input id="ai-designation" name="designation" required minLength={2} maxLength={200} className="ui-input" />
                </Field>
                <button type="submit" className={btnPrimary}>
                  {t.estimates.addItem}
                </button>
              </form>
            </div>
          </details>
        )}
      </div>

      {/* ── البنود حسب اللوط ── */}
      {editable && (
        <datalist id="catalogue">
          {catalogue.map((m) => (
            <option key={m.ref} value={`${m.ref} — ${nameOf(locale, m)}`} />
          ))}
        </datalist>
      )}

      <Fit label={estimate.title}>
        {items.length === 0 && (
          <div>
            <Empty>{t.estimates.emptyVersion}</Empty>
          </div>
        )}

        {usedLots.map((lot) => {
          const lotItems = items.filter((i) => i.work_category_id === lot.id)
          return (
            <section key={lot.id} className="mt-5 first:mt-0">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-3 border-b-2 border-brand/15 pb-1">
                <h3 className="display text-lg font-bold text-brand">{nameOf(locale, lot)}</h3>
                <span className="num text-sm">
                  <span className="text-muted">{t.estimates.lotTotal}: </span>
                  <span className="font-bold">{formatMoney(totals.byLot[lot.id]?.total ?? 0, locale)}
                  <AmountWords amount={totals.byLot[lot.id]?.total ?? 0} locale={locale} /></span>
                </span>
              </div>
              <ul className="grid min-w-0 gap-3">
                {lotItems.map((item) =>
                  editable ? (
                    <ItemEditor key={item.id} item={item} ctx={ctx} lots={lots} laborCategories={laborCategories} equipment={equipment} />
                  ) : (
                    <ItemView key={item.id} item={item} ctx={ctx} />
                  )
                )}
              </ul>
            </section>
          )
        })}
      </Fit>
    </>
  )
}
