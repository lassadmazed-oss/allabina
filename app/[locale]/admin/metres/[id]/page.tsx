import Link from 'next/link'
import { notFound } from 'next/navigation'
import BordereauTable from '@/components/BordereauTable'
import { METRE_TONE } from '@/components/MetresCard'
import { Banner, Card, Flash, Pill, btnPrimary } from '@/components/ui'
import { generateDevisAction } from '@/lib/actions/metres'
import { requireStaff } from '@/lib/auth'
import { getLots } from '@/lib/estimates'
import { formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { type BordereauLine, bordereauRows, bordereauTotals, scopeChoiceOf } from '@/lib/bordereau'
import { boardRequestOf, sentChoices } from '@/lib/choice-devis-apply'
import { getBordereauLibrary, loadMetre } from '@/lib/metre-queries'
import { cleanScope, inScope } from '@/lib/price-status'
import { getProjectTypes } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).metres.table.heading }
}

/** نسبة الأداء اللي يتعمل بيها كلّ ديفي جديد (estimate_versions.vat_rate، الافتراضي في القاعدة) */
const DEVIS_VAT_RATE = 19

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
  const { metre, lines, project } = loaded
  const draft = metre.status === 'draft'
  const [lots, library, types, governorates, { data: devisVersion }, choiceRequest] = await Promise.all([
    getLots(),
    getBordereauLibrary(),
    getProjectTypes(),
    getGovernorates(),
    metre.estimate_id
      ? sb().from('estimate_versions').select('id, version_no').eq('estimate_id', metre.estimate_id).order('version_no', { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
    boardRequestOf(project.id),
  ])
  // قطع اختارها الحريف («مشروعي»): تتزاد للديفي فوق مجموع البوردرو (28/11/2026)
  const clientPicks = choiceRequest ? ((await sentChoices(choiceRequest))?.choices.length ?? 0) : 0
  // الشطر يحدّد البنود (28/11/2026): بلاه، الشاشة تطلب الاختيار قبل الجدول
  const scope = cleanScope(project.work_scope)
  const choice = scopeChoiceOf(scope)

  // «حضّر الديفي»: كلّ بنود الشطر، مرتّبين باللوطات، بكمّية الميتري وسوم البيع متاع المشروع هذا
  const byItem = new Map<string, BordereauLine>()
  for (const x of lines) if (x.work_item_id) byItem.set(x.work_item_id, { quantity: x.quantity, sale_rate: x.sale_rate, detail: x.detail })
  const partOf = new Map(lots.map((l) => [l.id, l.stage_part]))
  const lotOrder = new Map(lots.map((l, i) => [l.id, i]))
  const shown = scope
    ? library.items
        .filter((w) => inScope(partOf.get(w.work_category_id), scope))
        .map((w, i) => ({ w, i }))
        .sort((x, y) => (lotOrder.get(x.w.work_category_id) ?? 0) - (lotOrder.get(y.w.work_category_id) ?? 0) || x.i - y.i)
        .map(({ w }) => w)
    : []
  const rows = bordereauRows(shown, byItem, library.margin_rate)
  const totals = bordereauTotals(rows, DEVIS_VAT_RATE)
  const version = devisVersion as { id: string; version_no: number } | null
  const devisHref = version ? `/${locale}/admin/devis/${version.id}` : null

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
          <Pill tone={METRE_TONE[metre.status as keyof typeof METRE_TONE] ?? 'gray'}>{draft ? b.draft : b.sent}</Pill>
          <span id="metre-version" className="text-xs text-muted">
            {b.version} <span className="num">{formatQuantity(version?.version_no ?? 1)}</span>
          </span>
        </div>
      </header>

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
        rows={rows}
        totals={totals}
        scope={choice}
        draft={draft}
        canQty={has('estimates.metre')}
        canPrice={has('estimates.prices')}
        canSend={has('estimates.prepare')}
        devisHref={devisHref}
        clientPicks={clientPicks}
      />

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
