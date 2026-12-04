import Link from 'next/link'
import { notFound } from 'next/navigation'
import BoardView from '@/components/BoardView'
import PublicHeader from '@/components/PublicHeader'
import { btnGhost } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { getBoardByToken } from '@/lib/board-queries'
import { formatQuantity } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'
import { pageSeo } from '@/lib/seo'

export async function generateMetadata({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale: rawLocale, token } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  return { ...pageSeo(locale, `/projet/${token}`, t), title: t.choices.sharedTitle, robots: { index: false, follow: false } }
}

/**
 * رابط المشاركة — «يقعد هو ومرتو يديفلوبي ويختار» (صاحب المشروع، 18/11/2026).
 *
 * من عنده الرابط يقرأ اللوحة، بلا حساب. للقراءة وحدها: لا عملية هنا، ولا معطى عن
 * صاحبها غير اسمه. الرمز عشوائي طويل؛ رمزٌ خاطئ = صفحة غير موجودة.
 */
export default async function SharedProjectPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale: rawLocale, token } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const c = t.choices
  const [session, board] = await Promise.all([getSession(), getBoardByToken(token)])
  if (!board) notFound()
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path={`/projet/${token}`} />

      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{c.sharedTitle}</h1>
        <p className="mt-1 text-sm text-muted">
          {c.sharedBy} {board.owner} · {t.requests.types[board.project.housing_type]} · <span className="num">{formatQuantity(board.project.area_m2)}</span> {t.projects.squareMeters} ·{' '}
          <span className="num">{floorLabel(board.project.floors)}</span>
        </p>
        {board.architect && (
          <p className="mt-1 text-sm text-ink-soft">
            {c.architect}:{' '}
            <Link href={`/${locale}/partenaires/${partnerSlug(board.architect.ref)}`} className="font-semibold text-brand underline underline-offset-4">
              {board.architect.company_name}
            </Link>
          </p>
        )}
        <div className="mt-5">
          <BoardView lines={board.lines} totals={board.totals} categories={board.categories} taxMode={board.tax_mode} locale={locale} t={t} amenagement={board.project.work_kind === 'amenagement'} />
        </div>
        <div className="mt-5">
          <Link href={`/${locale}/choix`} className={btnGhost}>
            {c.title}
          </Link>
        </div>
      </main>
    </div>
  )
}
