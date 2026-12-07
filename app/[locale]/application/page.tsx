import PublicHeader from '@/components/PublicHeader'
import { InstallCards, InstallMain } from '@/components/ds/v4/InstallV4'
import { PhotoHero, SecHead, TileList, type Tile } from '@/components/ds/v4/kit'
import { Ic3d } from '@/components/ds/parts'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds-b6.css'
import '@/styles/ds-v4.css'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/application', t), title: t.install.title }
}

/** البطاقات الأربعة بالتصاور (نفس ترتيب v4public.app.cards) */
const CARDS: Omit<Tile, 'title' | 'sub'>[] = [
  { photo: 'proj-house', icon: 'calculator' },
  { photo: 'apropos', icon: 'hardhat', pos: '30% 50%' },
  { photo: 'tile-interior', icon: 'sofa' },
  { photo: 'proj-villa', icon: 'phone', pos: '50% 78%' },
]

/**
 * «نزّل تطبيق اللَّبنة» (25/11/2026) — الإشهار يجي هنا مباشرة («ثبّت التطبيق»)، أغلبو من التليفون.
 *
 * V4 (07/12/2026، «تبديل كامل»): التليفون قبل كلّ شيء. الواجهة الغامقة بتصويرة دار مكمّلة، وفيها زرّ واحد يعرف تليفونك
 * (أندرويد: الـAPK مباشرة؛ آيفون: الخطوات؛ داخل فيسبوك: «انسخ الرابط» — components/ds/v4/InstallV4.tsx)؛ شنوّة تلقى
 * فيه في أربعة بطاقات بالتصاور؛ البطاقتين بالخطوات (تليفونك الأوّل)؛ وسطر المساعدة بالتليفون.
 */
export default async function ApplicationPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const i = t.install
  const x = t.v4public.app
  const v4 = { iosCta: x.iosCta, mine: x.mine, free: x.free }

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/application" overlay />
      <div className="ds">
        <main id="main" className="v4-app">
          <PhotoHero photo="proj-villa" pos="50% 70%" labelledBy="app-title">
            <div className="v4-app-id">
              {/* eslint-disable-next-line @next/next/no-img-element -- أيقونة التطبيق الثابتة في public/icons */}
              <img src="/icons/labina-192.png" alt="" width={64} height={64} className="v4-app-icon" />
              <span>
                <b>{t.brand}</b>
                <small dir="ltr">allabina.site</small>
              </span>
            </div>
            <h1 id="app-title">
              {x.titleA} <span className="v4-gold">{x.titleB}</span>
            </h1>
            <p className="v4-hero-lead">{i.lede}</p>
            <InstallMain texts={i} v4={v4} />
          </PhotoHero>

          <section className="v4-sec" aria-labelledby="app-what">
            <div className="container">
              <SecHead id="app-what" title={x.whatTitle} />
              <TileList label={x.whatTitle} tiles={CARDS.map((c, k) => ({ ...c, title: x.cards[k].title, sub: x.cards[k].sub }))} />
            </div>
          </section>

          <section id="installer" className="v4-sec" aria-labelledby="installer-t">
            <div className="container">
              <SecHead id="installer-t" title={x.stepsTitle} sub={x.stepsSub} />
              <InstallCards texts={i} v4={v4} />
            </div>
          </section>

          <section className="v4-sec v4-sec--end" aria-label={x.help}>
            <div className="container">
              <div className="v4-help">
                <Ic3d name="headset" size={46} />
                <p>{x.help}</p>
                <a className="btn btn-dark" href={companyPhoneHref()}>
                  <span dir="ltr">{companyPhoneLabel()}</span>
                </a>
              </div>
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
