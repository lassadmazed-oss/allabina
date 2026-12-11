import { Notice, PageHead } from '@/components/admin/kit'
import { btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import { saveOpeningSettingsAction } from '@/lib/actions/referrals'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { formatQuantity } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ALTERNATES, architectCoverage, categoryCoverage, isReady, openingChecks } from '@/lib/opening'
import { getOpeningPartners, getOpeningSettings, getTrials, getVisibleExamples } from '@/lib/opening-queries'
import { SUPPLIER_CATEGORIES, isTrade } from '@/lib/partners'
import { PLAN_GOALS } from '@/lib/prospect-report'
import { getGovernorates } from '@/lib/queries'
import KeepFold from '@/components/admin/kit/KeepFold'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).opening.title }
}

/**
 * «وقتاش نفتحو للعموم؟» (خطّة الشركاء، الفصل 5): «ما نستناوش بالضرورة اكتمال الـ500 والـ50 … نستناو التغطية والجودة».
 * الشروط الأربعة، كلّ واحد بأرقامو، وولاية كي تحبّ (صفاقس أوّلاً). يقرا من الشركاء المقبولين نيشان، موش من الـCRM.
 * Admin compact (owner 08/12/2026, part B): no lede; the verdict and the two goals first; each of the four conditions
 * folded behind one line (✓/✗ and its number).
 */
export default async function OpeningPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string; wilaya?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const o = t.opening
  // speed (11/12/2026): the page's reads need no session: they start with the session check (a refused session drops them)
  const reads = started(Promise.all([getOpeningSettings(), getOpeningPartners(), getVisibleExamples(), getTrials(), getGovernorates()]))
  const session = await requireStaff(locale, 'suppliers.read')
  const canManage = session.permissions.has('suppliers.followup')
  const wilaya = sp.wilaya && /^\d{2}$/.test(sp.wilaya) ? sp.wilaya : null

  const [settings, partners, examples, trials, governorates] = await reads
  const basic = settings.basic_categories
  const categories = categoryCoverage(basic, partners, wilaya)
  const architects = architectCoverage(partners, wilaya)
  const checks = openingChecks({
    basic,
    categories,
    architects,
    visibleExamples: examples.partners.length,
    visibleExampleArticles: examples.articles,
    visibleTestAds: examples.ads,
    acceptedQuotes: trials.acceptedQuotes,
    workedMissions: trials.workedMissions,
  })
  const ready = isReady(checks)
  const ok = new Map(checks.map((c) => [c.key, c.ok]))
  const activatedSuppliers = partners.filter((p) => p.activated && p.trade !== 'banque' && p.trade !== 'architecte' && p.trade !== 'architecteinterieur').length
  const activatedArchitects = partners.filter((p) => p.activated && (p.trade === 'architecte' || p.trade === 'architecteinterieur')).length
  const tradeName = (code: string) => (isTrade(code) ? t.partners.trades[code] : code)
  const mark = (good: boolean | undefined) => (
    <span aria-hidden className={`inline-grid size-6 shrink-0 place-items-center rounded-full text-sm font-bold ${good ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad'}`}>
      {good ? '✓' : '✗'}
    </span>
  )
  const path = `/${locale}/admin/prospection/ouverture`

  const okCategories = categories.filter((c) => c.ok).length
  const okArchitects = architects.filter((a) => a.ok).length

  return (
    <>
      <PageHead title={o.title} back={{ href: `/${locale}/admin/fournisseurs`, label: t.v4adminAreas.board.title }}>
        <form method="get" action={path} className="flex flex-wrap items-center gap-2">
          <select id="opening-wilaya" name="wilaya" defaultValue={wilaya ?? ''} aria-label={o.governorate} className="ui-input w-auto">
            <option value="">{o.allGovernorates}</option>
            {governorates.map((g) => (
              <option key={g.code} value={g.code}>
                {nameOf(locale, g)}
              </option>
            ))}
          </select>
          <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
            {t.prospects.filters.apply}
          </button>
        </form>
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      <p id="opening-verdict" data-ready={ready ? '1' : '0'} className={`mb-2.5 rounded-xl px-3 py-2 text-sm font-semibold ${ready ? 'bg-ok-soft text-ok' : 'bg-warn-soft text-warn'}`}>
        {ready ? o.ready : o.notReady}
      </p>

      {/* ── أهداف الخطّة: رقمين في سطر ── */}
      <ul className="mb-2.5 grid grid-cols-2 gap-2" aria-label={o.goals}>
        <li id="opening-suppliers" className="rounded-xl border border-line bg-surface px-3 py-1.5">
          <p className="num display text-xl font-bold text-brand">
            {formatQuantity(activatedSuppliers)} <span className="text-sm font-normal text-muted">/ {formatQuantity(PLAN_GOALS.suppliers)}</span>
          </p>
          <p className="text-xs text-muted">{t.prospects.report.activated.suppliers}</p>
        </li>
        <li id="opening-architects" className="rounded-xl border border-line bg-surface px-3 py-1.5">
          <p className="num display text-xl font-bold text-brand">
            {formatQuantity(activatedArchitects)} <span className="text-sm font-normal text-muted">/ {formatQuantity(PLAN_GOALS.architects)}</span>
          </p>
          <p className="text-xs text-muted">{t.prospects.report.activated.architects}</p>
        </li>
      </ul>

      <div className="ak-folds">
        {/* ── 1. المزوّدين البدلاء ── */}
        <details className="ak-fold" open={canManage && basic.length === 0}>
          <summary>
            <span className="inline-flex items-center gap-2 align-middle">
              {mark(ok.get('categories'))} {o.categories.title}
              <span className="num text-sm text-muted">
                · {formatQuantity(okCategories)} / {formatQuantity(categories.length)}
              </span>
            </span>
          </summary>
          <div>
            <p className="mb-2 text-xs text-muted">
              {basic.length === 0 ? o.categories.noneChosen : o.categories.rule} — {o.categories.hint}
            </p>
            {categories.length > 0 && (
              <table id="opening-categories" className="mb-3 w-full text-sm">
                <tbody>
                  {categories.map((c) => (
                    <tr key={c.trade} data-ok={c.ok ? '1' : '0'} className="border-t border-line">
                      <td className="py-1">{tradeName(c.trade)}</td>
                      <td className="py-1 text-end">
                        <span className={`num font-semibold ${c.ok ? 'text-ok' : 'text-bad'}`}>{formatQuantity(c.active)}</span>
                        <span className="text-xs text-muted"> / {ALTERNATES}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {canManage && (
              <details className="rounded-lg border border-line p-3" open={basic.length === 0}>
                <summary className="cursor-pointer text-sm font-semibold text-ink">{o.categories.choose}</summary>
                <form action={saveOpeningSettingsAction} className="mt-3 grid gap-3">
                  <input type="hidden" name="locale" value={locale} />
                  {/* ~45 categories: in columns (2 on a phone), not one long column — it opens by itself until some are chosen */}
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 @3xl:grid-cols-3 @5xl:grid-cols-4">
                    {SUPPLIER_CATEGORIES.map((c) => (
                      <label key={c} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" name="basic" value={c} defaultChecked={basic.includes(c)} className="size-4" />
                        {tradeName(c)}
                      </label>
                    ))}
                  </div>
                  <div>
                    <button type="submit" className={`${btnGhost} ${btnSmall} min-h-10`}>
                      {o.categories.save}
                    </button>
                  </div>
                </form>
              </details>
            )}
          </div>
        </details>

        {/* ── 2. المعماريين حسب الخدمة ── */}
        <details className="ak-fold">
          <summary>
            <span className="inline-flex items-center gap-2 align-middle">
              {mark(ok.get('architects'))} {o.architects.title}
              <span className="num text-sm text-muted">
                · {formatQuantity(okArchitects)} / {formatQuantity(architects.length)}
              </span>
            </span>
          </summary>
          <div>
            <p className="mb-2 text-xs text-muted">
              {o.architects.rule} — {o.architects.hint}
            </p>
            <ul id="opening-architects-types" className="grid gap-1 text-sm">
              {architects.map((a) => (
                <li key={a.type} data-ok={a.ok ? '1' : '0'} className="flex justify-between border-t border-line py-1">
                  <span>{t.missions.kinds[a.type as keyof typeof t.missions.kinds] ?? a.type}</span>
                  <span className={`num font-semibold ${a.ok ? 'text-ok' : 'text-bad'}`}>{formatQuantity(a.available)}</span>
                </li>
              ))}
            </ul>
          </div>
        </details>

        {/* ── 3. ما فمّاش وهمي ظاهر ── */}
        <details className="ak-fold">
          <summary>
            <span className="inline-flex items-center gap-2 align-middle">
              {mark(ok.get('examples'))} {o.examples.title}
              <span className="num text-sm text-muted">· {formatQuantity(examples.partners.length + examples.articles + examples.ads)}</span>
            </span>
          </summary>
          <div>
            <p className="mb-2 text-xs text-muted">
              {ok.get('examples') ? o.examples.clean : o.examples.dirty} — {o.examples.hint}
            </p>
            <dl id="opening-examples" className="grid grid-cols-3 gap-1 text-sm">
              <div>
                <dt className="text-xs text-muted">{o.examples.partners}</dt>
                <dd className="num font-semibold">{formatQuantity(examples.partners.length)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{o.examples.articles}</dt>
                <dd className="num font-semibold">{formatQuantity(examples.articles)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{o.examples.ads}</dt>
                <dd className="num font-semibold">{formatQuantity(examples.ads)}</dd>
              </div>
            </dl>
          </div>
        </details>

        {/* ── 4. التجربة العملية ── */}
        <details className="ak-fold">
          <summary>
            <span className="inline-flex items-center gap-2 align-middle">
              {mark(ok.get('trial_quote') && ok.get('trial_mission'))} {o.trials.title}
              <span className="num text-sm text-muted">
                · {formatQuantity(trials.acceptedQuotes)} / {formatQuantity(trials.workedMissions)}
              </span>
            </span>
          </summary>
          <div>
            <p className="mb-2 text-xs text-muted">{o.trials.hint}</p>
            <ul id="opening-trials" className="grid gap-2 text-sm">
              <li className="flex items-center gap-2">
                {mark(ok.get('trial_quote'))} {o.trials.quote} <span className="num text-xs text-muted">({formatQuantity(trials.acceptedQuotes)})</span>
              </li>
              <li className="flex items-center gap-2">
                {mark(ok.get('trial_mission'))} {o.trials.mission} <span className="num text-xs text-muted">({formatQuantity(trials.workedMissions)})</span>
              </li>
            </ul>
          </div>
        </details>
      </div>
      <p className="mt-2 text-xs text-muted">{o.goalsNote}</p>
    </>
  )
}
