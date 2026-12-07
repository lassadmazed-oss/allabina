import Link from 'next/link'
import { notFound } from 'next/navigation'
import PublicHeader from '@/components/PublicHeader'
import DsBoard from '@/components/ds/b6/DsBoard'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { getSession } from '@/lib/auth'
import { getBoardByToken } from '@/lib/board-queries'
import { formatQuantity } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/start.css'
import '@/styles/ds/wizard.css'
import '@/styles/ds-b6.css'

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
 *
 * بلبنات التصميم الجديد (الدفعة 6، 07/12/2026)، كيما «مشروعك» للزائر: الواجهة الغامقة باسم صاحبها، الدار في
 * بطاقتها، الأصناف بأيقوناتها والمجموع في البطاقة الغامقة (components/ds/b6/DsBoard.tsx) — بلا نزع ولا تبديل.
 */
export default async function SharedProjectPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale: rawLocale, token } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const c = t.choices
  const L = pick(locale)
  const [session, board] = await Promise.all([getSession(), getBoardByToken(token)])
  if (!board) notFound()
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)

  return (
    <>
      <PublicHeader locale={locale} t={t} session={session} path={`/projet/${token}`} overlay />
      <div className="ds ds-c-start ds-c-wizard">
        <main id="main" className="b6-projet">
          <section className="st-hero wz-hero" aria-labelledby="wz-title" data-animate>
            <div className="container">
              <p className="wz-chip" data-up>
                <span className="wz-chip-ic">
                  <Ic3d name="handshake" size={28} eager />
                </span>
                {L('رابط مشاركة', 'Lien partagé')}
                <small>{L('للقراءة', 'En lecture')}</small>
              </p>
              <h1 id="wz-title" data-up style={v({ '--d': '.06s' })}>
                {c.sharedTitle}
              </h1>
              <p className="b6-wz-lead" data-up style={v({ '--d': '.1s' })}>
                {c.sharedBy} <b>{board.owner}</b>
              </p>
            </div>
          </section>

          <section className="wz" aria-label={c.sharedTitle}>
            <div className="container">
              <DsBoard
                lines={board.lines}
                totals={board.totals}
                categories={board.categories}
                taxMode={board.tax_mode}
                locale={locale}
                t={t}
                amenagement={board.project.work_kind === 'amenagement'}
                top={
                  <section className="recap b6-house">
                    <div className="recap-sec">
                      <div className="recap-head">
                        <b aria-hidden="true">
                          <Ico id="house" className="i" />
                        </b>
                        <h3>{c.settings}</h3>
                      </div>
                      <dl>
                        <dt>{L('المشروع', 'Projet')}</dt>
                        <dd>{t.requests.types[board.project.housing_type]}</dd>
                        <dt>{t.sim.areaShort}</dt>
                        <dd>
                          <span className="num">{formatQuantity(board.project.area_m2)}</span> {t.projects.squareMeters}
                        </dd>
                        <dt>{t.sim.floors}</dt>
                        <dd className="num">{floorLabel(board.project.floors)}</dd>
                        {board.architect && (
                          <>
                            <dt>{c.architect}</dt>
                            <dd>
                              <Link href={`/${locale}/partenaires/${partnerSlug(board.architect.ref)}`}>{board.architect.company_name}</Link>
                            </dd>
                          </>
                        )}
                      </dl>
                    </div>
                  </section>
                }
                actions={
                  <div className="b6-send">
                    <Link href={`/${locale}/choix`} className="est-cta">
                      {c.title}
                      <span className="arrow-swap" aria-hidden="true">
                        <Ico id="arrow" className="i b6-flip" />
                        <Ico id="arrow" className="i b6-flip" />
                      </span>
                    </Link>
                  </div>
                }
              />
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
