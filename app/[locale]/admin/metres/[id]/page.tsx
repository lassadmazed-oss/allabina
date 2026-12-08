import Link from 'next/link'
import { notFound } from 'next/navigation'
import BordereauTable from '@/components/BordereauTable'
import DevisSteps, { type DevisStep } from '@/components/DevisSteps'
import { METRE_TONE } from '@/components/MetresCard'
import { Banner, Card, Flash, Pill, btnGold, btnPrimary } from '@/components/ui'
import { generateDevisAction } from '@/lib/actions/metres'
import { requireStaff } from '@/lib/auth'
import { formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { firstMissing, scopeChoiceOf } from '@/lib/bordereau'
import { loadBordereau } from '@/lib/bordereau-data'
import { loadMetre } from '@/lib/metre-queries'
import { getProjectTypes } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).metres.table.heading }
}

/**
 * «حضّر الديفي» كيما الماكيت (صاحب المشروع، 28–29/11/2026: «نحب الديزاين هذايا كل شيء هكا مع بعضه»): المسار فوق
 * (المشاريع › ملف المشروع › الديفي)، العنوان والمشروع («دار فردية • 100 م² • صفاقس · PRJ-…»)، «مسوّدة» و«نسخة»، ومن
 * تحتهم الجدول وشريط المجاميع (components/BordereauTable). البلان واللصق في «استورد الكمّيات» (شاشة وحدها).
 */
export default async function MetrePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string; n?: string; unknown?: string; noqty?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const m = t.metres
  const b = m.table
  const session = await requireStaff(locale, 'estimates.read')
  const has = (p: string) => session.permissions.has(p)
  if (!isUuid(id)) notFound()

  const loaded = await loadMetre(id)
  if (!loaded) notFound()
  const { metre, project } = loaded
  const draft = metre.status === 'draft'
  // «في بند» · «في بندين» · «في 3 بنود» · «في 11 بند» (as in BordereauTable)
  const count = (n: number) =>
    n === 1 ? (
      b.countOne
    ) : n === 2 && locale === 'ar' ? (
      b.countTwo
    ) : (
      <>
        <span className="num">{formatQuantity(n)}</span> {n <= 10 ? b.countFew : b.countMany}
      </>
    )
  // المسار في نفس الشاشة (29/11/2026): المطلب، الديفي التقديري والنهائي متاع المشروع.
  // السرعة (V4، 07/12): يتقرا مع الجدول (كان رحلتين بعدو): حالات الإصدارات وحدها تستنّى الميتريات.
  const pathRead = Promise.all([
    // a sheet with a quote: its own version («service» metre), or a quote made from it («افتح الميتري» → «صادق»: estimate_id).
    // Before 08/12 only the first kind counted, so an approved «افتح الميتري» estimate showed «مازال» (manager's walk)
    sb().from('metres').select('id, kind, version_id, estimate_id, created_at').eq('project_id', project.id).or('version_id.not.is.null,estimate_id.not.is.null').order('created_at', { ascending: false }),
    sb().from('housing_requests').select('id, ref').eq('project_id', project.id).is('deleted_at', null).order('created_at').limit(1).maybeSingle(),
  ]).then(async ([{ data: workData }, { data: requestRow }]) => {
    const sheets = (workData ?? []) as { id: string; kind: string; version_id: string | null; estimate_id: string | null }[]
    const versionIds = sheets.map((w) => w.version_id).filter((v): v is string => !!v)
    const estimateIds = sheets.filter((w) => !w.version_id && w.estimate_id).map((w) => w.estimate_id as string)
    const [{ data: byId }, { data: byEstimate }] = await Promise.all([
      versionIds.length ? sb().from('estimate_versions').select('id, status').in('id', versionIds) : Promise.resolve({ data: [] }),
      estimateIds.length ? sb().from('estimate_versions').select('id, estimate_id, version_no, status').in('estimate_id', estimateIds).order('version_no', { ascending: false }) : Promise.resolve({ data: [] }),
    ])
    // the latest version of each quote made from a sheet
    const latest = new Map<string, { id: string; status: string }>()
    for (const v of (byEstimate ?? []) as { id: string; estimate_id: string; status: string }[]) if (!latest.has(v.estimate_id)) latest.set(v.estimate_id, v)
    const working = sheets.map((w) => ({ id: w.id, kind: w.kind, version_id: w.version_id ?? latest.get(w.estimate_id as string)?.id ?? '' })).filter((w) => w.version_id)
    const statusData = [...((byId ?? []) as { id: string; status: string }[]), ...latest.values()]
    return { working, requestRow, statusData }
  })
  const [data, types, governorates, { data: devisVersion }, { working, requestRow, statusData }] = await Promise.all([
    loadBordereau(metre),
    getProjectTypes(),
    getGovernorates(),
    // ميتري «خدمة» متاع إصدار (29/11/2026): هو الديفي هذا؛ وإلّا آخر إصدار من الديفي اللي خرج منو
    metre.version_id
      ? sb().from('estimate_versions').select('id, version_no, status').eq('id', metre.version_id).maybeSingle()
      : metre.estimate_id
        ? sb().from('estimate_versions').select('id, version_no, status').eq('estimate_id', metre.estimate_id).order('version_no', { ascending: false }).limit(1).maybeSingle()
        : Promise.resolve({ data: null }),
    pathRead,
  ])
  const statusOf = new Map(((statusData ?? []) as { id: string; status: string }[]).map((v) => [v.id, v.status]))
  const stepOf = (kind: string): DevisStep => {
    // this sheet is its own step: a metre opened with «افتح الميتري» has no version_id, so it is not in `working`, and its
    // chip said «مازال» even once its quote was approved (manager's walk, 08/12). Its status = its quote's latest version
    if (metre.kind === kind) return { metreId: metre.id, versionId: version?.id ?? '', status: version?.status ?? 'draft' }
    const w = working.find((x) => x.kind === kind)
    return w ? { metreId: w.id, versionId: w.version_id, status: statusOf.get(w.version_id) ?? 'draft' } : null
  }
  // الشطر يحدّد البنود (28/11/2026)، والتشطيبات اللي اختارها الحريف في نفس الجدول (29/11/2026)
  const choice = scopeChoiceOf(data.scope)
  const missingRow = firstMissing(data.rows)
  const version = devisVersion as { id: string; version_no: number; status: string } | null
  // كي يتبعث، «افتح الديفي» يحلّ الإصدار (للمصادقة)؛ الإصدار اللي مازال يتكتب يرجع لهنا وحدو
  const devisHref = version && !draft ? `/${locale}/admin/devis/${version.id}` : null

  // «دار فردية • 100 م² • صفاقس»: اللي ناقص ما يتكتبش
  const type = types.find((x) => x.code === project.project_type_code)
  const governorate = governorates.find((g) => g.code === project.governorate_code)
  const facts = [
    type ? nameOf(locale, type) : null,
    project.built_area_m2 ? (
      <>
        <span className="num">{formatQuantity(project.built_area_m2)}</span> {b.unitsShort.m2}
      </>
    ) : null,
    governorate ? nameOf(locale, governorate) : null,
  ].filter((x) => x !== null)
  const fileHref = `/${locale}/admin/projets/${project.id}?tab=etude#metres`

  return (
    <>
      {/* ── المسار ── */}
      <nav aria-label={b.crumbDevis} className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <Link href={`/${locale}/admin/projets`} className="hover:text-brand hover:underline">
          {b.crumbProjects}
        </Link>
        <span aria-hidden>‹</span>
        <Link href={fileHref} className="hover:text-brand hover:underline">
          {b.crumbProject}
        </Link>
        <span aria-hidden>‹</span>
        <span className="text-ink-soft">{b.crumbDevis}</span>
      </nav>

      {/* ── العنوان، المشروع، الحالة والنسخة ── */}
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="display text-3xl font-extrabold text-ink">{b.heading}</h1>
          <p id="metre-project" className="mt-1 text-sm">
            <span className="font-bold text-ink-soft">
              {facts.length > 0
                ? facts.map((f, i) => (
                    <span key={i}>
                      {i > 0 && <span className="mx-1.5 text-gold">•</span>}
                      {f}
                    </span>
                  ))
                : project.name}
            </span>
            <span className="num ms-3 text-xs text-muted">{ltr(project.ref)}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {metre.version_id && <Pill tone={metre.kind === 'definitif' ? 'green' : 'gold'}>{metre.kind === 'definitif' ? m.estimative.kindFinal : m.estimative.kindEstimative}</Pill>}
          <Pill tone={METRE_TONE[metre.status as keyof typeof METRE_TONE] ?? 'gray'}>{draft ? b.draft : b.sent}</Pill>
          <span id="metre-version" className="text-xs text-muted">
            {b.version} <span className="num">{formatQuantity(version?.version_no ?? 1)}</span>
          </span>
        </div>
      </header>

      <DevisSteps
        locale={locale}
        t={t}
        metreId={metre.id}
        kind={metre.kind}
        sent={!draft}
        versionId={metre.version_id ?? version?.id ?? null}
        request={(requestRow as { id: string; ref: string } | null) ?? null}
        estimative={stepOf('approximatif')}
        final={stepOf('definitif')}
        // the final comes from an APPROVED estimate (owner 29/11: «الفينال هو المصادق عليه»). Before that, the loud
        // button on a sheet still being filled took the manager to a new empty «نهائي» sheet (manager's walk, 08/12)
        canFinal={has('estimates.prepare') && stepOf('approximatif')?.status === 'validated'}
      />
      {metre.version_id && metre.kind === 'approximatif' && <p className="-mt-2 mb-4 text-xs text-muted">{m.estimative.estimativeNote}</p>}

      {/* the next step at the top (manager's walk, 08/12): on a phone the sheet is ~15 000 px and its one button sits under
          the last line. Here: what's missing + «0 = not needed» (was hidden in each line's «…»), or the jump to «صادق» */}
      {draft && choice && (missingRow || (data.totals.complete && has('estimates.prepare'))) && (
        <div id="metre-next" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-gold-light/60 bg-gold-soft px-4 py-3 text-sm">
          {missingRow ? (
            <>
              <p className="min-w-0 flex-1">
                <b className="text-ink">
                  {b.missingLine}{' '}
                  {data.totals.qtyMissing > 0 && (
                    <>
                      {b.missingQty} {count(data.totals.qtyMissing)}
                    </>
                  )}
                  {data.totals.qtyMissing > 0 && data.totals.priceMissing > 0 && ` ${b.and}`}
                  {data.totals.priceMissing > 0 && (
                    <>
                      {b.missingPrice} {count(data.totals.priceMissing)}
                    </>
                  )}
                </b>
                {data.totals.qtyMissing > 0 && <span id="metre-zero-hint" className="block text-xs text-ink-soft">{b.notNeededHint}</span>}
              </p>
              <a id="metre-next-go" href={`#b-${missingRow.item.code}`} className={btnGold}>
                {b.complete} ‹
              </a>
            </>
          ) : (
            <a id="metre-next-go" href="#bordereau-actions" className={btnGold}>
              {has('estimates.validate') ? t.admin3.devis.approve : b.send} ↓
            </a>
          )}
        </div>
      )}

      <Flash ok={sp.ok} err={sp.err} t={t} />
      {/* نتيجة «استورد الكمّيات» فوق الجدول */}
      {sp.ok === 'metre_imported' && (sp.unknown || sp.noqty) && (
        <div className="mb-4 grid gap-2">
          {sp.n && (
            <Banner tone="ok">
              {m.imported} <span className="num">{ltr(sp.n)}</span>
            </Banner>
          )}
          {sp.unknown && (
            <Banner tone="warn">
              {m.unknown} <span dir="ltr" className="num">{sp.unknown}</span>
            </Banner>
          )}
          {sp.noqty && (
            <Banner tone="info">
              {m.noQuantity} <span dir="ltr" className="num">{sp.noqty}</span>
            </Banner>
          )}
        </div>
      )}

      <BordereauTable
        locale={locale}
        t={t}
        metreId={metre.id}
        rows={data.rows}
        picks={data.picks}
        totals={data.totals}
        scope={choice}
        draft={draft}
        canQty={has('estimates.metre')}
        canPrice={has('estimates.prices')}
        canSend={has('estimates.prepare')}
        canValidate={has('estimates.validate')}
        versionNo={version?.version_no ?? null}
        devisHref={devisHref}
        vatRate={data.vat_rate}
      />

      {/* الشاشة المفصّلة القديمة متاع الديفي (موادّ، معدّات، نقل): ما تنحّاتش، بانت بالرابط هذا (29/11/2026) */}
      {draft && metre.version_id && has('estimates.prepare') && (
        <p className="mt-3 text-xs text-muted">
          <Link id="metre-devis-detail" href={`/${locale}/admin/devis/${metre.version_id}?vue=detail`} className="underline underline-offset-4 hover:text-brand">
            {b.detailView}
          </Link>
        </p>
      )}

      {/* ميتري تصادق عليه قبل «حضّر الديفي» وما خرجش منو ديفي: الطريق القديم */}
      {metre.status === 'validated' && !version && has('estimates.prepare') && (
        <div className="mt-5">
          <Card title={m.devis} hint={m.devisHint}>
            <form action={generateDevisAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="metre_id" value={metre.id} />
              <button type="submit" className={btnPrimary}>
                {m.devis}
              </button>
            </form>
          </Card>
        </div>
      )}
    </>
  )
}
