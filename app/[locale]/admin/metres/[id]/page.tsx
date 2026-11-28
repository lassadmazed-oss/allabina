import Link from 'next/link'
import { notFound } from 'next/navigation'
import BordereauTable from '@/components/BordereauTable'
import { METRE_TONE } from '@/components/MetresCard'
import { Banner, Card, Field, Flash, PageHeader, Pill, btnGhost, btnPrimary, inputCls } from '@/components/ui'
import { generateDevisAction, importMetreAction, saveMetreAction, validateMetreAction } from '@/lib/actions/metres'
import { requireStaff } from '@/lib/auth'
import { getLots } from '@/lib/estimates'
import { formatDate, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getProjectDocuments } from '@/lib/gestion'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { bordereauRows, bordereauTotals } from '@/lib/bordereau'
import { boardRequestOf, sentChoices } from '@/lib/choice-devis-apply'
import { getBordereauLibrary, loadMetre } from '@/lib/metre-queries'
import { METRE_KINDS, METRE_LIMITS } from '@/lib/metres'
import { cleanScope, inScope } from '@/lib/price-status'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).metres.title }
}

/** نسبة الأداء اللي يتعمل بيها كلّ ديفي جديد (estimate_versions.vat_rate، الافتراضي في القاعدة) */
const DEVIS_VAT_RATE = 19

/**
 * الميتري — من البلان إلى الديفي، المرحلة الأولى نصف آلية (صاحب المشروع، 20/11/2026): كمّية لكلّ بند
 * من البوردرو مع كيف حُسبت ومن أين جاءت؛ تُكتب أو تُلصق من جدول؛ المسؤول التقني يصادق؛ ثمّ الديفي.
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
  const session = await requireStaff(locale, 'estimates.read')
  const has = (p: string) => session.permissions.has(p)
  if (!isUuid(id)) notFound()

  const loaded = await loadMetre(id)
  if (!loaded) notFound()
  const { metre, lines, project } = loaded
  const draft = metre.status === 'draft'
  // المتري علامة، والديفي منه علامة أخرى (25/11/2026)
  const canEdit = draft && has('estimates.metre')
  const [lots, library, docs, { data: devisVersion }, choiceRequest] = await Promise.all([
    getLots(),
    getBordereauLibrary(),
    getProjectDocuments({ project_id: project.id }),
    metre.estimate_id
      ? sb().from('estimate_versions').select('id').eq('estimate_id', metre.estimate_id).order('version_no', { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
    boardRequestOf(project.id),
  ])
  // قطع اختارها الحريف («مشروعي»): تتزاد للديفي فوق مجموع البوردرو (28/11/2026)
  const clientPicks = choiceRequest ? ((await sentChoices(choiceRequest))?.choices.length ?? 0) : 0
  const plans = docs.filter((d) => d.kind === 'plan')
  const plan = plans.find((d) => d.id === metre.plan_document_id)
  const priced = lines.filter((x) => x.quantity > 0).length
  // الأشغال المطلوبة (26/11/2026): لوط برّاها يقعد في الميتري وما يدخلش للديفي
  const scope = cleanScope(project.work_scope)
  const scopeNames = (scope ?? []).map((p) => t.scope.parts[p]).join(' · ')

  // البوردرو (28/11/2026): كلّ بنود النطاق من الأوّل، والبنود اللي برّاه كان فيها كمّية
  const quantities = new Map<string, number>()
  for (const x of lines) if (x.work_item_id) quantities.set(x.work_item_id, (quantities.get(x.work_item_id) ?? 0) + x.quantity)
  const partOf = new Map(lots.map((l) => [l.id, l.stage_part]))
  const shown = library.items.filter((w) => inScope(partOf.get(w.work_category_id), scope) || (quantities.get(w.id) ?? 0) > 0)
  const pricing = { margin_rate: library.margin_rate, vat_rate: DEVIS_VAT_RATE }
  const rows = bordereauRows(shown, quantities, pricing)
  const totals = bordereauTotals(
    rows.filter((r) => inScope(partOf.get(r.item.work_category_id), scope)),
    pricing
  )
  const tableLots = lots
    .filter((l) => rows.some((r) => r.item.work_category_id === l.id))
    .map((l) => ({ id: l.id, name_ar: l.name_ar, name_fr: l.name_fr, outside: !inScope(l.stage_part, scope) }))

  return (
    <>
      <PageHeader
        title={metre.title}
        lede={`${ltr(metre.ref)} · ${m.kinds[metre.kind as keyof typeof m.kinds] ?? metre.kind}`}
        action={<Pill tone={METRE_TONE[metre.status as keyof typeof METRE_TONE] ?? 'gray'}>{(m.statuses as Record<string, string>)[metre.status] ?? metre.status}</Pill>}
      />
      <p className="-mt-3 mb-4 text-sm">
        {m.project}{' '}
        <Link href={`/${locale}/admin/projets/${project.id}?tab=etude#metres`} className="font-semibold text-brand underline-offset-4 hover:underline">
          {project.name}
        </Link>{' '}
        <span className="num text-xs text-muted">{ltr(project.ref)}</span>
      </p>
      <p id="metre-scope" className="-mt-2 mb-4 text-sm">
        <span className="text-muted">{t.scope.title}: </span>
        <span className="font-semibold">{scope ? scopeNames : t.scope.all}</span>
      </p>
      <Flash ok={sp.ok} err={sp.err} t={t} />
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
      <div className="mb-4">
        <Banner tone={draft ? 'info' : 'ok'}>
          {draft ? m.draftBanner : m.frozenBanner}
          {metre.validated_at && (
            <span className="block text-xs">
              {m.validatedBy} {metre.validator?.full_name ?? '—'} · <span className="num">{formatDate(metre.validated_at)}</span>
            </span>
          )}
        </Banner>
      </div>

      {/* ── البلان ── */}
      <Card title={m.plan}>
        {plan ? (
          <a href={`/api/files/project/${plan.id}`} target="_blank" rel="noopener" className="font-semibold text-brand underline-offset-4 hover:underline">
            {plan.title}
          </a>
        ) : (
          <p className="text-sm text-muted">{plans.length === 0 ? m.noPlans : m.noPlan}</p>
        )}
        {canEdit && (
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-semibold text-brand">{m.settings}</summary>
            <form action={saveMetreAction} className="mt-3 grid gap-3 sm:grid-cols-2 @xl:grid-cols-[1fr_10rem_14rem]">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="metre_id" value={metre.id} />
              <Field label={m.titleLabel}>
                <input id="m-title" name="title" required minLength={2} maxLength={METRE_LIMITS.title} defaultValue={metre.title} className="ui-input" />
              </Field>
              <Field label={m.kind} hint={m.kindHints[metre.kind as keyof typeof m.kindHints]}>
                <select id="m-kind" name="kind" defaultValue={metre.kind} className="ui-input">
                  {METRE_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {m.kinds[k]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={m.plan}>
                <select id="m-plan" name="plan_document_id" defaultValue={metre.plan_document_id ?? ''} className="ui-input">
                  <option value="">{m.noPlan}</option>
                  {plans.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-2 lg:col-span-3">
                <Field label={m.notes} optional={t.common.optional}>
                  <input id="m-notes" name="notes" maxLength={METRE_LIMITS.notes} defaultValue={metre.notes ?? ''} className="ui-input" />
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
      </Card>

      <BordereauTable
        locale={locale}
        t={t}
        metreId={metre.id}
        lots={tableLots}
        rows={rows}
        totals={totals}
        margin={library.margin_rate}
        vat={DEVIS_VAT_RATE}
        canEdit={canEdit}
        canPrice={has('rates.workitems')}
        clientPicks={clientPicks}
      />

      {canEdit && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          {/* ── لصق من جدول ── */}
          <section id="import" className="scroll-mt-4">
            <Card title={m.importTitle} hint={m.importHint}>
              <form action={importMetreAction} className="grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="metre_id" value={metre.id} />
                <textarea id="import-paste" name="paste" required rows={8} dir="ltr" placeholder={'1.1\t136,16\t8,60 × 14,50\tmesuré\n3.6\t137,70\tpièce par pièce\testimé'} className={`${inputCls} num font-mono text-xs`} />
                <div>
                  <button type="submit" className={btnGhost}>
                    {m.import}
                  </button>
                </div>
              </form>
            </Card>
          </section>
        </div>
      )}

      {/* ── المصادقة والديفي ── */}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {draft && has('estimates.validate') && (
          <Card title={m.validate} hint={m.validateHint}>
            <form action={validateMetreAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="metre_id" value={metre.id} />
              <button type="submit" disabled={priced === 0} className={btnPrimary}>
                {m.validate}
              </button>
            </form>
          </Card>
        )}
        {metre.status === 'validated' && (
          <Card title={m.devis} hint={m.devisHint}>
            {devisVersion ? (
              <Link href={`/${locale}/admin/devis/${(devisVersion as { id: string }).id}`} className={btnPrimary}>
                {m.devisOpen}
              </Link>
            ) : (
              has('estimates.prepare') && (
                <form action={generateDevisAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="metre_id" value={metre.id} />
                  <button type="submit" className={btnPrimary}>
                    {m.devis}
                  </button>
                </form>
              )
            )}
          </Card>
        )}
      </div>
    </>
  )
}
