import Link from 'next/link'
import { Card, Flash, PageHeader, btnGhost, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { saveOpeningSettingsAction } from '@/lib/actions/referrals'
import { requireStaff } from '@/lib/auth'
import { formatQuantity } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ALTERNATES, architectCoverage, categoryCoverage, isReady, openingChecks } from '@/lib/opening'
import { getOpeningPartners, getOpeningSettings, getTrials, getVisibleExamples } from '@/lib/opening-queries'
import { SUPPLIER_CATEGORIES, isTrade } from '@/lib/partners'
import { PLAN_GOALS } from '@/lib/prospect-report'
import { getGovernorates } from '@/lib/queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).opening.title }
}

/**
 * «وقتاش نفتحو للعموم؟» (خطّة الشركاء، الفصل 5): «ما نستناوش بالضرورة اكتمال الـ500 والـ50 … نستناو التغطية والجودة».
 * الشروط الأربعة، كلّ واحد بأرقامو، وولاية كي تحبّ (صفاقس أوّلاً). يقرا من الشركاء المقبولين نيشان، موش من الـCRM.
 */
export default async function OpeningPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string; wilaya?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const o = t.opening
  const session = await requireStaff(locale, 'suppliers.read')
  const canManage = session.permissions.has('suppliers.followup')
  const wilaya = sp.wilaya && /^\d{2}$/.test(sp.wilaya) ? sp.wilaya : null

  const [settings, partners, examples, trials, governorates] = await Promise.all([getOpeningSettings(), getOpeningPartners(), getVisibleExamples(), getTrials(), getGovernorates()])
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

  return (
    <>
      <PageHeader
        title={o.title}
        lede={o.lede}
        action={
          <Link href={`/${locale}/admin/prospection`} className={btnGhost}>
            {t.prospects.title}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <form method="get" action={path} className="mb-4 flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs text-muted">
          {o.governorate}
          <select id="opening-wilaya" name="wilaya" defaultValue={wilaya ?? ''} className={inputCls}>
            <option value="">{o.allGovernorates}</option>
            {governorates.map((g) => (
              <option key={g.code} value={g.code}>
                {nameOf(locale, g)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
          {t.prospects.filters.apply}
        </button>
      </form>

      <p id="opening-verdict" data-ready={ready ? '1' : '0'} className={`mb-5 rounded-xl px-4 py-3 text-base font-semibold ${ready ? 'bg-ok-soft text-ok' : 'bg-warn-soft text-warn'}`}>
        {ready ? o.ready : o.notReady}
      </p>

      <div className="grid gap-5">
        {/* ── أهداف الخطّة ── */}
        <Card title={o.goals} hint={t.prospects.report.activated.goalHint}>
          <ul className="grid grid-cols-2 gap-2">
            <li id="opening-suppliers" className="rounded-xl border border-line bg-surface px-3 py-2">
              <p className="num display text-2xl font-bold text-brand">
                {formatQuantity(activatedSuppliers)} <span className="text-sm font-normal text-muted">/ {formatQuantity(PLAN_GOALS.suppliers)}</span>
              </p>
              <p className="text-xs text-muted">{t.prospects.report.activated.suppliers}</p>
            </li>
            <li id="opening-architects" className="rounded-xl border border-line bg-surface px-3 py-2">
              <p className="num display text-2xl font-bold text-brand">
                {formatQuantity(activatedArchitects)} <span className="text-sm font-normal text-muted">/ {formatQuantity(PLAN_GOALS.architects)}</span>
              </p>
              <p className="text-xs text-muted">{t.prospects.report.activated.architects}</p>
            </li>
          </ul>
          <p className="mt-2 text-xs text-muted">{o.goalsNote}</p>
        </Card>

        {/* ── 1. المزوّدين البدلاء ── */}
        <Card title={o.categories.title} hint={o.categories.hint}>
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
            {mark(ok.get('categories'))} {basic.length === 0 ? o.categories.noneChosen : o.categories.rule}
          </p>
          {categories.length > 0 && (
            <table id="opening-categories" className="mb-4 w-full text-sm">
              <tbody>
                {categories.map((c) => (
                  <tr key={c.trade} data-ok={c.ok ? '1' : '0'} className="border-t border-line">
                    <td className="py-1.5">{tradeName(c.trade)}</td>
                    <td className="py-1.5 text-end">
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
                <div className="grid gap-1.5 sm:grid-cols-2">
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
        </Card>

        {/* ── 2. المعماريين حسب الخدمة ── */}
        <Card title={o.architects.title} hint={o.architects.hint}>
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
            {mark(ok.get('architects'))} {o.architects.rule}
          </p>
          <ul id="opening-architects-types" className="grid gap-1 text-sm">
            {architects.map((a) => (
              <li key={a.type} data-ok={a.ok ? '1' : '0'} className="flex justify-between border-t border-line py-1.5">
                <span>{t.missions.kinds[a.type as keyof typeof t.missions.kinds] ?? a.type}</span>
                <span className={`num font-semibold ${a.ok ? 'text-ok' : 'text-bad'}`}>{formatQuantity(a.available)}</span>
              </li>
            ))}
          </ul>
        </Card>

        {/* ── 3. ما فمّاش وهمي ظاهر ── */}
        <Card title={o.examples.title} hint={o.examples.hint}>
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
            {mark(ok.get('examples'))} {ok.get('examples') ? o.examples.clean : o.examples.dirty}
          </p>
          <dl id="opening-examples" className="grid gap-1 text-sm sm:grid-cols-3">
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
        </Card>

        {/* ── 4. التجربة العملية ── */}
        <Card title={o.trials.title} hint={o.trials.hint}>
          <ul id="opening-trials" className="grid gap-2 text-sm">
            <li className="flex items-center gap-2">
              {mark(ok.get('trial_quote'))} {o.trials.quote} <span className="num text-xs text-muted">({formatQuantity(trials.acceptedQuotes)})</span>
            </li>
            <li className="flex items-center gap-2">
              {mark(ok.get('trial_mission'))} {o.trials.mission} <span className="num text-xs text-muted">({formatQuantity(trials.workedMissions)})</span>
            </li>
          </ul>
        </Card>
      </div>
    </>
  )
}
