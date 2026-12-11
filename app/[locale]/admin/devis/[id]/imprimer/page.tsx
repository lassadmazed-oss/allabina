import Link from 'next/link'
import { notFound } from 'next/navigation'
import EstimateDocument from '@/components/EstimateDocument'
import PrintButton from '@/components/PrintButton'
import { Banner, btnGhost, btnGold } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { versionTotals } from '@/lib/calc'
import { loadVersion } from '@/lib/estimates'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getItemExcludes } from '@/lib/metre-queries'
import { getAllUnits } from '@/lib/queries'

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
export default async function EstimatePrintPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  // speed (Agent 1, 11/12/2026): the quote needs only its id — it starts with the session, and the lines' exclusions as
  // soon as it is here (they waited for the page to render). Same gates, same order; a bad id reads nothing
  const valid = isUuid(id)
  const loadedRead = started(valid ? loadVersion(id) : Promise.resolve(null))
  const unitsRead = started(getAllUnits())
  const excludesRead = started(loadedRead.then((l) => (l ? getItemExcludes(l.items.map((i) => i.work_item_id), locale) : {})))
  await requireStaff(locale, 'estimates.read')
  if (!valid) notFound()

  const [loaded, units] = await Promise.all([loadedRead, unitsRead])
  if (!loaded) notFound()
  const { version, items } = loaded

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
      </div>
      {mismatch && (
        <div className="no-print mb-4">
          <Banner tone="bad">{t.estimates.mismatch}</Banner>
        </div>
      )}

      <EstimateDocument loaded={loaded} units={units} locale={locale} t={t} excludes={await excludesRead} />
    </>
  )
}
