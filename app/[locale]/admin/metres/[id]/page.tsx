import Link from 'next/link'
import { notFound } from 'next/navigation'
import BordereauTable from '@/components/BordereauTable'
import DevisSteps, { type DevisStep } from '@/components/DevisSteps'
import { METRE_TONE } from '@/components/MetresCard'
import { Banner, Card, Flash, Pill, btnPrimary } from '@/components/ui'
import { generateDevisAction } from '@/lib/actions/metres'
import { requireStaff } from '@/lib/auth'
import { formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { scopeChoiceOf } from '@/lib/bordereau'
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
  // المسار في نفس الشاشة (29/11/2026): المطلب، الديفي التقديري والنهائي متاع المشروع.
  // السرعة (V4، 07/12): يتقرا مع الجدول (كان رحلتين بعدو): حالات الإصدارات وحدها تستنّى الميتريات.
  const pathRead = Promise.all([
    sb().from('metres').select('id, kind, version_id, created_at').eq('project_id', project.id).not('version_id', 'is', null).order('created_at', { ascending: false }),
    sb().from('housing_requests').select('id, ref').eq('project_id', project.id).is('deleted_at', null).order('created_at').limit(1).maybeSingle(),
  ]).then(async ([{ data: workData }, { data: requestRow }]) => {
    const working = (workData ?? []) as { id: string; kind: string; version_id: string }[]
    const { data: statusData } = working.length ? await sb().from('estimate_versions').select('id, status').in('id', working.map((w) => w.version_id)) : { data: [] }
    return { working, requestRow, statusData }
  })
  const [data, types, governorates, { data: devisVersion }, { working, requestRow, statusData }] = await Promise.all([
    loadBordereau(metre),
    getProjectTypes(),
    getGovernorates(),
    // ميتري «خدمة» متاع إصدار (29/11/2026): هو الديفي هذا؛ وإلّا آخر إصدار من الديفي اللي خرج منو
    metre.version_id
      ? sb().from('estimate_versions').select('id, version_no').eq('id', metre.version_id).maybeSingle()
      : metre.estimate_id
        ? sb().from('estimate_versions').select('id, version_no').eq('estimate_id', metre.estimate_id).order('version_no', { ascending: false }).limit(1).maybeSingle()
        : Promise.resolve({ data: null }),
    pathRead,
  ])
  const statusOf = new Map(((statusData ?? []) as { id: string; status: string }[]).map((v) => [v.id, v.status]))
  const stepOf = (kind: string): DevisStep => {
    const w = working.find((x) => x.kind === kind)
    return w ? { metreId: w.id, versionId: w.version_id, status: statusOf.get(w.version_id) ?? 'draft' } : null
  }
  // الشطر يحدّد البنود (28/11/2026)، والتشطيبات اللي اختارها الحريف في نفس الجدول (29/11/2026)
  const choice = scopeChoiceOf(data.scope)
  const version = devisVersion as { id: string; version_no: number } | null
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
        canFinal={has('estimates.prepare')}
      />
      {metre.version_id && metre.kind === 'approximatif' && <p className="-mt-2 mb-4 text-xs text-muted">{m.estimative.estimativeNote}</p>}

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
