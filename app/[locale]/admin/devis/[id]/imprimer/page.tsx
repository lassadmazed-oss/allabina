import Link from 'next/link'
import { notFound } from 'next/navigation'
import EstimateDocument from '@/components/EstimateDocument'
import PrintButton from '@/components/PrintButton'
import { Banner, btnGhost, btnGold } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { versionTotals } from '@/lib/calc'
import { loadVersion } from '@/lib/estimates'
import { faciliteFromParam, faciliteToParam } from '@/lib/facilite'
import { faciliteQuote } from '@/lib/facilite-quote'
import { chosenFacilite } from '@/lib/facilite-request'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import { getItemExcludes } from '@/lib/metre-queries'
import { getAllUnits } from '@/lib/queries'
import { getSimulatorConfig } from '@/lib/simulator-data'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).estimates.documentTitle }
}

/**
 * الديفي المفصَّل للطباعة (§12.4 «Devis estimatif» · السيناريو 8).
 *
 * صفحة تُطبع، لا ملفّ يُولَّد: المتصفّح يرسم العربية كما هي ويحفظها PDF من
 * نافذة الطباعة. ونفس القراءة ونفس الحساب كصفحة التحضير — ما يُطبع هو ما
 * حُضِّر. للإصدار المصادَق عليه تُعرض معطيات المشروع كما كانت يوم المصادقة.
 *
 * الوثيقة نفسها في components/EstimateDocument.tsx: هي التي يراها الحريف في حسابه
 * حين يُبعث له العرض (أسعار البيع في السطور، بلا سطر ربح).
 */
export default async function EstimatePrintPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ fac?: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  // speed (Agent 1, 11/12/2026): the quote needs only its id — it starts with the session, and the lines' exclusions as
  // soon as it is here (they waited for the page to render). Same gates, same order; a bad id reads nothing
  const valid = isUuid(id)
  const loadedRead = started(valid ? loadVersion(id) : Promise.resolve(null))
  const unitsRead = started(getAllUnits())
  const excludesRead = started(loadedRead.then((l) => (l ? getItemExcludes(l.items.map((i) => i.work_item_id), locale) : {})))
  const chosenRead = started(loadedRead.then((l) => (l ? chosenFacilite({ project: l.estimate.project_id }) : null)))
  const settingsRead = started(getSimulatorConfig())
  await requireStaff(locale, 'estimates.read')
  if (!valid) notFound()

  const [loaded, units] = await Promise.all([loadedRead, unitsRead])
  if (!loaded) notFound()
  const { version, items } = loaded

  // «ديفي في زوز أسوام» (22/12/2026): اللي اختارو الحريف في مطلبو؛ والفريق ينجم يحطّ اختيار آخر (تفاهمو في التليفون) ولّا ينحّيه
  const { fac } = await searchParams
  const [chosen, { facilite: settings }] = await Promise.all([chosenRead, settingsRead])
  const picked = faciliteFromParam(fac, settings)
  const facilite = faciliteQuote(loaded, picked ? { ...picked, yearlyRate: settings.yearlyRate } : fac === '0' ? null : chosen)
  const ft = FACILITE_TEXTS[locale]
  const current = facilite ? faciliteToParam(facilite.plan) : '0'

  const totals = versionTotals(items, version)
  const mismatch = version.status === 'validated' && version.total !== null && Math.round(version.total * 1000) !== Math.round(totals.total * 1000)

  return (
    <>
      {/* شريط الشاشة — لا يُطبع */}
      <div className="no-print mb-4 flex flex-wrap items-center gap-3">
        <PrintButton label={t.estimates.printAction} className={btnGold} />
        <Link href={`/${locale}/admin/devis/${id}`} className={btnGhost}>
          {t.estimates.backToEdit}
        </Link>
        <span className="text-xs text-muted">{t.estimates.printHint}</span>
        {settings.enabled && (
          <form method="get" id="print-facilite" className="flex items-center gap-2 text-sm">
            <label htmlFor="print-fac" className="font-semibold">
              {ft.quotePick}
            </label>
            <select id="print-fac" name="fac" defaultValue={current} className="ui-input w-auto">
              <option value="0">{ft.quoteNone}</option>
              {settings.downs.flatMap((down) =>
                settings.months.map((months) => (
                  <option key={`${down}-${months}`} value={faciliteToParam({ down, months })}>
                    {`\u2066${down}\u00a0%\u2069`} · {ft.time(months)}
                  </option>
                )),
              )}
            </select>
            <button type="submit" className={btnGhost}>
              {ft.quoteShow}
            </button>
          </form>
        )}
      </div>
      {mismatch && (
        <div className="no-print mb-4">
          <Banner tone="bad">{t.estimates.mismatch}</Banner>
        </div>
      )}

      <EstimateDocument loaded={loaded} units={units} locale={locale} t={t} excludes={await excludesRead} facilite={facilite} />
    </>
  )
}
