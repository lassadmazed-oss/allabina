import Link from 'next/link'
import { Ic3d, Ico } from '@/components/ds/parts'
import { metierIcon } from '@/components/ds/partenaires/metiers'
import { HOME_PARTNERS_MIN, HOME_PARTNERS_PHONE } from '@/lib/ds/home-partners'
import { fileImage, sizedFile } from '@/lib/file-image'
import type { Dict, Locale } from '@/lib/i18n'
import { isTrade, partnerSlug } from '@/lib/partners'
import '@/styles/ds/partners-home.css'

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

/** عرض البطاقة الحقيقي (partners-home.css): زوز في السطر حتّى 820، ومن بعد أربعة، والحاوية 1200 */
export const SHURAKA_SIZES = '(max-width: 640px) calc(50vw - 23px), (max-width: 820px) calc(50vw - 36px), (max-width: 1240px) calc(25vw - 26px), 284px'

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
 */
export default function HomeShuraka({ locale, t, cards }: { locale: Locale; t: Dict; cards: ShurakaCard[] }) {
  const x = t.v4public.home
  const to = (p: string) => `/${locale}${p}`
  const few = cards.length < HOME_PARTNERS_MIN
  return (
    <section className="pn" id="shuraka" aria-labelledby="pn-title">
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
          <Link className="pn-all" href={to('/partenaires')}>
            <span>{x.all}</span>
            <Ico id="arrow" className="i" />
          </Link>
        </div>
        <ul className="pn-grid">
          {cards.map((c, i) => {
            const word = latinWord(c.name)
            return (
              <li key={c.id} className={i >= HOME_PARTNERS_PHONE ? 'pn-more' : undefined}>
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
            <li>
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
        {!few && (
          <div className="pn-foot">
            <Link className="pn-join" href={to('/pro')}>
              {x.join}
              <Ico id="arrow" className="i" />
            </Link>
          </div>
        )}
      </div>
    </section>
  )
}
