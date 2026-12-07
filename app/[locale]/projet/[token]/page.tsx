import Link from 'next/link'
import { notFound } from 'next/navigation'
import PublicHeader from '@/components/PublicHeader'
import { ArrowGlyph } from '@/components/ds/b6/parts'
import { Ic3d } from '@/components/ds/light'
import BoardV4, { boardPhoto } from '@/components/ds/v4/BoardV4'
import { getSession } from '@/lib/auth'
import { getBoardByToken } from '@/lib/board-queries'
import { formatQuantity } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds-b6.css'
import '@/styles/ds-v4.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale: rawLocale, token } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  return {
    ...pageSeo(locale, `/projet/${token}`, t),
    title: t.choices.sharedTitle,
    robots: { index: false, follow: false },
  }
}

/**
 * رابط المشاركة — «يقعد هو ومرتو يديفلوبي ويختار» (صاحب المشروع، 18/11/2026).
 *
 * من عنده الرابط يقرأ اللوحة، بلا حساب. للقراءة وحدها: لا عملية هنا، ولا معطى عن
 * صاحبها غير اسمه. الرمز عشوائي طويل؛ رمزٌ خاطئ = صفحة غير موجودة.
 *
 * V4 (07/12/2026): نفس لوحة «مشروعك» (components/ds/v4/BoardV4.tsx) للقراءة — الواجهة بتصويرة الدار واسم صاحبها،
 * الدار في سطر والمجموع بحروفو، والقطع بتصاورها؛ بلا تنحية ولا تبديل. الزرّ الوحيد: «ابدأ مشروعك إنت زادة».
 */
export default async function SharedProjectPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale: rawLocale, token } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const c = t.choices
  const x = t.v4public.projet
  const [session, board] = await Promise.all([getSession(), getBoardByToken(token)])
  if (!board) notFound()
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)
  const shop = board.project.work_kind === 'amenagement'

  return (
    <>
      <PublicHeader locale={locale} t={t} session={session} path={`/projet/${token}`} overlay />
      <div className="ds">
        <main id="main" className="v4-pj">
          <BoardV4
            lines={board.lines}
            totals={board.totals}
            categories={board.categories}
            taxMode={board.tax_mode}
            locale={locale}
            t={t}
            amenagement={board.project.work_kind === 'amenagement'}
            photo={boardPhoto(board.project.housing_type, shop)}
            chip={
              <>
                <Ic3d name="handshake" size={28} eager />
                {x.sharedChip} · {x.readOnly}
              </>
            }
            title={c.sharedTitle}
            lead={
              <>
                {c.sharedBy} <b>{board.owner}</b>
              </>
            }
            house={
              <p className="v4-pj-house">
                <span>{t.requests.types[board.project.housing_type]}</span>
                <span>
                  <span className="num">{formatQuantity(board.project.area_m2)}</span> {t.projects.squareMeters}
                </span>
                <span className="num">{floorLabel(board.project.floors)}</span>
                {board.architect && (
                  <span>
                    {c.architect}: <Link href={`/${locale}/partenaires/${partnerSlug(board.architect.ref)}`}>{board.architect.company_name}</Link>
                  </span>
                )}
              </p>
            }
            actions={
              <Link href={`/${locale}/commencer`} className="btn btn-primary btn-lg v4-hero-cta">
                {x.sharedCta}
                <ArrowGlyph className="i b6-flip" />
              </Link>
            }
          />
        </main>
      </div>
    </>
  )
}
