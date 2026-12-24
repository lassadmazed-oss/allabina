import Link from 'next/link'
import { Ic3d, Ico, v } from '@/components/ds/parts'
import { metierIcon } from '@/components/ds/partenaires/metiers'
import TopRibbon from '@/components/ds/partenaires/TopRibbon'
import { HOME_PARTNERS_MIN, HOME_WORK_MIN } from '@/lib/ds/home-partners'
import { fileImage, sizedFile } from '@/lib/file-image'
import type { Dict, Locale } from '@/lib/i18n'
import { TRIAL_PACK, isTrade, partnerSlug } from '@/lib/partners'
import { FAMILY_ART, FAMILY_ICON, type PartnerFamily } from '@/lib/shuraka'
import '@/styles/ds/partners-home.css'
import '@/styles/ds-v4.css'
import '@/styles/v4/home-families.css'

export type ShurakaCard = {
  id: string
  ref: string
  name: string
  trade: string
  city: string
  /** /api/files/… (تصويرة الشريك، تصميمو ولّا قطعة من كتالوجو)؛ null = بلا تصويرة ← تصويرة عائلتو (FAMILY_ART) */
  photo: string | null
  logo: string | null
  featured: boolean
  /** «شريك اللَّبنة» (24/12/2026): ثبّتو الفريق — الأوّل في عائلتو، وبطاقتو بشريطة */
  top?: boolean
}

/** عائلة في «شركاؤنا»: بطاقاتها (8 على الأكثر)، عدد الحقيقيين فيها (الزرّ)، وعددها الكلّ في /partenaires («شوف الكلّ») */
export type ShurakaFamily = { key: PartnerFamily; count: number; total: number; cards: ShurakaCard[] }
/** «من خدمة شركائنا»: تصويرة حقيقية من خدمة الشريك */
export type ShurakaShot = { id: string; ref: string; name: string; trade: string; src: string }

/** عرض البطاقة الحقيقي (partners-home.css): زوز في السطر حتّى 820، ومن بعد أربعة، والحاوية 1200 */
export const SHURAKA_SIZES = '(max-width: 640px) calc(50vw - 23px), (max-width: 820px) calc(50vw - 36px), (max-width: 1240px) calc(25vw - 26px), 284px'
/** عرض تصويرة الشريط (home-families.css) */
const WORK_SIZES = '(max-width: 640px) 46vw, 240px'

/** أيقونات النقاط الثلاثة في الشريط: الصفحة، التصاور، الحرفاء */
const BANNER_ICONS = ['shop', 'upload', 'phone']

/** اسم بالحروف اللاتينية برك (FATISKA design): الكلمة الأولى كبيرة والباقي صغير، كيما التصميم و/partenaires */
const latinWord = (name: string): [string, string] | null => {
  if (/[؀-ۿ]/.test(name) || !/[A-Za-z]/.test(name)) return null
  const [head, ...rest] = name.trim().split(/\s+/)
  return [head, rest.join(' ')]
}

/**
 * «شركاؤنا» = القسم الثاني في الصفحة الأولى (#shuraka، partners-home.css). صاحب المشروع 09/12/2026 («you summed up
 * everything, I don't like that. I want you to separate the partners»؛ 10/12 عبر المنسّق: «I want it in the LANDING page
 * first»):
 *   1. الرأس وسطرو كيف قبل، و«كلّ الشركاء» ← /partenaires.
 *   2. قسم لكلّ عائلة، واحد تحت الآخر (10/12 بعد ما شاف الأزرار: «HERE TRY TO SEPARATE SECTIONS»): عنوان صغير بأيقونة
 *      العائلة، عدد الحقيقيين، سطر، و«شوف الكلّ (N)» ← قسمها في /partenaires؛ تحتو صفّ وحيد: 4 بطاقات في الكمبيوتر، وفي
 *      التليفون صفّ يتسكرول بالجنب (زوز وطرف الثالثة). المميّز في الأوّل بـ«شريك مميّز»؛ 1 ولّا 2 ← بطاقة «عندك شركة؟».
 *      بلا تصويرة ← تصويرة عائلتو؛ بلا شعار ← أيقونة صنعتو. ما فمّا حتّى حرف في بلاصة شعار. خيط رقيق بين العائلات.
 *   3. «من خدمة شركائنا»: شريط قصير من تصاور حقيقية، بالاسم والصنعة، والتصويرة ← صفحة الشريك (أقلّ من 3 ← ما يبانش).
 *   4. جدار الشعارات اللي كان يعاود الشركاء الكلّ (ثلاث مرّات في الصفحة، بالحروف) تنحّى.
 *   5. «عندك شركة؟ اعرضها معانا» في الآخر كيف قبل.
 * شكون يبان وبأيّ ترتيب: lib/ds/home-partners.ts (بلا شركات «مثال»).
 *
 * صاحب المشروع (08/12، عبر الوكيل 4): البطاقات تطلع كي يوصلها السكرول وتترفع تحت الفأرة (data-animate / data-up متاع
 * runtime.ts، وبلا حركة لمن طلبها)؛ «كلّ الشركاء» زرّ غامق باين؛ و«عندك شركة؟» شريط في الآخر يفسّر وفيه زرّ ذهبي.
 */
export default function HomeShuraka({ locale, t, families, work }: { locale: Locale; t: Dict; families: ShurakaFamily[]; work: ShurakaShot[] }) {
  const x = t.v4public.home
  const w = t.v4public.partnersPage
  const to = (p: string) => `/${locale}${p}`
  const tradeName = (trade: string) => (isTrade(trade) ? t.partners.trades[trade] : trade)
  // the real partners in the families shown (`count`: no «مثال»), counted up as it comes in (runtime)
  const total = families.reduce((sum, f) => sum + f.count, 0)
  // one shot of the work strip; `copy` = the aria-hidden copy that makes the drift a seamless loop (same images)
  const shot = (s: ShurakaShot, copy = false) => (
    <Link className="pnf-shot" href={to(`/partenaires/${partnerSlug(s.ref)}`)} tabIndex={copy ? -1 : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- تتقرا من /api/files بعد فحص الظهور */}
      <img {...fileImage(s.src, 'card', WORK_SIZES)} width={640} height={480} alt="" loading="lazy" decoding="async" />
      <span className="pnf-cap">
        <b dir="auto">{s.name}</b>
        <small>{tradeName(s.trade)}</small>
      </span>
    </Link>
  )
  return (
    <section className="pn" id="shuraka" aria-labelledby="pn-title">
      <div className="container">
        {/* each part comes in when IT reaches the screen (10/12/2026: per part, not the whole tall section at once) */}
        <div className="pn-head" data-animate>
          <div>
            <p className="pn-kicker" data-up>
              <span aria-hidden="true"></span>
              {x.kicker}
            </p>
            <h2 id="pn-title" data-up style={v({ '--d': '.06s' })}>
              {x.title}
            </h2>
            <p className="pn-lead" data-up style={v({ '--d': '.12s' })}>
              {x.lead}
            </p>
            {total >= 2 && (
              <p className="pnf-total" data-up style={v({ '--d': '.15s' })}>
                <b className="num">
                  <span data-count={total} style={v({ '--nd': String(total).length })}>
                    {total}
                  </span>
                </b>
                {/* «3 شركاء», «12 شريك» (10/12/2026: it read «3 شريك») */}
                <span>{locale === 'fr' ? 'partenaires sur AL LABINA' : total <= 10 ? 'شركاء في اللَّبنة' : 'شريك في اللَّبنة'}</span>
              </p>
            )}
          </div>
          <Link className="pn-all pn-all--solid" href={to('/partenaires')} data-up style={v({ '--d': '.18s' })}>
            <span>{x.all}</span>
            <span className="pn-all-ic" aria-hidden="true">
              <Ico id="arrow" className="i" />
            </span>
          </Link>
        </div>
        {families.map((f) => (
          <div key={f.key} className="pnf-fam" id={`shuraka-${f.key}`} data-animate>
            <div className="pnf-fam-head" data-up>
              <span className="pnf-fam-ic" aria-hidden="true">
                <Ic3d name={FAMILY_ICON[f.key]} size={34} />
              </span>
              <div className="pnf-fam-t">
                <h3>
                  {w.families[f.key]}{' '}
                  <span className="pnf-n num" style={v({ '--nd': String(f.count).length })}>
                    <span data-count={f.count}>{f.count}</span>
                  </span>
                </h3>
                <p>{w.familyLines[f.key]}</p>
              </div>
              <SeeFamily href={to(`/partenaires#famille-${f.key}`)} text={x.familyAll} />
            </div>
            <ul className="pn-grid pnf-row">
              {f.cards.map((c, i) => {
                const word = latinWord(c.name)
                return (
                  <li key={c.id} data-up style={v({ '--d': `${0.06 + Math.min(i, 7) * 0.06}s` })}>
                    <Link className={`pn-card${c.top ? ' pn-card--top' : c.featured ? ' pn-card--star' : ''}`} href={to(`/partenaires/${partnerSlug(c.ref)}`)}>
                      <span className={`pn-ph${c.photo ? '' : ' pn-ph--art'}`}>
                        {c.photo ? (
                          // eslint-disable-next-line @next/next/no-img-element -- تتقرا من /api/files بعد فحص الظهور
                          <img {...fileImage(c.photo, 'card', SHURAKA_SIZES)} width={640} height={480} alt="" loading="lazy" decoding="async" />
                        ) : (
                          // تصويرة العائلة (من تصاور الموقع، موش خدمة الشريك)
                          // eslint-disable-next-line @next/next/no-img-element -- صورة ثابتة من public/ds
                          <img src={FAMILY_ART[f.key]} width={480} height={320} alt="" loading="lazy" decoding="async" />
                        )}
                        {c.featured && !c.top && <span className="pn-flag">{x.featured}</span>}
                        {c.top && <TopRibbon label={x.top} />}
                      </span>
                      <span className={`pn-logo${c.logo ? '' : ' pn-logo--trade'}`}>
                        {c.logo ? (
                          // eslint-disable-next-line @next/next/no-img-element -- الشعار من /api/files
                          <img src={sizedFile(c.logo, 160)} srcSet={`${sizedFile(c.logo, 320)} 2x`} width={160} height={160} alt="" loading="lazy" decoding="async" />
                        ) : (
                          <Ic3d name={metierIcon(c.trade)} size={40} />
                        )}
                      </span>
                      <span className="pn-body">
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
                          {tradeName(c.trade)}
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
              {f.cards.length < HOME_PARTNERS_MIN && (
                <li data-up style={v({ '--d': `${0.06 + Math.min(f.cards.length, 7) * 0.06}s` })}>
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
        ))}
        {work.length >= HOME_WORK_MIN && (
          <div className="pnf-work" data-animate>
            <h3 className="pnf-work-t" data-up>
              {w.work}
            </h3>
            {/* it drifts on its own in a seamless loop (the copy after the real shots is hidden from screen readers and the
                keyboard, and shown only while it drifts), and stops under the finger, the mouse or the keyboard (lib/ds/runtime.ts) */}
            <ul className="pnf-strip" id="shuraka-work">
              {work.map((s, i) => (
                <li key={s.id} data-up style={v({ '--d': `${0.06 + Math.min(i, 6) * 0.06}s` })}>
                  {shot(s)}
                </li>
              ))}
              {work.map((s) => (
                <li key={`copy-${s.id}`} className="pnf-dup" aria-hidden="true">
                  {shot(s, true)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {/* «عندك شركة؟»: كان رابط مسطّر تحت البطاقات، ولّى شريط يفسّر شنوّة تاخذ الشركة (نفس وعد /pro) */}
        <aside className="pn-banner" aria-labelledby="pn-banner-t" data-animate>
          <span className="pn-banner-ic" aria-hidden="true" data-up>
            <Ic3d name="handshake" size={88} />
          </span>
          <div className="pn-banner-copy" data-up style={v({ '--d': '.08s' })}>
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
          <div className="pn-banner-go" data-up style={v({ '--d': '.16s' })}>
            <Link className="pn-banner-btn" href={to(`/fournisseur/inscription?pack=${TRIAL_PACK}`)}>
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

/** «شوف الكلّ (N)» ← قسم العائلة في /partenaires */
function SeeFamily({ href, text }: { href: string; text: string }) {
  return (
    <Link className="pnf-all" href={href}>
      {text}
      <Ico id="arrow" className="i" />
    </Link>
  )
}
