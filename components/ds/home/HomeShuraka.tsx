import Link from 'next/link'
import { Ic3d, Ico, v } from '@/components/ds/parts'
import { metierIcon } from '@/components/ds/partenaires/metiers'
import { HOME_PARTNERS_MIN, HOME_PARTNERS_PHONE, partnerInitials, wallRows } from '@/lib/ds/home-partners'
import { fileImage, sizedFile } from '@/lib/file-image'
import type { Dict, Locale } from '@/lib/i18n'
import { isTrade, partnerSlug } from '@/lib/partners'
import '@/styles/ds/partners-home.css'
import '@/styles/ds-v4.css'

export type ShurakaCard = {
  id: string
  ref: string
  name: string
  trade: string
  city: string
  /** /api/files/partner/… (تصويرة الشريك ولّا قطعة من كتالوجو)؛ null = شريك يخلّص بلا تصويرة ← أيقونة مهنتو */
  photo: string | null
  logo: string | null
  featured: boolean
}

/** شعار في الجدار (lib/ds/home-partners.ts pickWallPartners): كلّ شريك منشور، بلا «مثال» */
export type WallChip = { id: string; ref: string; name: string; trade: string; logo: string | null; featured: boolean }

/** عرض البطاقة الحقيقي (partners-home.css): زوز في السطر حتّى 820، ومن بعد أربعة، والحاوية 1200 */
export const SHURAKA_SIZES = '(max-width: 640px) calc(50vw - 23px), (max-width: 820px) calc(50vw - 36px), (max-width: 1240px) calc(25vw - 26px), 284px'

/** أيقونات النقاط الثلاثة في الشريط: الصفحة، التصاور، الحرفاء */
const BANNER_ICONS = ['shop', 'upload', 'phone']

/** اسم بالحروف اللاتينية برك (FATISKA design): الكلمة الأولى كبيرة والباقي صغير، كيما التصميم و/partenaires */
const latinWord = (name: string): [string, string] | null => {
  if (/[؀-ۿ]/.test(name) || !/[A-Za-z]/.test(name)) return null
  const [head, ...rest] = name.trim().split(/\s+/)
  return [head, rest.join(' ')]
}

/**
 * «شركاؤنا» = القسم الثاني في index.html متاع التصميم (#shuraka، partners-home.css، أمر صاحب المشروع 07/12/2026): بطاقات
 * بالتصويرة، الشعار على طرفها، الاسم، المهنة بأيقونتها والمدينة؛ المميّز بإطار أصفر و«شريك مميّز». البطاقة ← صفحة الشريك،
 * «كلّ الشركاء» ← /partenaires، «عندك شركة؟» ← /pro. شكون يبان وبأيّ ترتيب: lib/ds/home-partners.ts (بلا شركات «مثال»).
 * عوّض شريط «شركاء اللَّبنة» القديم اللي كان تحت (ما يتعاودش الشركاء مرّتين).
 *
 * صاحب المشروع (08/12، عبر الوكيل 4): البطاقات تطلع كي يوصلها السكرول وتترفع تحت الفأرة (data-animate / data-up متاع
 * runtime.ts، وبلا حركة لمن طلبها)؛ «كلّ الشركاء» زرّ غامق باين؛ و«عندك شركة؟» شريط في الآخر يفسّر وفيه زرّ ذهبي.
 */
export default function HomeShuraka({ locale, t, cards, wall }: { locale: Locale; t: Dict; cards: ShurakaCard[]; wall: WallChip[] }) {
  const x = t.v4public.home
  const to = (p: string) => `/${locale}${p}`
  const few = cards.length < HOME_PARTNERS_MIN
  return (
    <section className="pn" id="shuraka" aria-labelledby="pn-title" data-animate>
      <div className="container">
        <div className="pn-head">
          <div>
            <p className="pn-kicker">
              <span aria-hidden="true"></span>
              {x.kicker}
            </p>
            <h2 id="pn-title">{x.title}</h2>
            <p className="pn-lead">{x.lead}</p>
          </div>
          <Link className="pn-all pn-all--solid" href={to('/partenaires')}>
            <span>{x.all}</span>
            <span className="pn-all-ic" aria-hidden="true">
              <Ico id="arrow" className="i" />
            </span>
          </Link>
        </div>
        <ul className="pn-grid">
          {cards.map((c, i) => {
            const word = latinWord(c.name)
            return (
              <li key={c.id} className={i >= HOME_PARTNERS_PHONE ? 'pn-more' : undefined} data-up style={v({ '--d': `${Math.min(i, 7) * 0.07}s` })}>
                <Link className={`pn-card${c.featured ? ' pn-card--star' : ''}`} href={to(`/partenaires/${partnerSlug(c.ref)}`)}>
                  <span className={`pn-ph${c.photo ? '' : ' pn-ph--icon'}`}>
                    {c.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element -- تتقرا من /api/files بعد فحص الظهور
                      <img {...fileImage(c.photo, 'card', SHURAKA_SIZES)} width={640} height={480} alt="" loading="lazy" decoding="async" />
                    ) : (
                      <Ic3d name={metierIcon(c.trade)} size={72} />
                    )}
                    {c.featured && <span className="pn-flag">{x.featured}</span>}
                  </span>
                  {c.logo && (
                    <span className="pn-logo">
                      {/* eslint-disable-next-line @next/next/no-img-element -- الشعار من /api/files */}
                      <img src={sizedFile(c.logo, 160)} srcSet={`${sizedFile(c.logo, 320)} 2x`} width={160} height={160} alt="" loading="lazy" decoding="async" />
                    </span>
                  )}
                  <span className={`pn-body${c.logo ? '' : ' pn-body--nologo'}`}>
                    {word ? (
                      <b className="pn-name pn-name--word" lang="en" dir="ltr">
                        {word[0]} {word[1] && <small>{word[1]}</small>}
                      </b>
                    ) : (
                      <b className="pn-name" dir="auto">
                        {c.name}
                      </b>
                    )}
                    <span className="pn-trade">
                      <Ic3d name={metierIcon(c.trade)} size={22} />
                      {isTrade(c.trade) ? t.partners.trades[c.trade] : c.trade}
                    </span>
                    {c.city && (
                      <span className="pn-city">
                        <Ic3d name="pin" size={16} />
                        {c.city}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            )
          })}
          {few && (
            <li data-up style={v({ '--d': `${Math.min(cards.length, 7) * 0.07}s` })}>
              <Link className="pn-card pn-card--join" href={to('/pro')}>
                <span className="pn-join-ic">
                  <Ic3d name="handshake" size={72} />
                </span>
                <span className="pn-body">
                  <b className="pn-name pn-name--wrap">{x.join}</b>
                  <span className="pn-city">{x.joinSub}</span>
                </span>
              </Link>
            </li>
          )}
        </ul>
      </div>
      {wall.length > 0 && <PartnerWall locale={locale} t={t} wall={wall} />}
      <div className="container">
        {/* «عندك شركة؟»: كان رابط مسطّر تحت البطاقات، ولّى شريط يفسّر شنوّة تاخذ الشركة (نفس وعد /pro) */}
        <aside className="pn-banner" aria-labelledby="pn-banner-t" data-up>
          <span className="pn-banner-ic" aria-hidden="true">
            <Ic3d name="handshake" size={88} />
          </span>
          <div className="pn-banner-copy">
            <h3 id="pn-banner-t">{x.join}</h3>
            <p>{x.bannerText}</p>
            <ul>
              {x.bannerPoints.map((point, i) => (
                <li key={point}>
                  <Ic3d name={BANNER_ICONS[i] ?? 'medal'} size={28} />
                  {point}
                </li>
              ))}
            </ul>
          </div>
          <div className="pn-banner-go">
            <Link className="pn-banner-btn" href={to('/pro')}>
              <span>{x.bannerCta}</span>
              <span className="pn-banner-btn-ic" aria-hidden="true">
                <Ico id="arrow" className="i" />
              </span>
            </Link>
            <small>{x.bannerNote}</small>
          </div>
        </aside>
      </div>
    </section>
  )
}

/**
 * جدار الشعارات (صاحب المشروع 08/12/2026: «fill it with more logo data and add animations, something super nice»): صفّين
 * يدورو بلا ما يوفاو، كلّ واحد في اتّجاه، على عرض الصفحة الكلّ. الحركة متاع runtime.ts ([data-loop]): ينسخ الصفّ حتّى
 * يغطّي العرض (النسخ aria-hidden وبلا تاب)، ما يدورش كان كي يبان، يبطى تحت الفأرة حتّى يكاد يوقف باش الشعار يتنزل،
 * والسكرول يزيدو شويّة؛ ولمن طلب بلا حركة ما يدورش (وهنا يولّي يتسكرول باليد). كلّ شعار ← صفحة الشريك. يطلع كي يوصلو
 * السكرول (data-reveal): الصفّ الأوّل من جنب والثاني من الجنب الآخر. الطول ثابت (الشعار بعرضو وطولو): الصفحة ما تتحرّكش.
 */
function PartnerWall({ locale, t, wall }: { locale: Locale; t: Dict; wall: WallChip[] }) {
  const to = (p: string) => `/${locale}${p}`
  const { rows, echo } = wallRows(wall)
  return (
    <div className="pn-wall" data-reveal>
      {rows.map((row, r) => {
        const copy = echo && r === 1
        return (
          <div className={`pn-wall-row pn-wall-row--${r === 0 ? 'a' : 'b'}${copy ? ' pn-wall-row--echo' : ''}`} key={r} aria-hidden={copy || undefined}>
            <div className="pn-wall-track" data-loop={r === 0 ? '30' : '24'} data-dir={r === 0 ? '1' : '-1'}>
              {row.map((c) => (
                <Link
                  key={c.id}
                  className={`pn-chip${c.featured ? ' pn-chip--star' : ''}`}
                  href={to(`/partenaires/${partnerSlug(c.ref)}`)}
                  dir={locale === 'ar' ? 'rtl' : 'ltr'}
                  tabIndex={copy ? -1 : undefined}
                >
                  <span className="pn-chip-logo">
                    {c.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element -- الشعار من /api/files
                      <img src={sizedFile(c.logo, 160)} width={56} height={56} alt="" loading="lazy" decoding="async" />
                    ) : (
                      <b className="pn-chip-ini" aria-hidden="true">
                        {partnerInitials(c.name)}
                      </b>
                    )}
                  </span>
                  <span className="pn-chip-txt">
                    <b dir="auto">{c.name}</b>
                    <small>{isTrade(c.trade) ? t.partners.trades[c.trade] : c.trade}</small>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
